// =============================================================
// Fera Fit — Camada de dados da FICHA DO ALUNO (cadastrada pelo
// parceiro: academia OU personal) e do histórico de medições
//
// D045 do Orquestrador (2026-10-01), item 2 (6.6) -- "ler e gravar
// a ficha do aluno na tabela da 022, com busca e paginação. A
// anamnese só é vista por quem cadastrou e pelo admin. Da foto
// inicial, só a informação de que existe, nunca o arquivo."
//
// D050 do Orquestrador (2026-10-02) destrava o item 3 (6.5,
// montador de treino): este arquivo ganha `aplicarTreinoBase` e
// `aplicarTreinoPersonalizado`, que gravam o treino ATUAL da ficha
// (colunas `treino_*`). A biblioteca de treinos-base em si (até 20
// por parceiro, tabela `treinos_base_parceiro`) mora num arquivo
// próprio, `assets/js/treinos-store.js` -- mesma separação de
// domínio do resto do projeto.
//
// Escrito contra o contrato real (D100 da Backend):
//   C:\XGym\Fera Fit backend infrastructure\fase2\CONTRATO_para_Site_migrations_022_024.md
// e o SQL real da migration 022 (`022_dados_do_parceiro.sql`), os
// dois lidos na íntegra antes desta implementação -- não contra a
// SPEC_dados_parceiro_001.md antiga nem contra o que dados-demo.js
// já fazia em localStorage.
//
// Propositalmente um arquivo novo e separado de `dados-demo.js`
// (que continua cuidando só do modo de demonstração, sem nenhum
// conceito de parceiro real -- achado registrado na P34/STATUS.md)
// e de `parceiros-store.js` (que cuida de quem É parceiro -- login,
// cadastro, perfil -- não do que o parceiro FAZ com os alunos dele).
// Mesma separação de domínio que o próprio cabeçalho de
// `parceiros-store.js` já documenta.
//
// Segurança, por desenho (nunca reforçado aqui por redundância,
// porque o banco já fecha isso por RLS, conferido no SQL real antes
// de escrever, não presumido):
//   - `fichas_aluno_parceiro`/`medidas_parceiro` só são lidas e
//     escritas por quem cadastrou (`criado_por`) ou admin -- nem a
//     academia vê a ficha de um personal vinculado, nem o contrário.
//   - `anamnese` é dado de saúde (LGPD) -- este arquivo nunca loga,
//     cacheia ou exporta esse campo fora do fluxo normal de
//     ler/editar a ficha (mesmo aviso do contrato da Backend).
//   - `tem_foto_inicial` é só um booleano -- este arquivo nunca
//     envia nem espera um arquivo/bucket para foto de aluno.
//   - IMC nunca é gravado -- só calculado aqui, na hora, para
//     exibição (peso_kg / (altura_cm/100)^2).
//
// Só a chave `publishable`, nunca `service_role`. Nenhuma função
// RPC nova é chamada aqui -- o contrato confirma que a 022 não tem
// nenhuma função para o Site chamar; INSERT/UPDATE normais bastam,
// os dois triggers da 022 agem sozinhos.
// =============================================================

(function (global) {
  "use strict";

  var FichasStoreSupabase = {};

  var SUPABASE_URL = "https://jgzbxouzqtwfjapnfooj.supabase.co";
  var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_vKEyW3okSfWu_RtxR-vbuw_Vl711Dy_";

  function clienteSupabase() {
    if (clienteSupabase._instancia) {
      return clienteSupabase._instancia;
    }
    if (!global.supabase || typeof global.supabase.createClient !== "function") {
      throw new Error("Biblioteca do Supabase (assets/js/supabase.js) não está carregada nesta página.");
    }
    clienteSupabase._instancia = global.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    return clienteSupabase._instancia;
  }

  // Permite injetar um cliente fake nos testes (Node.js, sem window.supabase real).
  global.FichasStoreSupabaseTestes_definirCliente = function (clienteFake) {
    clienteSupabase._instancia = clienteFake;
  };

  // Coluna dona da ficha/treino-base, conforme o tipo do parceiro
  // logado (minhaConta() de ParceirosStore já devolve {tipo, id}).
  function colunaDono(parceiro) {
    if (!parceiro || (parceiro.tipo !== "personal" && parceiro.tipo !== "academia")) {
      throw new Error("Parceiro inválido -- tipo deve ser 'personal' ou 'academia'.");
    }
    return parceiro.tipo === "personal" ? "personal_id" : "academia_id";
  }

  function usuarioAtual() {
    var cliente = clienteSupabase();
    return cliente.auth.getUser().then(function (resultado) {
      if (resultado.error || !resultado.data || !resultado.data.user) {
        throw new Error("Sessão inválida -- faça login de novo.");
      }
      return resultado.data.user.id;
    });
  }

  // Colunas que esta camada aceita gravar direto da tela -- nunca
  // personal_id/academia_id/criado_por/aluno_user_id (identidade da
  // ficha, não se mexe por aqui), e de propósito também nunca
  // treino_modo/treino_base_id/treino_exercicios/treino_config/
  // treino_atualizado_em -- esses cinco só mudam juntos, pelas
  // funções dedicadas `aplicarTreinoBase`/`aplicarTreinoPersonalizado`
  // abaixo (item 3 da D045/D050), nunca por aqui.
  var CAMPOS_FICHA_GRAVAVEIS = [
    "nome", "matricula", "data_nascimento", "cpf", "rg", "sexo", "email", "telefone",
    "endereco", "contato_emergencia_nome", "contato_emergencia_telefone",
    "observacao", "contrato", "anamnese", "testes_fisicos",
    "tem_foto_inicial", "profissao", "redes_sociais", "preferencia_horario",
    "dias_treino",
    // D052/D106/A27 (migration 029, Caminho A) -- declaração do parceiro de
    // que tem o consentimento do aluno para a anamnese. NUNCA incluir
    // "data_declaracao" aqui -- é gravada pelo próprio banco (gatilho
    // registra_declaracao_consentimento()), nunca pelo cliente.
    "declaracao_consentimento_parceiro", "versao_termo_parceiro"
  ];

  // Versão vigente do Termo do Parceiro (A27 da Jurídica) -- único lugar
  // que decide esse valor; criarFicha() sempre manda este valor e
  // atualizarFicha() nunca manda a versão (A117); nenhuma das duas usa
  // o que vier (ou não vier) da tela, pelo mesmo motivo
  // que a Site nunca confia no cliente para a data da declaração.
  var VERSAO_TERMO_PARCEIRO_ATUAL = "termo_parceiro_v1_2"; // Termo v1.2: igual a termo_parceiro_versao em parametros_guarda (112)

  var MENSAGEM_CONSENTIMENTO_OBRIGATORIO =
    "Marque a declaração de que você tem o consentimento do aluno para registrar os dados de saúde (anamnese) -- sem isso, a ficha não é salva (exigência do banco, migration 029).";

  function montarCorpoFicha(dados) {
    dados = dados || {};
    var corpo = {};
    CAMPOS_FICHA_GRAVAVEIS.forEach(function (campo) {
      if (dados[campo] !== undefined) {
        corpo[campo] = dados[campo];
      }
    });
    return corpo;
  }

  // --- Listar, com busca por nome e paginação (1-based) ---
  //
  // Busca só por nome (ilike) -- deliberado: cpf/telefone podem ter
  // formatação (pontuação/máscara) diferente do que foi digitado, e
  // caracteres como vírgula/parênteses quebram a sintaxe do filtro
  // .or() do PostgREST se vierem de texto livre do usuário. Nome
  // cobre o caso de uso principal (achar um aluno rápido numa lista).
  FichasStoreSupabase.listarFichas = function (parceiro, opcoes) {
    var cliente, coluna;
    try {
      cliente = clienteSupabase();
      coluna = colunaDono(parceiro);
    } catch (erroSincrono) {
      return Promise.reject(erroSincrono);
    }
    opcoes = opcoes || {};
    var pagina = opcoes.pagina > 0 ? opcoes.pagina : 1;
    var porPagina = opcoes.porPagina > 0 ? opcoes.porPagina : 20;
    var de = (pagina - 1) * porPagina;
    var ate = de + porPagina - 1;

    var termo = (opcoes.busca || "").trim();

    // D075 (2026-10-15) -- a migration 045 (Backend, ainda so arquivo)
    // cria `fichas_aluno_parceiro.desvinculada_em`; ficha desvinculada
    // sai desta lista (vai para a aba "Desvinculados"). Antes da 045
    // em producao a coluna NAO existe e o PostgREST recusa o filtro
    // (42703) -- por isso, se for esse o erro, repete a consulta sem o
    // filtro (comportamento de hoje) em vez de quebrar a lista inteira.
    function montarConsulta(somenteAtivas) {
      var c = cliente
        .from("fichas_aluno_parceiro")
        .select("id,nome,email,telefone,data_nascimento,treino_modo,aluno_user_id,criado_em" +
          // 18/12 (Murilo): aplicar treino por filtro (sexo, idade, nível, alerta de saúde)
          (opcoes.colunasFiltro ? ",sexo,anamnese" : ""), { count: "exact" })
        .eq(coluna, parceiro.id);
      if (somenteAtivas) {
        c = c.is("desvinculada_em", null);
      }
      c = c.order("nome", { ascending: true }).range(de, ate);
      if (termo) {
        c = c.ilike("nome", "%" + termo + "%");
      }
      return c;
    }

    return montarConsulta(true).then(function (resultado) {
      if (resultado.error && colunaDesvinculadaEmAusente(resultado.error)) {
        return montarConsulta(false);
      }
      return resultado;
    }).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para buscar os alunos agora.");
      }
      return {
        itens: resultado.data || [],
        total: resultado.count || 0,
        pagina: pagina,
        porPagina: porPagina
      };
    });
  };

  function colunaDesvinculadaEmAusente(erro) {
    var texto = ((erro && erro.message) || "").toLowerCase();
    return (erro && erro.code === "42703") || texto.indexOf("desvinculada_em") !== -1;
  }

  // D080 -- "a ficha nao existe mais" (aluno excluiu a conta). Ponto unico:
  // o que conta como "sumiu" mora em aluno-indisponivel.js.
  function ficha_sumiu(erroDoBanco, gravacao) {
    return !!(global.AlunoIndisponivel && global.AlunoIndisponivel.ehErroDoBanco(erroDoBanco, { gravacao: !!gravacao }));
  }

  // D088/054 -- recusas do banco da migration 054 (ficha de aluno do app).
  // Decide-se pela IGUALDADE EXATA da mensagem (nunca pelo codigo 42501, que
  // tambem e usado por RLS). Devolve texto em portugues ou null.
  var MARCA_VINCULO_APP = "vinculo_app_aceito";
  var MENSAGENS_054 = {
    declaracao_do_parceiro_obrigatoria: "Antes de registrar anamnese, testes físicos ou medidas deste aluno, abra Editar, marque a declaração de consentimento e salve a ficha.",
    marca_so_para_aluno_do_app: "Esta marca só vale para aluno vinculado pelo app. Não foi possível salvar.",
    marca_so_na_criacao: "Esta marca só pode existir na criação da ficha. Não foi possível salvar."
  };
  function mensagem054(erroDoBanco) {
    var m = (typeof erroDoBanco === "string") ? erroDoBanco : (erroDoBanco && erroDoBanco.message);
    return (typeof m === "string" && Object.prototype.hasOwnProperty.call(MENSAGENS_054, m)) ? MENSAGENS_054[m] : null;
  }

  function funcaoAindaNaoExiste(erro) {
    var texto = ((erro && erro.message) || "").toLowerCase();
    return (erro && erro.code === "PGRST202") || texto.indexOf("could not find the function") !== -1;
  }

  // --- Buscar uma ficha completa (todos os campos, inclusive
  // anamnese -- RLS já garante que só quem cadastrou/admin chega
  // até aqui) ---
  FichasStoreSupabase.buscarFicha = function (fichaId) {
    var cliente = clienteSupabase();
    return cliente.from("fichas_aluno_parceiro").select("*").eq("id", fichaId).maybeSingle()
      .then(function (resultado) {
        if (resultado.error) {
          throw new Error("Não deu para abrir essa ficha agora.");
        }
        if (!resultado.data) {
          // D080: ficha que sumiu (ex.: aluno excluiu a conta) = mensagem neutra.
          if (global.AlunoIndisponivel) { throw global.AlunoIndisponivel.criarErro(); }
          throw new Error("Ficha não encontrada (ou você não tem acesso a ela).");
        }
        return resultado.data;
      });
  };

  // --- Criar ficha nova. `dados.nome` é obrigatório (única coluna
  // NOT NULL além das de identidade/dono, conferido no SQL real) ---
  FichasStoreSupabase.criarFicha = function (parceiro, dados) {
    var cliente, coluna;
    try {
      cliente = clienteSupabase();
      coluna = colunaDono(parceiro);
    } catch (erroSincrono) {
      return Promise.reject(erroSincrono);
    }
    var nome = ((dados && dados.nome) || "").trim();
    if (!nome) {
      return Promise.reject(new Error("Informe o nome do aluno."));
    }
    if (!dados || dados.declaracao_consentimento_parceiro !== true) {
      return Promise.reject(new Error(MENSAGEM_CONSENTIMENTO_OBRIGATORIO));
    }
    return usuarioAtual().then(function (uid) {
      var corpo = montarCorpoFicha(dados);
      corpo.nome = nome;
      corpo[coluna] = parceiro.id;
      corpo.criado_por = uid;
      // D052 (migration 029, Caminho A): toda gravação precisa das duas
      // colunas -- já validamos declaracao_consentimento_parceiro acima;
      // versao_termo_parceiro é sempre a constante desta camada, nunca o
      // que veio de "dados". data_declaracao nunca é mandada -- o banco
      // grava sozinho (gatilho).
      corpo.declaracao_consentimento_parceiro = true;
      corpo.versao_termo_parceiro = VERSAO_TERMO_PARCEIRO_ATUAL;
      return cliente.from("fichas_aluno_parceiro").insert(corpo).select("id").single()
        .then(function (resultado) {
          if (resultado.error) {
            throw new Error("Não deu para cadastrar esse aluno agora.");
          }
          return resultado.data;
        });
    });
  };

  // --- Atualização parcial (campos ausentes não são tocados) ---
  FichasStoreSupabase.atualizarFicha = function (fichaId, camposParciais) {
    var cliente;
    try {
      cliente = clienteSupabase();
    } catch (erroSincrono) {
      return Promise.reject(erroSincrono);
    }
    // D052 (migration 029, Caminho A): toda edição desta tela precisa
    // reafirmar a declaração -- a própria migration re-carimba
    // data_declaracao a cada UPDATE, então não dá pra editar "só o
    // telefone" sem marcar a caixa de novo. Isto roda sempre, mesmo
    // antes de montar o corpo, porque esta função só é chamada por
    // salvarFormularioAluno() (parceiro.html), que sempre lê o estado
    // atual da caixa.
    if (!camposParciais || camposParciais.declaracao_consentimento_parceiro !== true) {
      return Promise.reject(new Error(MENSAGEM_CONSENTIMENTO_OBRIGATORIO));
    }
    var corpo = montarCorpoFicha(camposParciais);
    if (corpo.nome !== undefined && !corpo.nome.trim()) {
      return Promise.reject(new Error("O nome do aluno não pode ficar vazio."));
    }
    corpo.declaracao_consentimento_parceiro = true;
    // A117 (Segurança): a EDIÇÃO nunca regrava versao_termo_parceiro. A versão
    // fica a da criação; regravar aqui convertia a declaração básica do app
    // (termo_parceiro_v1_basico) em ampla e desligava a trava de saúde da 061.
    delete corpo.versao_termo_parceiro;
    return cliente.from("fichas_aluno_parceiro").update(corpo).eq("id", fichaId).select("id").single()
      .then(function (resultado) {
        if (resultado.error) {
          var m054 = mensagem054(resultado.error); // D088/054
          if (m054) { throw new Error(m054); }
          if (ficha_sumiu(resultado.error, true)) { throw global.AlunoIndisponivel.criarErro(); } // D080
          throw new Error("Não deu para salvar essa ficha agora.");
        }
        return resultado.data;
      });
  };

  // --- Treino atual da ficha (item 3 da D045/D050) ---
  //
  // Cada item de `exercicios` já vem pronto da tela no formato
  // `{grupo, subgrupo, src, series, repeticoes, descanso}` (D046/D050)
  // -- este arquivo nunca decide esse formato, só grava o que recebe
  // como um array (nunca undefined/objeto solto).
  function listaDeExerciciosDaFicha(exercicios) {
    return Array.isArray(exercicios) ? exercicios : [];
  }

  // D092 -- contrato unico da divisao com o app: `treino_config.divisao` E `divisao` em cada item.
  // Nunca mais `treino_config: null`: preserva as outras chaves ja gravadas (tipoDivisao, tempoMinutos, series,
  // descanso -- migration 022) e troca so `divisao`. Valores: full_body, ab, abc, abcde, legs_everyday (abcd = legado).
  // Sem `divisao` nos itens, tenta pelas letras dos dias; sem nada, tira so a chave `divisao` (nao fica a de outro treino).
  function divisaoDosExercicios(exercicios) {
    var lista = listaDeExerciciosDaFicha(exercicios);
    var PT = global.PainelTreinos;
    if (PT && PT.divisaoGravada) { var g = PT.divisaoGravada(null, lista); if (g) { return g; } }
    if (PT && PT.divisaoPorLetras && PT.ehTreinoComDias && PT.ehTreinoComDias(lista)) {
      var letras = [];
      lista.forEach(function (e) { if (letras.indexOf(e.dia) === -1) { letras.push(e.dia); } });
      letras.sort();
      var d = PT.divisaoPorLetras(letras, null);
      if (d) { return d.id; }
    }
    return null;
  }
  function montarTreinoConfig(configAtual, exercicios) {
    var cfg = {};
    if (configAtual && typeof configAtual === "object" && !Array.isArray(configAtual)) {
      Object.keys(configAtual).forEach(function (k) { cfg[k] = configAtual[k]; });
    }
    var div = divisaoDosExercicios(exercicios);
    if (div) { cfg.divisao = div; } else { delete cfg.divisao; }
    return Object.keys(cfg).length ? cfg : null;
  }
  FichasStoreSupabase.montarTreinoConfig = montarTreinoConfig;
  function lerTreinoConfigAtual(cliente, fichaId) {
    try {
      return cliente.from("fichas_aluno_parceiro").select("treino_config").eq("id", fichaId).single()
        .then(function (r) { return (r && !r.error && r.data) ? r.data.treino_config : null; }, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  // Aplica um treino-base da biblioteca (`treinos_base_parceiro`,
  // ver `treinos-store.js`): grava uma CÓPIA da lista de exercícios
  // no momento da aplicação -- nunca um link vivo (conferido no
  // comentário real da coluna `treino_exercicios` na migration 022).
  // Editar depois destes exercícios na ficha não toca o treino-base
  // original -- isso é responsabilidade de quem chama, usando
  // `aplicarTreinoPersonalizado` para a próxima edição. `treino_base_id`
  // é validado pelo próprio banco (trigger `valida_treino_base_da_ficha`
  // da 022) -- só aceita um treino-base do mesmo dono desta ficha.
  FichasStoreSupabase.aplicarTreinoBase = function (fichaId, treinoBaseId, exercicios) {
    var cliente = clienteSupabase();
    return lerTreinoConfigAtual(cliente, fichaId).then(function (configAtual) {
      var corpo = {
        treino_modo: "base",
        treino_base_id: treinoBaseId,
        treino_exercicios: listaDeExerciciosDaFicha(exercicios),
        treino_config: montarTreinoConfig(configAtual, exercicios),
        treino_atualizado_em: new Date().toISOString()
      };
      return cliente.from("fichas_aluno_parceiro").update(corpo).eq("id", fichaId).select("id").single();
    }).then(function (resultado) {
      if (resultado.error) {
        if (ficha_sumiu(resultado.error, true)) { throw global.AlunoIndisponivel.criarErro(); } // D080
        if ((resultado.error.message || "").indexOf("não pertence a este parceiro") !== -1) {
          throw new Error("Esse treino-base não pertence a este parceiro.");
        }
        throw new Error("Não deu para aplicar esse treino-base agora.");
      }
      return resultado.data;
    });
  };

  // Monta/edita um treino personalizado direto na ficha, sem vínculo
  // com nenhum treino-base da biblioteca (`treino_base_id` volta a
  // NULL). Mesmo comportamento já usado no modo de demonstração:
  // editar os exercícios de um treino que tinha sido aplicado de uma
  // base também passa por aqui (vira personalizado) -- decidir QUANDO
  // isso acontece é responsabilidade da tela, não desta função.
  // 18/12 (Murilo): `tipoTreino` ("personalizado" | "fera_base") vai em treino_config -- o app le para reabrir no tipo certo.
  FichasStoreSupabase.aplicarTreinoPersonalizado = function (fichaId, exercicios, tipoTreino) {
    var cliente = clienteSupabase();
    return lerTreinoConfigAtual(cliente, fichaId).then(function (configAtual) {
      var cfgNovo = montarTreinoConfig(configAtual, exercicios) || {};
      cfgNovo.tipoTreino = tipoTreino === "fera_base" ? "fera_base" : "personalizado";
      var corpo = {
        treino_modo: "personalizado",
        treino_base_id: null,
        treino_exercicios: listaDeExerciciosDaFicha(exercicios),
        treino_config: cfgNovo,
        treino_atualizado_em: new Date().toISOString()
      };
      return cliente.from("fichas_aluno_parceiro").update(corpo).eq("id", fichaId).select("id").single();
    }).then(function (resultado) {
      if (resultado.error) {
        if (ficha_sumiu(resultado.error, true)) { throw global.AlunoIndisponivel.criarErro(); } // D080
        throw new Error("Não deu para salvar esse treino agora.");
      }
      return resultado.data;
    });
  };

  // 18/12 (Murilo, copiado da ficha da Tecnofit): validade do treino por data
  // (treino_inicio/treino_fim, colunas que já existem) e/ou por número de treinos
  // (treino_config.validadeTreinos). O app usa treino_fim para "treinos vencidos".
  FichasStoreSupabase.definirValidadeTreino = function (fichaId, inicio, fim, nTreinos) {
    var cliente = clienteSupabase();
    var n = nTreinos == null || nTreinos === "" ? null : Number(nTreinos);
    if (n !== null && (!(n >= 1) || n > 500 || n % 1 !== 0)) { return Promise.reject(new Error("Número de treinos deve ficar entre 1 e 500.")); }
    if (inicio && fim && fim < inicio) { return Promise.reject(new Error("O fim da validade não pode ser antes do início.")); }
    // Se a leitura falhar, para: gravar por cima apagaria a divisão e o tipo do treino.
    return cliente.from("fichas_aluno_parceiro").select("treino_config").eq("id", fichaId).single().then(function (lido) {
      if (lido.error) { return lido; }
      var novo = Object.assign({}, lido.data.treino_config || {});
      if (n === null) { delete novo.validadeTreinos; } else { novo.validadeTreinos = n; }
      return cliente.from("fichas_aluno_parceiro")
        .update({ treino_inicio: inicio || null, treino_fim: fim || null, treino_config: novo })
        .eq("id", fichaId).select("id").single();
    }).then(function (r) {
      if (r.error) {
        if (ficha_sumiu(r.error, true)) { throw global.AlunoIndisponivel.criarErro(); }
        throw new Error("Não deu para salvar a validade agora.");
      }
      return r.data;
    });
  };

  // D075 (2026-10-15) -- NAO existe excluir ficha no site (decisao de
  // Murilo: so "Desvincular", igual para todos). Este e o unico caminho
  // que tira uma ficha da lista: a fachada `desvincular_ficha` da
  // migration 045 (Backend D149/D150, ainda so arquivo). Devolve o texto
  // do banco: 'ficha_manual_desvinculada' (ficha feita a mao: so leitura
  // 30 dias, apagada no dia 31, nunca volta) ou 'vinculo_app_encerrado'
  // (aluno do app: o vinculo foi desfeito; vale a 044). As mensagens de
  // erro do banco ja vem em portugues simples ("Ficha nao encontrada.",
  // "Esta ficha ja foi desvinculada em DD/MM/AAAA e sera apagada em ...",
  // "Este aluno nao tem vinculo ativo com voce...") e sao repassadas.
  FichasStoreSupabase.desvincularFicha = function (fichaId) {
    var cliente;
    try {
      cliente = clienteSupabase();
    } catch (erroSincrono) {
      return Promise.reject(erroSincrono);
    }
    return cliente.rpc("desvincular_ficha", { p_ficha_id: fichaId })
      .then(function (resultado) {
        if (resultado.error) {
          if (ficha_sumiu(resultado.error, false)) { throw global.AlunoIndisponivel.criarErro(); } // D080
          if (funcaoAindaNaoExiste(resultado.error)) {
            throw new Error("Desvincular ainda não está disponível -- assim que a Backend publicar a migration 045, o botão passa a funcionar.");
          }
          throw new Error((resultado.error && resultado.error.message) || "Não deu para desvincular agora.");
        }
        return resultado.data;
      });
  };

  // D076 -- id da ficha (ativa) de um aluno vinculado pelo app, para o
  // botao "Desvincular" do detalhe "Vinculados pelo app". So LE: nunca cria
  // ficha (abrirFichaVinculado, da 042, cria; esta nao). Devolve o id
  // (bigint) ou null quando o aluno nao tem ficha. Antes da 045 em producao
  // a coluna desvinculada_em nao existe: refaz a leitura sem o filtro.
  FichasStoreSupabase.fichaIdDoAlunoVinculado = function (alunoUserId) {
    var cliente;
    try {
      cliente = clienteSupabase();
    } catch (erroSincrono) {
      return Promise.reject(erroSincrono);
    }
    function consulta(somenteAtivas) {
      var q = cliente.from("fichas_aluno_parceiro").select("id").eq("aluno_user_id", alunoUserId);
      if (somenteAtivas) { q = q.is("desvinculada_em", null); }
      return q.limit(1);
    }
    return consulta(true).then(function (resultado) {
      if (resultado.error && colunaDesvinculadaEmAusente(resultado.error)) {
        return consulta(false);
      }
      return resultado;
    }).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para conferir a ficha deste aluno agora.");
      }
      var linhas = resultado.data || [];
      return linhas.length ? linhas[0].id : null;
    });
  };

  // D075 -- fichas feitas a mao que o parceiro desvinculou ha menos de 30
  // dias (aba "Desvinculados"): linhas { ficha_id, nome, desvinculada_em,
  // expira_em }. Antes da 045 em producao a funcao nao existe: a lista
  // vem vazia (nao e erro -- ainda nao ha ficha desvinculada possivel).
  FichasStoreSupabase.listarFichasManuaisEmLeitura = function () {
    var cliente;
    try {
      cliente = clienteSupabase();
    } catch (erroSincrono) {
      return Promise.reject(erroSincrono);
    }
    return cliente.rpc("minhas_fichas_manuais_em_leitura", {})
      .then(function (resultado) {
        if (resultado.error) {
          if (funcaoAindaNaoExiste(resultado.error)) {
            return [];
          }
          throw new Error((resultado.error && resultado.error.message) || "Não deu para carregar as fichas desvinculadas agora.");
        }
        return resultado.data || [];
      });
  };

  // D086 -- alunos que EXCLUIRAM a conta e deixaram cobranca/contrato (migration 052,
  // em producao): { ficha_id, nome, telefone, conta_excluida_em, expira_em, nota }.
  // So nome e telefone (a saude ja foi apagada); o pagamento vem da 053. So consulta.
  FichasStoreSupabase.listarFichasContaExcluidaEmLeitura = function () {
    var cliente;
    try {
      cliente = clienteSupabase();
    } catch (erroSincrono) {
      return Promise.reject(erroSincrono);
    }
    return cliente.rpc("minhas_fichas_conta_excluida_em_leitura", {})
      .then(function (resultado) {
        if (resultado.error) {
          if (funcaoAindaNaoExiste(resultado.error)) {
            return [];
          }
          throw new Error("Não deu para carregar os alunos que excluíram a conta agora.");
        }
        return resultado.data || [];
      });
  };

  // --- Medições: histórico puro, nunca sobrescreve (append-only
  // "por natureza", conferido no comentário real da tabela) ---
  FichasStoreSupabase.listarMedicoes = function (fichaId) {
    var cliente = clienteSupabase();
    return cliente.from("medidas_parceiro").select("*").eq("ficha_id", fichaId)
      .order("data", { ascending: false })
      .then(function (resultado) {
        if (resultado.error) {
          throw new Error("Não deu para ler o histórico de medições agora.");
        }
        return resultado.data || [];
      });
  };

  var CAMPOS_MEDICAO_GRAVAVEIS = [
    "data", "altura_cm", "peso_kg", "percentual_gordura", "abdomen_cm",
    "quadril_cm", "peito_cm", "braco_cm", "coxa_cm", "panturrilha_cm"
  ];

  FichasStoreSupabase.adicionarMedicao = function (fichaId, medicao) {
    var cliente = clienteSupabase();
    medicao = medicao || {};
    return usuarioAtual().then(function (uid) {
      var corpo = { ficha_id: fichaId, registrado_por: uid };
      CAMPOS_MEDICAO_GRAVAVEIS.forEach(function (campo) {
        if (medicao[campo] !== undefined && medicao[campo] !== "") {
          corpo[campo] = medicao[campo];
        }
      });
      return cliente.from("medidas_parceiro").insert(corpo).select("id").single()
        .then(function (resultado) {
          if (resultado.error) {
            var m054 = mensagem054(resultado.error); // D088/054
            if (m054) { throw new Error(m054); }
            if (ficha_sumiu(resultado.error, true)) { throw global.AlunoIndisponivel.criarErro(); } // D080
            throw new Error("Não deu para registrar essa medição agora.");
          }
          return resultado.data;
        });
    });
  };

  // IMC nunca é gravado (coluna não existe de propósito) -- só
  // calculado aqui, para exibição. Devolve null se faltar peso/altura
  // ou se a altura for zero (evita divisão por zero).
  // D088/054: ficha de aluno do app nasce com a marca; enquanto existir, o banco
  // recusa anamnese, testes fisicos e medidas. A marca sai ao salvar a ficha
  // com a declaracao (atualizarFicha ja grava a versao do Termo).
  FichasStoreSupabase.fichaPendenteDeDeclaracao = function (ficha) {
    return !!(ficha && ficha.versao_termo_parceiro === MARCA_VINCULO_APP);
  };
  FichasStoreSupabase.mensagemDaRecusa054 = mensagem054;

  FichasStoreSupabase.calcularImc = function (pesoKg, alturaCm) {
    var peso = Number(pesoKg);
    var altura = Number(alturaCm);
    if (!peso || !altura) {
      return null;
    }
    var alturaM = altura / 100;
    return peso / (alturaM * alturaM);
  };

  // 18/12 (Murilo) -- "Treino do Fera": o aluno segue o app ao vivo, como se treinasse sozinho. A ficha fica sem
  // lista (treino_modo "nenhum") e o motor do app monta cada treino na hora. Mesmo gravado pelo app (MontarTreino).
  FichasStoreSupabase.usarTreinoDoFera = function (fichaId) {
    var cliente = clienteSupabase();
    return lerTreinoConfigAtual(cliente, fichaId).then(function (configAtual) {
      var cfg = (configAtual && typeof configAtual === "object" && !Array.isArray(configAtual)) ? Object.assign({}, configAtual) : {};
      cfg.tipoTreino = "fera";
      var corpo = { treino_modo: "nenhum", treino_base_id: null, treino_exercicios: [], treino_config: cfg, treino_atualizado_em: new Date().toISOString() };
      return cliente.from("fichas_aluno_parceiro").update(corpo).eq("id", fichaId).select("id").single();
    }).then(function (resultado) {
      if (resultado.error) {
        if (ficha_sumiu(resultado.error, true)) { throw global.AlunoIndisponivel.criarErro(); }
        throw new Error("Não deu para salvar esse treino agora.");
      }
    });
  };

  FichasStoreSupabase.VERSAO_TERMO_PARCEIRO = VERSAO_TERMO_PARCEIRO_ATUAL;
  global.FichasStore = FichasStoreSupabase;
  global.FichasStoreSupabase = FichasStoreSupabase;
})(typeof window !== "undefined" ? window : global);
