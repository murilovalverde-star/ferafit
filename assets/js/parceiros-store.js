// =============================================================
// Fera Fit — Camada de dados de PARCEIROS (cadastro, aprovação,
// perfil e cobrança de academias e personais)
//
// D036 do Orquestrador (2026-09-29): "camada de dados trocável —
// demonstração hoje, Supabase depois". Este arquivo separa uma
// interface única (as funções que as telas chamam) com duas
// implementações: `ParceirosStoreDemo` (tudo em localStorage, ativa
// hoje) e `ParceirosStoreSupabase`. Trocar de demo para Supabase é
// trocar só a linha `global.ParceirosStore = ParceirosStoreDemo;` no
// fim deste arquivo — nenhuma tela (admin.html, parceiro.html) muda.
//
// D037 do Orquestrador (2026-09-29): login, cadastro (academia e
// personal, via Edge Function) e fotos de `ParceirosStoreSupabase`
// já estão implementados de verdade e testados localmente (Node.js +
// Playwright, cliente Supabase mockado) — seguindo o código real da
// Backend (migration 019 e as duas Edge Functions, lidas só leitura).
// AINDA ASSIM, a linha `global.ParceirosStore` no fim deste arquivo
// continua em `ParceirosStoreDemo`: a migration 019 tem, no próprio
// arquivo dela, "SÓ O ARQUIVO... Não aplique. Nada aqui foi rodado em
// produção" — então o banco real ainda rejeitaria esses caminhos. A
// troca só acontece depois que a Backend confirmar (D089 dela) que a
// 019 foi aplicada. As 19 funções de gestão do admin (aprovar,
// cobrança, faixas etc.) continuam como stub — dependem da 020/022,
// que a Backend ainda não escreveu (D037, item 3).
//
// Nenhuma linha deste arquivo chama tabela nova do Supabase direto
// (cadastro passa pela Edge Function, nunca por INSERT do navegador —
// a própria 019 bloqueia esse caminho de propósito) nem usa chave
// além da `publishable`.
//
// Nomes de campo e de regra seguem os dois specs da Backend (lidos só
// para uso como guia, nenhuma tabela real é tocada):
//   - SPEC_admin_parceiros_001.md — aprovação, perfil (nunca dado de
//     aluno), cobrança manual append-only, faixas, suspender/reativar.
//   - SPEC_parceiro_auth_e_fotos_001.md — cadastro com aprovação para
//     os dois tipos, senha escolhida pelo personal no próprio cadastro,
//     foto de perfil + galeria de até 6 fotos para os dois.
//
// Propositalmente separado de `dados-demo.js` (que cuida de aluno/
// treino) — são domínios diferentes: quem É parceiro (este arquivo)
// vs. o que o parceiro FAZ com os próprios alunos (dados-demo.js).
//
// Faixas comerciais (30/50/100/+100 alunos, preço indefinido) seguem
// o texto literal da D036 — nota para o Orquestrador registrada no
// STATUS.md: são diferentes da faixa técnica `cota_faixas` (5/10/20/
// 50/100/+100) já em produção; a `SPEC_admin_parceiros_001.md` (seção
// 1.2) deixou essa divergência como pergunta em aberto para Murilo, e
// a D036 parece resolvê-la, mas quem precisa fechar isso de vez na
// migration real é a Backend, não esta camada de demonstração.
//
// Senha do personal (cadastro, D036/P69): esta camada NUNCA guarda o
// texto da senha digitada — só a existência dela (`senhaDefinida`).
// Não há autenticação real aqui (isso é Supabase Auth, fora do escopo
// desta IA — ver P24 do STATUS.md), então guardar o texto da senha
// não serviria a nada, e evita ficar com uma credencial em texto puro
// dentro do localStorage mesmo sendo só demonstração.
//
// Fotos e galeria: sem Supabase Storage real ainda, esta camada não
// guarda os bytes da imagem (evita inchar o localStorage) — só nome e
// tamanho de cada arquivo escolhido, suficiente para a tela mostrar
// "3 de 6 fotos enviadas" etc. Pré-visualização na tela usa
// `URL.createObjectURL` (só na memória do navegador, nunca gravado).
// =============================================================

(function (global) {
  "use strict";

  var CHAVE_LOCALSTORAGE = "ferafit_parceiros_v1";
  var MAX_FOTOS_GALERIA = 6;

  // Faixas comerciais da D036 — preço NULL até Murilo definir; nunca
  // fixo em código (mesma regra da SPEC_admin_parceiros_001.md, seção
  // 2.1: qualquer ajuste de preço é dado, nunca migration nova).
  var FAIXAS_PADRAO = [
    { id: "ate_30", rotulo: "Até 30 alunos", limiteAlunos: 30, precoMensal: null, precoExcedentePorAluno: null },
    { id: "ate_50", rotulo: "Até 50 alunos", limiteAlunos: 50, precoMensal: null, precoExcedentePorAluno: null },
    { id: "ate_100", rotulo: "Até 100 alunos", limiteAlunos: 100, precoMensal: null, precoExcedentePorAluno: null },
    { id: "mais_100", rotulo: "Mais de 100 alunos", limiteAlunos: null, precoMensal: null, precoExcedentePorAluno: null }
  ];

  function estadoPadrao() {
    return {
      versao: 1,
      academias: [],
      personais: [],
      // Append-only — espelha `parceiro_cobrancas` (SPEC_admin, 2.2).
      // Uma correção é sempre uma linha nova, nunca UPDATE/DELETE.
      cobrancas: [],
      // Append-only — espelha `parceiro_acoes_admin` (SPEC_admin, 2.3).
      acoesAdmin: [],
      faixas: FAIXAS_PADRAO.map(function (f) {
        return { id: f.id, rotulo: f.rotulo, limiteAlunos: f.limiteAlunos, precoMensal: f.precoMensal, precoExcedentePorAluno: f.precoExcedentePorAluno };
      })
    };
  }

  function carregarEstado() {
    var bruto;
    try {
      bruto = localStorage.getItem(CHAVE_LOCALSTORAGE);
    } catch (e) {
      return estadoPadrao();
    }
    if (!bruto) {
      return estadoPadrao();
    }
    try {
      var estado = JSON.parse(bruto);
      if (!estado || estado.versao !== 1) {
        return estadoPadrao();
      }
      if (!estado.academias) estado.academias = [];
      if (!estado.personais) estado.personais = [];
      if (!estado.cobrancas) estado.cobrancas = [];
      if (!estado.acoesAdmin) estado.acoesAdmin = [];
      if (!estado.faixas || !estado.faixas.length) estado.faixas = estadoPadrao().faixas;
      return estado;
    } catch (e) {
      return estadoPadrao();
    }
  }

  function salvarEstado(estado) {
    try {
      localStorage.setItem(CHAVE_LOCALSTORAGE, JSON.stringify(estado));
    } catch (e) {
      // Sem storage disponível — a sessão de teste atual continua
      // funcionando em memória, só não sobrevive a um recarregamento.
    }
  }

  function gerarId(prefixo) {
    return prefixo + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function hojeISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function diasEntre(isoAntiga, isoNova) {
    var a = new Date(isoAntiga + "T00:00:00");
    var b = new Date(isoNova + "T00:00:00");
    return Math.round((b - a) / 86400000);
  }

  function listaPorTipo(estado, tipo) {
    if (tipo !== "academia" && tipo !== "personal") {
      throw new Error("Tipo de parceiro inválido: " + tipo + " (use 'academia' ou 'personal').");
    }
    return tipo === "academia" ? estado.academias : estado.personais;
  }

  function encontrarParceiro(estado, tipo, id) {
    var lista = listaPorTipo(estado, tipo);
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].id === id) {
        return lista[i];
      }
    }
    return null;
  }

  function exigirParceiro(estado, tipo, id) {
    var p = encontrarParceiro(estado, tipo, id);
    if (!p) {
      throw new Error("Parceiro não encontrado: " + tipo + "/" + id);
    }
    return p;
  }

  function normalizarArquivos(lista, max) {
    var arr = (lista || []).slice(0, max || MAX_FOTOS_GALERIA);
    return arr.map(function (f) {
      return { nomeArquivo: (f && f.name) || "arquivo", tamanhoKB: f && f.size ? Math.round(f.size / 1024) : null };
    });
  }

  // ===========================================================
  // IMPLEMENTAÇÃO DE DEMONSTRAÇÃO — tudo em localStorage do navegador
  // ===========================================================
  var ParceirosStoreDemo = {};

  // --- Cadastro (SPEC_parceiro_auth_e_fotos_001.md, seções 2.1/2.2) ---

  ParceirosStoreDemo.cadastrarAcademia = function (dados) {
    dados = dados || {};
    var estado = carregarEstado();
    var registro = {
      id: gerarId("academia"),
      tipo: "academia",
      criadoEm: Date.now(),
      // Nasce inativa — passa por aprovação, igual ao personal (P68/D083).
      ativa: false,
      nome: (dados.nome || "").trim(),
      cnpj: (dados.cnpj || "").trim(),
      endereco: (dados.endereco || "").trim(),
      cidade: (dados.cidade || "").trim(),
      responsavel: (dados.responsavel || "").trim(),
      telefone: (dados.telefone || "").trim(),
      // D042 (2026-09-30) — apresentação pública, texto livre curto.
      // Corresponde à coluna academias.apresentacao da migration 024
      // (Backend, ainda não aplicada) — 500 caracteres é limite de tela
      // (maxlength em parceiro.html); aqui só reforça o mesmo teto.
      apresentacao: (dados.apresentacao || "").trim().slice(0, 500),
      email: (dados.email || "").trim(),
      fotoPerfil: dados.fotoPerfil ? normalizarArquivos([dados.fotoPerfil], 1)[0] : null,
      galeria: normalizarArquivos(dados.galeria, MAX_FOTOS_GALERIA),
      faixaId: null,
      limiteAlunos: null,
      desativadoEm: null
    };
    estado.academias.push(registro);
    salvarEstado(estado);
    return registro;
  };

  ParceirosStoreDemo.cadastrarPersonal = function (dados) {
    dados = dados || {};
    var estado = carregarEstado();
    var registro = {
      id: gerarId("personal"),
      tipo: "personal",
      criadoEm: Date.now(),
      // Nasce inativo — passa por aprovação (P69/D083: senha já escolhida
      // no cadastro, mas o painel só libera depois de aprovado).
      ativo: false,
      nome: (dados.nome || "").trim(),
      cref: (dados.cref || "").trim(),
      formacao: (dados.formacao || "").trim(),
      especializacao: (dados.especializacao || "").trim(),
      cidade: (dados.cidade || "").trim(),
      bairro: (dados.bairro || "").trim(),
      experiencias: (dados.experiencias || "").trim(),
      telefone: (dados.telefone || "").trim(),
      // D042 (2026-09-30) — apresentação pública, texto livre curto.
      // Corresponde à coluna personais.apresentacao da migration 024
      // (Backend, ainda não aplicada) — 500 caracteres é limite de tela
      // (maxlength em parceiro.html); aqui só reforça o mesmo teto.
      apresentacao: (dados.apresentacao || "").trim().slice(0, 500),
      email: (dados.email || "").trim(),
      // Nunca guarda o texto da senha — ver nota no cabeçalho do arquivo.
      senhaDefinida: !!(dados.senha && dados.senha.length),
      fotoPerfil: dados.fotoPerfil ? normalizarArquivos([dados.fotoPerfil], 1)[0] : null,
      galeria: normalizarArquivos(dados.galeria, MAX_FOTOS_GALERIA),
      faixaId: null,
      limiteAlunos: null,
      desativadoEm: null
    };
    estado.personais.push(registro);
    salvarEstado(estado);
    return registro;
  };

  // --- Fila de aprovação e listagens (SPEC_admin, seção 1, item 2) ---

  ParceirosStoreDemo.listarPendentes = function () {
    var estado = carregarEstado();
    var pendentes = estado.academias.filter(function (a) { return !a.ativa; })
      .concat(estado.personais.filter(function (p) { return !p.ativo; }));
    return pendentes.sort(function (a, b) { return a.criadoEm - b.criadoEm; });
  };

  ParceirosStoreDemo.listarAtivos = function () {
    var estado = carregarEstado();
    var ativos = estado.academias.filter(function (a) { return a.ativa; })
      .concat(estado.personais.filter(function (p) { return p.ativo; }));
    return ativos.sort(function (a, b) { return a.criadoEm - b.criadoEm; });
  };

  ParceirosStoreDemo.listarTodos = function () {
    var estado = carregarEstado();
    return estado.academias.concat(estado.personais).sort(function (a, b) { return b.criadoEm - a.criadoEm; });
  };

  // --- Perfil — nunca dado sensível de aluno (SPEC_admin, seção 3.3) ---
  // Só contagem/faixa, igual à função admin_perfil_parceiro da spec:
  // nunca faz join com medidas, avaliações nem treino do aluno.

  ParceirosStoreDemo.perfilParceiro = function (tipo, id) {
    var estado = carregarEstado();
    var p = exigirParceiro(estado, tipo, id);
    return {
      id: p.id,
      tipo: p.tipo,
      nome: p.nome,
      ativo: tipo === "academia" ? p.ativa : p.ativo,
      faixaId: p.faixaId,
      limiteAlunos: p.limiteAlunos,
      // Contagem real de alunos vinculados vem do banco (vínculo
      // aluno-parceiro ainda não existe nesta camada de demonstração,
      // que só cuida do cadastro do próprio parceiro) — 0 por enquanto.
      alunosAtivos: 0,
      criadoEm: p.criadoEm
    };
  };

  // --- Aprovar / recusar / suspender / reativar (SPEC_admin, 3.4) ---
  // Cada ação também grava uma linha de auditoria, igual à spec.

  function registrarAcaoAdmin(estado, tipo, id, acao, motivo) {
    estado.acoesAdmin.push({
      id: gerarId("acao"),
      tipo: tipo,
      parceiroId: id,
      acao: acao,
      motivo: (motivo || "").trim() || null,
      criadoEm: Date.now()
    });
  }

  ParceirosStoreDemo.aprovarParceiro = function (tipo, id) {
    var estado = carregarEstado();
    var p = exigirParceiro(estado, tipo, id);
    if (tipo === "academia") { p.ativa = true; } else { p.ativo = true; }
    p.desativadoEm = null;
    registrarAcaoAdmin(estado, tipo, id, "aprovado", null);
    salvarEstado(estado);
    return p;
  };

  ParceirosStoreDemo.recusarParceiro = function (tipo, id, motivo) {
    var estado = carregarEstado();
    var p = exigirParceiro(estado, tipo, id);
    // Recusa não reverte nenhum campo — ativo/ativa nunca chegaram a
    // ser true (mesma nota da SPEC_admin, seção 3.4).
    registrarAcaoAdmin(estado, tipo, id, "recusado", motivo);
    salvarEstado(estado);
    return p;
  };

  ParceirosStoreDemo.suspenderParceiro = function (tipo, id, motivo) {
    var estado = carregarEstado();
    var p = exigirParceiro(estado, tipo, id);
    if (tipo === "academia") { p.ativa = false; } else { p.ativo = false; }
    p.desativadoEm = hojeISO();
    registrarAcaoAdmin(estado, tipo, id, "suspenso", motivo);
    salvarEstado(estado);
    return p;
  };

  ParceirosStoreDemo.reativarParceiro = function (tipo, id) {
    var estado = carregarEstado();
    var p = exigirParceiro(estado, tipo, id);
    if (tipo === "academia") { p.ativa = true; } else { p.ativo = true; }
    p.desativadoEm = null;
    registrarAcaoAdmin(estado, tipo, id, "reativado", null);
    salvarEstado(estado);
    return p;
  };

  ParceirosStoreDemo.historicoAcoesAdmin = function (tipo, id) {
    var estado = carregarEstado();
    return estado.acoesAdmin.filter(function (a) { return a.tipo === tipo && a.parceiroId === id; })
      .sort(function (a, b) { return b.criadoEm - a.criadoEm; });
  };

  // --- Cobrança e pagamento — histórico append-only (SPEC_admin, 2.2/3.5) ---
  // Nunca editado nem apagado: uma correção é sempre um registro novo,
  // tipo "ajuste", referenciando o que corrigiu.

  ParceirosStoreDemo.registrarCobranca = function (tipo, id, valor, vencimento, observacao) {
    var estado = carregarEstado();
    exigirParceiro(estado, tipo, id);
    if (!(valor >= 0)) {
      throw new Error("Valor da cobrança precisa ser um número >= 0.");
    }
    var registro = {
      id: gerarId("cobranca"),
      tipo: tipo,
      parceiroId: id,
      tipoEvento: "cobranca",
      valor: valor,
      vencimento: vencimento || null,
      formaPagamento: null,
      observacao: (observacao || "").trim() || null,
      criadoEm: Date.now()
    };
    estado.cobrancas.push(registro);
    salvarEstado(estado);
    return registro;
  };

  ParceirosStoreDemo.registrarPagamento = function (tipo, id, valor, formaPagamento, observacao) {
    var estado = carregarEstado();
    exigirParceiro(estado, tipo, id);
    if (!(valor >= 0)) {
      throw new Error("Valor do pagamento precisa ser um número >= 0.");
    }
    if (["pix", "transferencia", "outro"].indexOf(formaPagamento) === -1) {
      throw new Error("Forma de pagamento precisa ser 'pix', 'transferencia' ou 'outro'.");
    }
    var registro = {
      id: gerarId("pagamento"),
      tipo: tipo,
      parceiroId: id,
      tipoEvento: "pagamento",
      valor: valor,
      vencimento: null,
      formaPagamento: formaPagamento,
      observacao: (observacao || "").trim() || null,
      criadoEm: Date.now()
    };
    estado.cobrancas.push(registro);
    salvarEstado(estado);
    return registro;
  };

  // Correção manual — nunca UPDATE/DELETE de linha antiga (SPEC_admin, 2.2).
  ParceirosStoreDemo.registrarAjuste = function (tipo, id, valor, observacaoObrigatoria) {
    var estado = carregarEstado();
    exigirParceiro(estado, tipo, id);
    if (!observacaoObrigatoria || !observacaoObrigatoria.trim()) {
      throw new Error("Um ajuste precisa dizer o que está corrigindo (observação obrigatória).");
    }
    var registro = {
      id: gerarId("ajuste"),
      tipo: tipo,
      parceiroId: id,
      tipoEvento: "ajuste",
      valor: valor,
      vencimento: null,
      formaPagamento: null,
      observacao: observacaoObrigatoria.trim(),
      criadoEm: Date.now()
    };
    estado.cobrancas.push(registro);
    salvarEstado(estado);
    return registro;
  };

  ParceirosStoreDemo.historicoCobranca = function (tipo, id) {
    var estado = carregarEstado();
    return estado.cobrancas.filter(function (c) { return c.tipo === tipo && c.parceiroId === id; })
      .sort(function (a, b) { return b.criadoEm - a.criadoEm; });
  };

  // "Em dia / vencido há N dias" — calculado na consulta, nunca
  // gravado (SPEC_admin, seção 3.2). Quitação pela cobrança mais
  // antiga primeiro (FIFO) — decisão explícita da D036, resolvendo o
  // ponto que a spec tinha deixado em aberto (seção 6, item 3): cada
  // pagamento (em ordem de registro) quita a cobrança em aberto mais
  // antiga (em ordem de vencimento) que ainda não tinha pagamento.
  ParceirosStoreDemo.statusCobranca = function (tipo, id) {
    var estado = carregarEstado();
    exigirParceiro(estado, tipo, id);
    var eventos = estado.cobrancas.filter(function (c) { return c.tipo === tipo && c.parceiroId === id; });
    var cobrancas = eventos.filter(function (c) { return c.tipoEvento === "cobranca"; })
      .slice().sort(function (a, b) { return (a.vencimento || "") < (b.vencimento || "") ? -1 : 1; });
    var pagamentos = eventos.filter(function (c) { return c.tipoEvento === "pagamento"; })
      .slice().sort(function (a, b) { return a.criadoEm - b.criadoEm; });

    var ultimoVencimento = cobrancas.length ? cobrancas[cobrancas.length - 1].vencimento : null;
    var ultimoPagamentoEm = pagamentos.length ? pagamentos[pagamentos.length - 1].criadoEm : null;

    if (!cobrancas.length) {
      return { ultimoVencimento: null, ultimoPagamentoEm: ultimoPagamentoEm, diasEmAtraso: 0, rotulo: "sem cobrança registrada" };
    }

    // FIFO: o pagamento nº (i+1), em ordem de registro, quita a
    // cobrança nº (i+1), em ordem de vencimento.
    var quitadas = pagamentos.length;
    if (quitadas >= cobrancas.length) {
      return { ultimoVencimento: ultimoVencimento, ultimoPagamentoEm: ultimoPagamentoEm, diasEmAtraso: 0, rotulo: "em dia" };
    }

    var cobrancaEmAberto = cobrancas[quitadas]; // a mais antiga ainda não quitada
    var hoje = hojeISO();
    var dias = cobrancaEmAberto.vencimento ? diasEntre(cobrancaEmAberto.vencimento, hoje) : 0;
    var diasEmAtraso = Math.max(0, dias);
    return {
      ultimoVencimento: ultimoVencimento,
      ultimoPagamentoEm: ultimoPagamentoEm,
      diasEmAtraso: diasEmAtraso,
      rotulo: diasEmAtraso > 0 ? ("vencido há " + diasEmAtraso + " dia" + (diasEmAtraso === 1 ? "" : "s")) : "em dia"
    };
  };

  // --- Faixas comerciais (SPEC_admin, seções 1.2/2.1) ---

  ParceirosStoreDemo.listarFaixas = function () {
    var estado = carregarEstado();
    return estado.faixas.slice();
  };

  ParceirosStoreDemo.definirPrecoFaixa = function (faixaId, precoMensal, precoExcedentePorAluno) {
    var estado = carregarEstado();
    var faixa = null;
    for (var i = 0; i < estado.faixas.length; i++) {
      if (estado.faixas[i].id === faixaId) { faixa = estado.faixas[i]; break; }
    }
    if (!faixa) {
      throw new Error("Faixa não encontrada: " + faixaId);
    }
    faixa.precoMensal = (precoMensal === null || precoMensal === "" || precoMensal === undefined) ? null : Number(precoMensal);
    faixa.precoExcedentePorAluno = (precoExcedentePorAluno === null || precoExcedentePorAluno === "" || precoExcedentePorAluno === undefined) ? null : Number(precoExcedentePorAluno);
    salvarEstado(estado);
    return faixa;
  };

  ParceirosStoreDemo.definirFaixaParceiro = function (tipo, id, faixaId) {
    var estado = carregarEstado();
    var p = exigirParceiro(estado, tipo, id);
    var faixa = null;
    for (var i = 0; i < estado.faixas.length; i++) {
      if (estado.faixas[i].id === faixaId) { faixa = estado.faixas[i]; break; }
    }
    if (!faixa) {
      throw new Error("Faixa não encontrada: " + faixaId);
    }
    p.faixaId = faixaId;
    p.limiteAlunos = faixa.limiteAlunos;
    salvarEstado(estado);
    return p;
  };

  // ===========================================================
  // IMPLEMENTAÇÃO SUPABASE — D037 do Orquestrador (2026-09-29).
  //
  // Cobre só o que a migration 019 (`fase2/sql/019_parceiro_auth_e_
  // fotos.sql`, lida por inteiro, só leitura) e as Edge Functions
  // `signup-personal`/`signup-academia` (lidas por inteiro, só
  // leitura) já resolvem hoje: LOGIN, CADASTRO e FOTOS. As 19 funções
  // de gestão do admin (aprovar, cobrança, faixas etc.) continuam
  // como stub abaixo — dependem das migrations 020/022, que a
  // Backend ainda não escreveu (D037, item 3).
  //
  // ⚠️ A migration 019 tem, no próprio arquivo, o aviso "SÓ O
  // ARQUIVO... Não aplique. Nada aqui foi rodado em produção." —
  // esta implementação foi escrita e testada localmente, mas o site
  // publicado continua em `ParceirosStoreDemo` (ver a última linha
  // deste arquivo) até a Backend confirmar (D089 dela) que a 019 foi
  // de fato aplicada. Trocar a chave abaixo antes disso quebraria o
  // site ao vivo, porque o banco real ainda rejeita esses caminhos.
  //
  // Só a chave `publishable`, nunca `service_role` — em nenhuma
  // função deste arquivo.
  //
  // Campos enviados às Edge Functions são exatamente os que elas
  // aceitam hoje (Edge Function ignora qualquer campo a mais, mas
  // esta implementação já nem envia): `signup-personal` só recebe
  // `nome_exibicao`/`cref`; `signup-academia` só recebe `nome`/
  // `cidade`/`uf`. Os demais campos que o formulário do site já
  // coleta (Formação, Especialização, CNPJ, Endereço, Responsável,
  // Telefone) não têm coluna em `personais`/`academias` ainda — TODO
  // sinalizado no próprio código da Backend, não desta IA.
  // ===========================================================

  var ParceirosStoreSupabase = {};

  var SUPABASE_URL = "https://jgzbxouzqtwfjapnfooj.supabase.co";
  var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_vKEyW3okSfWu_RtxR-vbuw_Vl711Dy_";

  // Convenção de path da migration 019 (seção 5, comentário técnico):
  // bucket de PERFIL não tem subpasta (id é o próprio nome do
  // arquivo); bucket de GALERIA tem subpasta por id + arquivo com
  // nome aleatório dentro dela.
  var BUCKETS = {
    academia: { perfil: "foto-perfil-academia", galeria: "galeria-academia" },
    personal: { perfil: "foto-perfil-personal", galeria: "galeria-personal" }
  };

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
  global.ParceirosStoreSupabaseTestes_definirCliente = function (clienteFake) {
    clienteSupabase._instancia = clienteFake;
  };

  function extensaoArquivo(arquivo) {
    var nome = (arquivo && arquivo.name) || "";
    var partes = nome.split(".");
    if (partes.length > 1) {
      return partes[partes.length - 1].toLowerCase();
    }
    // Sem nome com extensão (ex.: blob) — cai para o tipo MIME.
    var tipo = (arquivo && arquivo.type) || "";
    if (tipo.indexOf("png") !== -1) return "png";
    if (tipo.indexOf("webp") !== -1) return "webp";
    return "jpg";
  }

  function uuidSimples() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  // Traduz os códigos de erro documentados nas duas Edge Functions
  // (signup-personal/index.ts, signup-academia/index.ts) para uma
  // mensagem em português — nunca mostra o código cru na tela.
  var MENSAGENS_ERRO_EDGE_FUNCTION = {
    nome_exibicao_obrigatorio: "Informe seu nome de exibição.",
    nome_obrigatorio: "Informe o nome da academia.",
    nao_autenticado: "Sessão inválida — faça login de novo e tente outra vez.",
    metodo_nao_permitido: "Erro interno (método não permitido) — avise o suporte.",
    cref_invalido: "CREF inválido. Use o formato 000000-G/UF e preencha o cadastro de novo.",
    termo_desatualizado: "O Termo do Parceiro mudou. Recarregue a página e preencha o cadastro de novo.",
    falha_cadastro: "Não deu para concluir o cadastro agora. Tenta de novo em instantes.",
    // D071 (2026-10-10) -- migration 043 da Backend: as Edge Functions
    // signup-personal/signup-academia agora exigem aceite_termo_parceiro_versao
    // no corpo (gatilho BEFORE INSERT em personais/academias). Mesmo texto da
    // caixa de aceite da tela (D069 Parte 3), para o erro nunca surpreender.
    aceite_termo_parceiro_obrigatorio: "É necessário aceitar o Termo do Parceiro e a Política de Privacidade para concluir o cadastro."
  };

  function mensagemErroEdgeFunction(corpoResposta) {
    var codigo = corpoResposta && corpoResposta.error;
    return MENSAGENS_ERRO_EDGE_FUNCTION[codigo] || "Não deu para concluir o cadastro agora. Tenta de novo em instantes.";
  }

  // Chama uma Edge Function de cadastro (signup-personal ou
  // signup-academia) com o token da sessão recém-criada pelo signUp.
  // Nunca insere direto em personais/academias — a 019 bloqueia isso
  // de propósito (REVOKE INSERT), e é a Edge Function (service_role,
  // do lado do servidor) quem cria a linha e atribui o papel.
  function chamarEdgeFunctionCadastro(nomeFuncao, accessToken, corpo) {
    return global.fetch(SUPABASE_URL + "/functions/v1/" + nomeFuncao, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_PUBLISHABLE_KEY,
        "Authorization": "Bearer " + accessToken
      },
      body: JSON.stringify(corpo)
    }).then(function (resposta) {
      return resposta.json().catch(function () { return {}; }).then(function (corpoResposta) {
        if (!resposta.ok || !corpoResposta || corpoResposta.ok !== true) {
          var erroCadastro = new Error(mensagemErroEdgeFunction(corpoResposta));
          erroCadastro.codigo = corpoResposta && corpoResposta.error;
          // 400 e 409 não mudam tentando de novo: é dado do formulário ou conta que já tem outro cadastro.
          erroCadastro.definitivo = resposta.status === 400 || resposta.status === 409;
          if (erroCadastro.definitivo && !MENSAGENS_ERRO_EDGE_FUNCTION[erroCadastro.codigo]) {
            erroCadastro.message = "Algum dado do cadastro não foi aceito. Confira cidade e UF (ex.: São Paulo / SP) e preencha de novo.";
          }
          throw erroCadastro;
        }
        return corpoResposta;
      });
    });
  }

  // --- Login (Supabase Auth, e-mail e senha — 019 não mexe em
  //     auth.users, só em personais/academias/storage) ---

  // "Esqueci a senha": o mesmo link que o app manda, para /criar-senha.html.
  ParceirosStoreSupabase.pedirNovaSenha = function (email) {
    return clienteSupabase().auth.resetPasswordForEmail(email, { redirectTo: "https://ferafit.app.br/criar-senha.html" }).then(function (r) {
      if (r.error) { throw new Error("Não deu para enviar agora. Tente de novo em um minuto."); }
    });
  };

  ParceirosStoreSupabase.entrarComEmailSenha = function (email, senha) {
    var cliente = clienteSupabase();
    return cliente.auth.signInWithPassword({ email: (email || "").trim(), password: senha || "" })
      .then(function (resultado) {
        if (resultado.error) {
          // D102 item 1: e-mail ainda nao confirmado nao e "senha errada".
          var codigoErro = resultado.error.code || "";
          var textoErro = resultado.error.message || "";
          if (codigoErro === "email_not_confirmed" || /not confirmed/i.test(textoErro)) {
            throw new Error("Confirme seu e-mail pelo link que enviamos e tente entrar de novo.");
          }
          throw new Error("E-mail ou senha incorretos.");
        }
        var dadosLogin = resultado.data;
        var sessaoLogin = dadosLogin && dadosLogin.session;
        // Sem nada neste navegador, vale a cópia que foi junto com a conta (preencheu num aparelho, entrou em outro).
        var pendente = lerCadastroPendente(email) || cadastroGuardadoNaConta(sessaoLogin);
        if (!pendente || !sessaoLogin || !sessaoLogin.access_token) {
          return dadosLogin;
        }
        // D102 item 1: primeiro login depois da confirmacao -- conclui o cadastro guardado.
        var concluir = pendente.tipo === "academia"
          ? concluirCadastroAcademia(sessaoLogin, pendente.dados)
          : concluirCadastroPersonal(sessaoLogin, pendente.dados);
        return concluir.then(function () {
          limparCadastroPendente();
          return limparCadastroNaConta(cliente, sessaoLogin).then(function () { return dadosLogin; });
        }, function (erroConclusao) {
          if (!erroConclusao || !erroConclusao.definitivo) { throw erroConclusao; }
          limparCadastroPendente();
          return limparCadastroNaConta(cliente, sessaoLogin).then(function () { throw erroConclusao; });
        }).catch(function (erroConclusao) {
          // Conta que já é de outro tipo de parceiro: entra normalmente na conta que tem.
          if (erroConclusao && erroConclusao.codigo === "papel_ja_definido") { return dadosLogin; }
          // Falha passageira mantem o pendente para uma nova tentativa. Sai só deste navegador.
          return Promise.resolve(cliente.auth.signOut({ scope: "local" })).catch(function () {}).then(function () {
            throw new Error((erroConclusao && erroConclusao.message) || "Não deu para concluir o cadastro agora. Tenta de novo em instantes.");
          });
        });
      });
  };

  ParceirosStoreSupabase.sairDaConta = function () {
    var cliente = clienteSupabase();
    return cliente.auth.signOut();
  };

  // --- Cadastro (signUp + Edge Function — nunca INSERT direto) ---

  // O formulario de academia junta cidade e UF num campo so ("Sao
  // Paulo / SP" -- decisao de tela, registrada na propria migration
  // 024). A Edge Function signup-academia (019) espera os dois campos
  // separados, entao dividimos aqui antes de chamar.
  function dividirCidadeUf(textoCombinado) {
    var texto = (textoCombinado || "").trim();
    if (!texto) {
      return { cidade: "", uf: "" };
    }
    var partes = texto.split("/");
    if (partes.length >= 2) {
      return { cidade: partes[0].trim(), uf: partes.slice(1).join("/").trim() };
    }
    return { cidade: texto, uf: "" };
  }

  // Envia foto de perfil + galeria depois que o cadastro (Edge
  // Function) ja criou a linha -- nunca bloqueia o cadastro em si: se
  // uma foto falhar, a conta e a aprovacao continuam valendo, so fica
  // registrado no console para diagnostico (D045, item 1/6.3).
  function enviarFotosCadastro(tipo, id, arquivoFoto, arquivosGaleria) {
    var tarefas = [];
    if (arquivoFoto) {
      tarefas.push(ParceirosStoreSupabase.enviarFotoPerfil(tipo, id, arquivoFoto));
    }
    (arquivosGaleria || []).forEach(function (arquivo) {
      tarefas.push(ParceirosStoreSupabase.enviarFotoGaleria(tipo, id, arquivo));
    });
    if (tarefas.length === 0) {
      return Promise.resolve();
    }
    return Promise.all(tarefas).catch(function (erroFoto) {
      if (global.console && global.console.warn) {
        global.console.warn("Cadastro criado, mas pelo menos uma foto nao subiu:", erroFoto);
      }
    });
  }

  // D102 item 1 (auditoria 04/11/2026, achado A15) -- com "Confirm email" LIGADO
  // no Supabase o signUp nao devolve sessao e o cadastro de parceiro parava no
  // meio (a conta nascia em auth.users, mas nunca virava personal/academia).
  // Agora: guarda os dados do formulario NESTE navegador (nunca a senha e nunca
  // as fotos -- arquivo nao se serializa) e conclui o cadastro no primeiro login
  // depois da confirmacao, em entrarComEmailSenha. Expira em 7 dias.
  var CHAVE_CADASTRO_PENDENTE = "ferafit_cadastro_parceiro_pendente";
  var VALIDADE_CADASTRO_PENDENTE_MS = 7 * 24 * 60 * 60 * 1000;

  function limparCadastroPendente() {
    try { global.localStorage.removeItem(CHAVE_CADASTRO_PENDENTE); } catch (e) { /* sem storage: nada a limpar */ }
  }

  // Passou de 7 dias: apaga ao abrir a página, mesmo que a pessoa nunca mais entre.
  function apagarCadastroPendenteVencido() {
    try {
      var obj = JSON.parse(global.localStorage.getItem(CHAVE_CADASTRO_PENDENTE) || "null");
      if (obj && !(Date.now() - obj.criadoEm <= VALIDADE_CADASTRO_PENDENTE_MS)) { limparCadastroPendente(); }
    } catch (e) { /* sem storage ou texto corrompido: tratado na leitura */ }
  }
  apagarCadastroPendenteVencido();

  function semSenhaNemFotos(dados) {
    var copia = {};
    Object.keys(dados || {}).forEach(function (chave) {
      if (chave === "senha" || chave === "fotoPerfil" || chave === "galeria") { return; }
      copia[chave] = dados[chave];
    });
    return copia;
  }

  // A mesma cópia vai junto com a conta (user_metadata do Supabase Auth), para concluir o
  // cadastro em qualquer aparelho. É apagada da conta assim que o cadastro é concluído.
  function opcoesDaConta(tipo, dados) {
    return { data: { cadastro_parceiro: { tipo: tipo, dados: semSenhaNemFotos(dados) } } };
  }

  function cadastroGuardadoNaConta(sessao) {
    var meta = sessao && sessao.user && sessao.user.user_metadata;
    var obj = meta && meta.cadastro_parceiro;
    return obj && obj.dados && (obj.tipo === "academia" || obj.tipo === "personal") ? obj : null;
  }

  // Falhar aqui não atrapalha o login: no próximo, a Edge Function responde "já existia" e tenta limpar de novo.
  function limparCadastroNaConta(cliente, sessao) {
    if (!cadastroGuardadoNaConta(sessao)) { return Promise.resolve(); }
    return Promise.resolve(cliente.auth.updateUser({ data: { cadastro_parceiro: null } })).catch(function () {});
  }

  function guardarCadastroPendente(tipo, email, dados) {
    try {
      global.localStorage.setItem(CHAVE_CADASTRO_PENDENTE, JSON.stringify({
        tipo: tipo,
        email: (email || "").trim().toLowerCase(),
        dados: semSenhaNemFotos(dados),
        criadoEm: Date.now()
      }));
      return true;
    } catch (e) {
      return false;
    }
  }

  function lerCadastroPendente(email) {
    try {
      var bruto = global.localStorage.getItem(CHAVE_CADASTRO_PENDENTE);
      if (!bruto) { return null; }
      var obj = JSON.parse(bruto);
      if (!obj || !obj.dados || (obj.tipo !== "academia" && obj.tipo !== "personal")) { limparCadastroPendente(); return null; }
      if (!obj.criadoEm || Date.now() - obj.criadoEm > VALIDADE_CADASTRO_PENDENTE_MS) { limparCadastroPendente(); return null; }
      if (obj.email !== (email || "").trim().toLowerCase()) { return null; }
      return obj;
    } catch (e) {
      return null;
    }
  }

  function erroConfirmarEmail(tipo, email, dados) {
    guardarCadastroPendente(tipo, email, dados);
    var temFotos = !!(dados && (dados.fotoPerfil || (dados.galeria && dados.galeria.length)));
    var erro = new Error(
      "Confirme seu e-mail para continuar. Enviamos um link para " + (email || "o seu e-mail") +
      ". Depois de confirmar, entre aqui com o mesmo e-mail e senha para concluir o cadastro." +
      (temFotos ? " As fotos que você escolheu não ficam guardadas e precisarão ser enviadas de novo." : "")
    );
    erro.codigo = "confirmar_email";
    return erro;
  }

  function concluirCadastroAcademia(sessao, dados) {
      var cidadeUf = dividirCidadeUf(dados.cidade);
      // D071 (2026-10-10) -- migration 043 da Backend (D144 dela): a Edge
      // Function agora exige este campo (gatilho BEFORE INSERT em `academias`).
      // Só chega aqui preenchido depois que a pessoa marca a caixa de aceite
      // na tela (parceiro.html bloqueia o envio antes disso, D069 Parte 3) --
      // nunca inventar valor aqui, sempre vem de quem chamou.
      return chamarEdgeFunctionCadastro("signup-academia", sessao.access_token, {
        nome: (dados.nome || "").trim(),
        cidade: cidadeUf.cidade || undefined,
        uf: cidadeUf.uf || undefined,
        aceite_termo_parceiro_versao: (dados.aceiteTermoParceiroVersao || "").trim() || undefined
      }).then(function (corpoResposta) {
        var academiaId = corpoResposta.academia_id;
        // Campos novos da migration 024 (CNPJ, endereco, responsavel,
        // telefone, apresentacao) nao existem na Edge Function signup-academia
        // (escrita contra a 019, antes da 024) -- gravados a seguir por UPDATE
        // direto, permitido pela politica de RLS "academias: dono e admin"
        // (FOR ALL, migration 004, a 024 so acrescentou colunas e nao mudou
        // nenhuma politica -- conferido no arquivo real antes de escrever
        // esta funcao, nao presumido). Nunca bloqueia o cadastro em si.
        // Conta que já existia: não troca o perfil dela pelo formulário.
        if (corpoResposta.ja_existia) { return { id: academiaId, jaExistia: true, userId: sessao.user && sessao.user.id }; }
        return ParceirosStoreSupabase.atualizarMeuPerfil("academia", academiaId, {
          cnpj: dados.cnpj,
          endereco: dados.endereco,
          responsavel: dados.responsavel,
          telefone: dados.telefone,
          apresentacao: dados.apresentacao
        }).catch(function (erroPerfil) {
          if (global.console && global.console.warn) {
            global.console.warn("Cadastro de academia criado, mas o perfil completo (024) nao salvou:", erroPerfil);
          }
        }).then(function () {
          return enviarFotosCadastro("academia", academiaId, dados.fotoPerfil, dados.galeria);
        }).then(function () {
          return {
            id: academiaId,
            jaExistia: !!corpoResposta.ja_existia,
            userId: sessao.user && sessao.user.id
          };
        });
      });
  }

  function concluirCadastroPersonal(sessao, dados) {
      // D071 (2026-10-10) -- mesma exigencia nova da migration 043, ver o
      // comentario equivalente em cadastrarAcademia acima.
      return chamarEdgeFunctionCadastro("signup-personal", sessao.access_token, {
        nome_exibicao: (dados.nome || "").trim(),
        cref: (dados.cref || "").trim() || undefined,
        aceite_termo_parceiro_versao: (dados.aceiteTermoParceiroVersao || "").trim() || undefined
      }).then(function (corpoResposta) {
        var personalId = corpoResposta.personal_id;
        // Campos novos da migration 024 (formacao, especializacao, cidade,
        // bairro, experiencias, telefone, apresentacao) nao existem na Edge
        // Function signup-personal (019) -- gravados a seguir por UPDATE
        // direto, mesma logica e mesmo motivo do cadastro de academia acima.
        // Conta que já existia: não troca o perfil dela pelo formulário.
        if (corpoResposta.ja_existia) { return { id: personalId, jaExistia: true, userId: sessao.user && sessao.user.id }; }
        return ParceirosStoreSupabase.atualizarMeuPerfil("personal", personalId, {
          formacao: dados.formacao,
          especializacao: dados.especializacao,
          cidade: dados.cidade,
          bairro: dados.bairro,
          experiencias: dados.experiencias,
          telefone: dados.telefone,
          apresentacao: dados.apresentacao
        }).catch(function (erroPerfil) {
          if (global.console && global.console.warn) {
            global.console.warn("Cadastro de personal criado, mas o perfil completo (024) nao salvou:", erroPerfil);
          }
        }).then(function () {
          return enviarFotosCadastro("personal", personalId, dados.fotoPerfil, dados.galeria);
        }).then(function () {
          return {
            id: personalId,
            jaExistia: !!corpoResposta.ja_existia,
            userId: sessao.user && sessao.user.id
          };
        });
      });
  }

  ParceirosStoreSupabase.cadastrarAcademia = function (dados) {
    dados = dados || {};
    var cliente = clienteSupabase();
    var email = (dados.email || "").trim();
    var senha = dados.senha || "";
    if (!email || !senha) {
      return Promise.reject(new Error("E-mail e senha são obrigatórios para o cadastro."));
    }
    return cliente.auth.signUp({ email: email, password: senha, options: opcoesDaConta("academia", dados) }).then(function (resultado) {
      if (resultado.error) {
        throw new Error(resultado.error.message || "Não deu para criar a conta agora.");
      }
      var sessao = resultado.data && resultado.data.session;
      if (!sessao || !sessao.access_token) {
        // Projeto configurado para exigir confirmação de e-mail antes de
        // liberar sessão — a Edge Function só pode ser chamada com um
        // access_token válido, então paramos aqui com uma mensagem clara
        // em vez de estourar um erro genérico de "token indefinido".
        throw erroConfirmarEmail("academia", email, dados);
      }
      return concluirCadastroAcademia(sessao, dados).then(function (r) {
        return limparCadastroNaConta(cliente, sessao).then(function () { return r; });
      });
    });
  };

  ParceirosStoreSupabase.cadastrarPersonal = function (dados) {
    dados = dados || {};
    var cliente = clienteSupabase();
    var email = (dados.email || "").trim();
    var senha = dados.senha || "";
    if (!email || !senha) {
      return Promise.reject(new Error("E-mail e senha são obrigatórios para o cadastro."));
    }
    return cliente.auth.signUp({ email: email, password: senha, options: opcoesDaConta("personal", dados) }).then(function (resultado) {
      if (resultado.error) {
        throw new Error(resultado.error.message || "Não deu para criar a conta agora.");
      }
      var sessao = resultado.data && resultado.data.session;
      if (!sessao || !sessao.access_token) {
        throw erroConfirmarEmail("personal", email, dados);
      }
      return concluirCadastroPersonal(sessao, dados).then(function (r) {
        return limparCadastroNaConta(cliente, sessao).then(function () { return r; });
      });
    });
  };

  // --- "Minha conta" (D045, item 1/6.3): visao e edicao do proprio
  //     parceiro logado -- diferente de `perfilParceiro` acima, que usa a
  //     RPC admin_perfil_parceiro (so admin, nunca expoe CNPJ/endereco). Aqui
  //     o dono le e edita a propria linha inteira, permitido pela politica de
  //     RLS "academias/personais: dono e admin" (FOR ALL, migration 004 --
  //     conferido no arquivo real da 024 antes de escrever: ela so acrescenta
  //     colunas, nao mexe em nenhuma politica existente). ---

  function linhaAcademiaParaMinhaConta(linha) {
    return {
      id: linha.id,
      tipo: "academia",
      nome: linha.nome,
      cidade: linha.cidade,
      uf: linha.uf,
      ativa: linha.ativa,
      cnpj: linha.cnpj,
      endereco: linha.endereco,
      responsavel: linha.responsavel_nome,
      crefResponsavel: linha.responsavel_cref,
      telefone: linha.telefone,
      apresentacao: linha.apresentacao,
      faixaId: linha.faixa_comercial_id,
      criadoEm: linha.criada_em,
      // D071 (2026-10-10) -- migration 043: NULL para quem se cadastrou antes
      // dela. parceiro.html usa isto pra decidir se mostra o aceite retroativo.
      aceiteTermoParceiroVersao: linha.aceite_termo_parceiro_versao
    };
  }

  function linhaPersonalParaMinhaConta(linha) {
    return {
      id: linha.id,
      tipo: "personal",
      nome: linha.nome_exibicao,
      cref: linha.cref,
      ativo: linha.ativo,
      formacao: linha.formacao,
      especializacao: linha.especializacao,
      cidade: linha.cidade,
      bairro: linha.bairro,
      experiencias: linha.experiencias,
      telefone: linha.telefone,
      apresentacao: linha.apresentacao,
      faixaId: linha.faixa_comercial_id,
      criadoEm: linha.criado_em,
      // D071 (2026-10-10) -- ver o comentario equivalente em
      // linhaAcademiaParaMinhaConta, acima.
      aceiteTermoParceiroVersao: linha.aceite_termo_parceiro_versao
    };
  }

  // Descobre se a conta logada e academia ou personal, e devolve o
  // perfil completo (nunca precisa saber o id de antemao -- le pelo
  // user_id/dono_id da sessao). Devolve null se a conta estiver logada
  // mas nao for parceiro nenhum (ex.: uma conta so-admin).
  ParceirosStoreSupabase.minhaConta = function () {
    var cliente = clienteSupabase();
    return cliente.auth.getUser().then(function (resultadoUser) {
      if (resultadoUser.error || !resultadoUser.data || !resultadoUser.data.user) {
        throw new Error("Sessao invalida -- faca login de novo.");
      }
      var uid = resultadoUser.data.user.id;
      return Promise.all([
        cliente.from("personais").select("*").eq("user_id", uid).maybeSingle(),
        cliente.from("academias").select("*").eq("dono_id", uid).maybeSingle()
      ]).then(function (resultados) {
        if (resultados[0].error) {
          throw new Error("Nao deu para ler sua conta de personal agora.");
        }
        if (resultados[1].error) {
          throw new Error("Nao deu para ler sua conta de academia agora.");
        }
        if (resultados[0].data) {
          return linhaPersonalParaMinhaConta(resultados[0].data);
        }
        if (resultados[1].data) {
          return linhaAcademiaParaMinhaConta(resultados[1].data);
        }
        return null;
      });
    });
  };

  // D071 (2026-10-10) -- aceite retroativo do Termo do Parceiro (migration
  // 043 da Backend, D144 dela, item 2). Chamada pelo site no proximo login
  // de quem se cadastrou antes da 043 (aceiteTermoParceiroVersao NULL em
  // minhaConta()). A funcao RPC resolve o(s) proprio(s) registro(s) do
  // chamador por auth.uid() -- nunca aceita id de personal/academia vindo do
  // cliente, e e idempotente (nao sobrescreve um aceite real ja gravado). Se
  // a 043 ainda nao estiver em producao, o PostgREST devolve PGRST202 --
  // detectado aqui e trocado por mensagem amigavel, mesmo padrao ja usado em
  // vinculo-convite-store.js (D070).
  function mensagemFuncaoAindaNaoExisteAceite(erro) {
    var codigo = erro && erro.code;
    var texto = ((erro && erro.message) || "").toLowerCase();
    return codigo === "PGRST202" || texto.indexOf("could not find the function") !== -1;
  }

  ParceirosStoreSupabase.registrarAceiteTermoParceiro = function (versao) {
    var cliente;
    try {
      cliente = clienteSupabase();
    } catch (erroSincrono) {
      return Promise.reject(erroSincrono);
    }
    return cliente.rpc("registrar_aceite_termo_parceiro", { p_versao: versao })
      .then(function (resultado) {
        if (resultado.error) {
          if (mensagemFuncaoAindaNaoExisteAceite(resultado.error)) {
            throw new Error("Essa função ainda não está em produção -- assim que a Backend publicar a migration 043, o aceite passa a ser gravado aqui.");
          }
          throw new Error((resultado.error && resultado.error.message) || "Não deu para registrar o aceite agora.");
        }
        return resultado.data;
      });
  };

  // Atualiza so os campos de perfil publico/privado da 024 -- nunca
  // mexe em faixa comercial, aprovacao ou cobranca (isso e escopo so
  // do admin, nas funcoes abaixo). Campos ausentes em `campos` nao sao
  // tocados (permite atualizacao parcial).
  ParceirosStoreSupabase.atualizarMeuPerfil = function (tipo, id, campos) {
    var cliente = clienteSupabase();
    campos = campos || {};
    var tabela, corpo = {};
    if (tipo === "academia") {
      tabela = "academias";
      if (campos.cnpj !== undefined) corpo.cnpj = (campos.cnpj || "").trim();
      if (campos.endereco !== undefined) corpo.endereco = (campos.endereco || "").trim();
      if (campos.cidade !== undefined) corpo.cidade = (campos.cidade || "").trim();
      if (campos.uf !== undefined) corpo.uf = (campos.uf || "").trim();
      if (campos.responsavel !== undefined) corpo.responsavel_nome = (campos.responsavel || "").trim();
      if (campos.telefone !== undefined) corpo.telefone = (campos.telefone || "").trim();
      if (campos.apresentacao !== undefined) corpo.apresentacao = (campos.apresentacao || "").trim().slice(0, 500);
    } else if (tipo === "personal") {
      tabela = "personais";
      if (campos.formacao !== undefined) corpo.formacao = (campos.formacao || "").trim();
      if (campos.especializacao !== undefined) corpo.especializacao = (campos.especializacao || "").trim();
      if (campos.cidade !== undefined) corpo.cidade = (campos.cidade || "").trim();
      if (campos.bairro !== undefined) corpo.bairro = (campos.bairro || "").trim();
      if (campos.experiencias !== undefined) corpo.experiencias = (campos.experiencias || "").trim();
      if (campos.telefone !== undefined) corpo.telefone = (campos.telefone || "").trim();
      if (campos.apresentacao !== undefined) corpo.apresentacao = (campos.apresentacao || "").trim().slice(0, 500);
    } else {
      return Promise.reject(new Error("Tipo de parceiro invalido: " + tipo));
    }
    if (Object.keys(corpo).length === 0) {
      return Promise.resolve({ id: id, tipo: tipo });
    }
    return cliente.from(tabela).update(corpo).eq("id", id).select("id").then(function (resultado) {
      if (resultado.error) {
        throw new Error("Nao deu para salvar os dados do perfil agora.");
      }
      return { id: id, tipo: tipo };
    });
  };

  // --- Fotos (buckets privados da 019 — leitura só depois de
  //     aprovado; dono sempre escreve, mesmo antes da aprovação) ---

  // Foto de perfil: path SEM subpasta, um arquivo só por id (upsert
  // substitui a anterior).
  ParceirosStoreSupabase.enviarFotoPerfil = function (tipo, id, arquivo) {
    var bucket = BUCKETS[tipo] && BUCKETS[tipo].perfil;
    if (!bucket) {
      return Promise.reject(new Error("Tipo de parceiro inválido: " + tipo));
    }
    var cliente = clienteSupabase();
    var caminho = id + "." + extensaoArquivo(arquivo);
    return cliente.storage.from(bucket).upload(caminho, arquivo, { upsert: true }).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para enviar a foto de perfil agora.");
      }
      return { caminho: caminho, bucket: bucket };
    });
  };

  // Galeria: path COM subpasta por id, nome de arquivo aleatório —
  // cada envio soma uma foto nova, nunca substitui.
  ParceirosStoreSupabase.enviarFotoGaleria = function (tipo, id, arquivo) {
    var bucket = BUCKETS[tipo] && BUCKETS[tipo].galeria;
    if (!bucket) {
      return Promise.reject(new Error("Tipo de parceiro inválido: " + tipo));
    }
    var cliente = clienteSupabase();
    var caminho = id + "/" + uuidSimples() + "." + extensaoArquivo(arquivo);
    return cliente.storage.from(bucket).upload(caminho, arquivo, { upsert: false }).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para enviar essa foto da galeria agora.");
      }
      return { caminho: caminho, bucket: bucket };
    });
  };

  ParceirosStoreSupabase.listarFotosGaleria = function (tipo, id) {
    var bucket = BUCKETS[tipo] && BUCKETS[tipo].galeria;
    if (!bucket) {
      return Promise.reject(new Error("Tipo de parceiro inválido: " + tipo));
    }
    var cliente = clienteSupabase();
    return cliente.storage.from(bucket).list(id).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para listar a galeria agora.");
      }
      return (resultado.data || []).map(function (item) {
        return { nome: item.name, caminho: id + "/" + item.name };
      });
    });
  };

  ParceirosStoreSupabase.removerFotoGaleria = function (tipo, id, caminho) {
    var bucket = BUCKETS[tipo] && BUCKETS[tipo].galeria;
    if (!bucket) {
      return Promise.reject(new Error("Tipo de parceiro inválido: " + tipo));
    }
    if (!caminho || caminho.indexOf(id + "/") !== 0) {
      return Promise.reject(new Error("Caminho de foto inválido para remoção."));
    }
    var cliente = clienteSupabase();
    return cliente.storage.from(bucket).remove([caminho]).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para apagar essa foto agora.");
      }
      return true;
    });
  };

  // URL assinada e temporária (buckets são privados — nunca há URL
  // pública fixa). A RLS da 019 decide, na hora de gerar a URL, se
  // quem está pedindo pode ler aquele arquivo (dono, admin, ou
  // qualquer autenticado só depois da aprovação).
  ParceirosStoreSupabase.urlFotoAssinada = function (tipoBucket, tipo, id, caminho, expiraEmSegundos) {
    var buckets = BUCKETS[tipo];
    var bucket = buckets && buckets[tipoBucket];
    if (!bucket) {
      return Promise.reject(new Error("Tipo de parceiro ou de foto inválido."));
    }
    var cliente = clienteSupabase();
    return cliente.storage.from(bucket).createSignedUrl(caminho, expiraEmSegundos || 3600).then(function (resultado) {
      if (resultado.error) {
        // Esperado quando o parceiro ainda não foi aprovado, ou quem
        // pede não é dono/admin — a RLS barra antes de gerar a URL.
        return null;
      }
      return resultado.data && resultado.data.signedUrl;
    });
  };

  // --- Funções de gestão do admin (D043, 2026-09-30) ---
  // A migration 020 da Backend está em produção (confirmado pela D043 do
  // Orquestrador) -- implementação real, abaixo, lida linha a linha do
  // arquivo `fase2/sql/020_painel_admin_parceiros.sql` (Backend, só
  // leitura) e de `SPEC_admin_parceiros_001.md`. Até aqui (D037/D042)
  // estas 16 funções eram só stub -- ver STATUS.md, P32, para o registro
  // completo dessa correção de premissa antes de implementar.
  //
  // `parceiro_faixas_comerciais` tem GRANT direto de SELECT/INSERT/
  // UPDATE/DELETE para `authenticated`, com RLS por `sou_admin()` (seção
  // 12 da migration) -- listarFaixas/definirPrecoFaixa leem/escrevem essa
  // tabela direto, sem RPC, mesmo padrão já usado em
  // `FeedbackStoreSupabase.listarFeedback` (feedback-store.js).
  //
  // `personais`/`academias` ainda NÃO têm `cnpj`, `email`, `telefone`,
  // `cidade` (personal) nem `apresentacao` -- só chegam na migration 024,
  // ainda não aplicada (D043, item 2). Os campos que `admin.html` já
  // checa com `if (p.cnpj)`/`if (p.email)` simplesmente vêm `undefined`
  // aqui -- não quebra a tela, só mostra menos do que a versão de
  // demonstração até a 024 entrar.
  //
  // `registrarAjuste` continua como stub: não existe função RPC para
  // "ajuste" na migration 020 (só `admin_registrar_cobranca` e
  // `admin_registrar_pagamento`), e nenhum botão de `admin.html` chama
  // essa função hoje -- fora do escopo literal da D043.
  // `admin_listar_sugestoes_exercicio`/`admin_responder_sugestao_exercicio`:
  // chamadas direto por admin.html (pedidos de exercício das academias).

  function parametrosPorTipo(tipo, id) {
    if (tipo !== "academia" && tipo !== "personal") {
      throw new Error("Tipo de parceiro inválido: " + tipo + " (use 'academia' ou 'personal').");
    }
    return tipo === "academia" ? { p_personal_id: null, p_academia_id: id } : { p_personal_id: id, p_academia_id: null };
  }

  function linhaAcademiaParaParceiro(linha) {
    return {
      id: linha.id,
      tipo: "academia",
      nome: linha.nome,
      cidade: linha.cidade,
      ativa: linha.ativa,
      ativo: linha.ativa,
      faixaId: linha.faixa_comercial_id,
      criadoEm: linha.criada_em,
      // Sem leitura de galeria/foto de perfil nesta listagem (evita N
      // chamadas extras de Storage por linha) -- ver urlFotoAssinada se
      // precisar mostrar foto de um parceiro específico.
      fotoPerfil: null,
      galeria: []
    };
  }

  function linhaPersonalParaParceiro(linha) {
    return {
      id: linha.id,
      tipo: "personal",
      nome: linha.nome_exibicao,
      cref: linha.cref,
      ativo: linha.ativo,
      faixaId: linha.faixa_comercial_id,
      criadoEm: linha.criado_em,
      fotoPerfil: null,
      galeria: []
    };
  }

  function linhaCobrancaParaItem(linha, tipo, id) {
    return {
      id: linha.id,
      tipo: tipo,
      parceiroId: id,
      tipoEvento: linha.tipo_evento,
      valor: linha.valor,
      vencimento: linha.vencimento,
      formaPagamento: linha.forma_pagamento,
      observacao: linha.observacao,
      criadoEm: linha.criado_em
    };
  }

  function linhaAcaoParaItem(linha, tipo, id) {
    return {
      id: linha.id,
      tipo: tipo,
      parceiroId: id,
      acao: linha.acao,
      motivo: linha.motivo,
      criadoEm: linha.criado_em
    };
  }

  ParceirosStoreSupabase.listarFaixas = function () {
    var cliente = clienteSupabase();
    return cliente.from("parceiro_faixas_comerciais")
      .select("*") // publico e preco_anual só existem depois da 113
      .order("ordem", { ascending: true })
      .then(function (resultado) {
        if (resultado.error) {
          throw new Error("Não deu para ler as faixas comerciais agora — confira se o login de admin está ativo.");
        }
        return (resultado.data || []).filter(function (linha) { return linha.ativa !== false; }).map(function (linha) {
          return {
            id: linha.id,
            rotulo: linha.nome_comercial,
            publico: linha.publico || null,
            limiteAlunos: linha.limite_alunos,
            precoMensal: linha.preco_mensal,
            precoAnual: linha.preco_anual,
            precoExcedentePorAluno: linha.preco_excedente_por_aluno
          };
        });
      });
  };

  ParceirosStoreSupabase.definirPrecoFaixa = function (faixaId, precoMensal, precoExcedentePorAluno) {
    var cliente = clienteSupabase();
    var valores = {
      preco_mensal: (precoMensal === null || precoMensal === "" || precoMensal === undefined) ? null : Number(precoMensal),
      preco_excedente_por_aluno: (precoExcedentePorAluno === null || precoExcedentePorAluno === "" || precoExcedentePorAluno === undefined) ? null : Number(precoExcedentePorAluno)
    };
    return cliente.from("parceiro_faixas_comerciais").update(valores).eq("id", faixaId).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para salvar o preço dessa faixa agora.");
      }
      return true;
    });
  };

  ParceirosStoreSupabase.listarPendentes = function () {
    var cliente = clienteSupabase();
    return Promise.all([
      cliente.from("academias").select("id, nome, cidade, ativa, faixa_comercial_id, criada_em").eq("ativa", false),
      cliente.from("personais").select("id, nome_exibicao, cref, ativo, faixa_comercial_id, criado_em").eq("ativo", false)
    ]).then(function (resultados) {
      var resAcademias = resultados[0], resPersonais = resultados[1];
      if (resAcademias.error || resPersonais.error) {
        throw new Error("Não deu para listar os parceiros pendentes agora — confira se o login de admin está ativo.");
      }
      var lista = (resAcademias.data || []).map(linhaAcademiaParaParceiro)
        .concat((resPersonais.data || []).map(linhaPersonalParaParceiro));
      lista.sort(function (a, b) { return new Date(a.criadoEm) - new Date(b.criadoEm); });
      return lista;
    });
  };

  ParceirosStoreSupabase.listarAtivos = function () {
    var cliente = clienteSupabase();
    return Promise.all([
      cliente.from("academias").select("id, nome, cidade, ativa, faixa_comercial_id, criada_em").eq("ativa", true),
      cliente.from("personais").select("id, nome_exibicao, cref, ativo, faixa_comercial_id, criado_em").eq("ativo", true)
    ]).then(function (resultados) {
      var resAcademias = resultados[0], resPersonais = resultados[1];
      if (resAcademias.error || resPersonais.error) {
        throw new Error("Não deu para listar os parceiros ativos agora — confira se o login de admin está ativo.");
      }
      var lista = (resAcademias.data || []).map(linhaAcademiaParaParceiro)
        .concat((resPersonais.data || []).map(linhaPersonalParaParceiro));
      lista.sort(function (a, b) { return new Date(a.criadoEm) - new Date(b.criadoEm); });
      return lista;
    });
  };

  ParceirosStoreSupabase.listarTodos = function () {
    var cliente = clienteSupabase();
    return Promise.all([
      cliente.from("academias").select("id, nome, cidade, ativa, faixa_comercial_id, criada_em"),
      cliente.from("personais").select("id, nome_exibicao, cref, ativo, faixa_comercial_id, criado_em")
    ]).then(function (resultados) {
      var resAcademias = resultados[0], resPersonais = resultados[1];
      if (resAcademias.error || resPersonais.error) {
        throw new Error("Não deu para listar os parceiros agora — confira se o login de admin está ativo.");
      }
      var lista = (resAcademias.data || []).map(linhaAcademiaParaParceiro)
        .concat((resPersonais.data || []).map(linhaPersonalParaParceiro));
      lista.sort(function (a, b) { return new Date(b.criadoEm) - new Date(a.criadoEm); });
      return lista;
    });
  };

  ParceirosStoreSupabase.perfilParceiro = function (tipo, id) {
    var cliente = clienteSupabase();
    var params;
    try {
      params = parametrosPorTipo(tipo, id);
    } catch (e) {
      return Promise.reject(e);
    }
    return cliente.rpc("admin_perfil_parceiro", params).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para ver o perfil desse parceiro agora.");
      }
      var linha = (resultado.data || [])[0];
      if (!linha) {
        throw new Error("Parceiro não encontrado.");
      }
      return {
        id: id,
        tipo: tipo,
        nome: linha.nome,
        ativo: linha.ativo,
        faixaId: linha.faixa_comercial_id,
        faixaNome: linha.faixa_comercial_nome,
        precoMensal: linha.preco_mensal,
        precoExcedentePorAluno: linha.preco_excedente_por_aluno,
        limiteAlunos: linha.limite_alunos,
        alunosAtivos: linha.alunos_ativos,
        criadoEm: linha.criado_em
      };
    });
  };

  ParceirosStoreSupabase.aprovarParceiro = function (tipo, id) {
    var cliente = clienteSupabase();
    var params;
    try {
      params = parametrosPorTipo(tipo, id);
    } catch (e) {
      return Promise.reject(e);
    }
    return cliente.rpc("admin_aprovar_parceiro", params).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para aprovar esse parceiro agora.");
      }
      return true;
    });
  };

  ParceirosStoreSupabase.recusarParceiro = function (tipo, id, motivo) {
    var cliente = clienteSupabase();
    var params;
    try {
      params = parametrosPorTipo(tipo, id);
    } catch (e) {
      return Promise.reject(e);
    }
    params.p_motivo = (motivo || "").trim() || null;
    return cliente.rpc("admin_recusar_parceiro", params).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para recusar esse parceiro agora.");
      }
      return true;
    });
  };

  ParceirosStoreSupabase.suspenderParceiro = function (tipo, id, motivo) {
    var cliente = clienteSupabase();
    var params;
    try {
      params = parametrosPorTipo(tipo, id);
    } catch (e) {
      return Promise.reject(e);
    }
    params.p_motivo = (motivo || "").trim() || null;
    return cliente.rpc("admin_suspender_parceiro", params).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para suspender esse parceiro agora.");
      }
      return true;
    });
  };

  ParceirosStoreSupabase.reativarParceiro = function (tipo, id) {
    var cliente = clienteSupabase();
    var params;
    try {
      params = parametrosPorTipo(tipo, id);
    } catch (e) {
      return Promise.reject(e);
    }
    return cliente.rpc("admin_reativar_parceiro", params).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para reativar esse parceiro agora.");
      }
      return true;
    });
  };

  ParceirosStoreSupabase.definirFaixaParceiro = function (tipo, id, faixaId) {
    var cliente = clienteSupabase();
    var params;
    try {
      params = parametrosPorTipo(tipo, id);
    } catch (e) {
      return Promise.reject(e);
    }
    params.p_faixa_id = faixaId;
    return cliente.rpc("admin_definir_faixa_comercial", params).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para definir a faixa comercial agora.");
      }
      return true;
    });
  };

  ParceirosStoreSupabase.registrarCobranca = function (tipo, id, valor, vencimento, observacao) {
    if (!(valor >= 0)) {
      return Promise.reject(new Error("Valor da cobrança precisa ser um número >= 0."));
    }
    var cliente = clienteSupabase();
    var params;
    try {
      params = parametrosPorTipo(tipo, id);
    } catch (e) {
      return Promise.reject(e);
    }
    params.p_valor = valor;
    params.p_vencimento = vencimento || null;
    params.p_observacao = (observacao || "").trim() || null;
    return cliente.rpc("admin_registrar_cobranca", params).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para registrar essa cobrança agora.");
      }
      return resultado.data;
    });
  };

  ParceirosStoreSupabase.registrarPagamento = function (tipo, id, valor, formaPagamento, observacao) {
    if (!(valor >= 0)) {
      return Promise.reject(new Error("Valor do pagamento precisa ser um número >= 0."));
    }
    if (["pix", "transferencia", "outro"].indexOf(formaPagamento) === -1) {
      return Promise.reject(new Error("Forma de pagamento precisa ser 'pix', 'transferencia' ou 'outro'."));
    }
    var cliente = clienteSupabase();
    var params;
    try {
      params = parametrosPorTipo(tipo, id);
    } catch (e) {
      return Promise.reject(e);
    }
    params.p_valor = valor;
    params.p_forma_pagamento = formaPagamento;
    params.p_observacao = (observacao || "").trim() || null;
    return cliente.rpc("admin_registrar_pagamento", params).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para registrar esse pagamento agora.");
      }
      return resultado.data;
    });
  };

  ParceirosStoreSupabase.historicoCobranca = function (tipo, id) {
    var cliente = clienteSupabase();
    var coluna = tipo === "academia" ? "academia_id" : "personal_id";
    return cliente.from("parceiro_cobrancas")
      .select("id, tipo_evento, valor, vencimento, forma_pagamento, observacao, criado_em")
      .eq(coluna, id)
      .order("criado_em", { ascending: false })
      .then(function (resultado) {
        if (resultado.error) {
          throw new Error("Não deu para ler o histórico de cobrança agora.");
        }
        return (resultado.data || []).map(function (linha) { return linhaCobrancaParaItem(linha, tipo, id); });
      });
  };

  ParceirosStoreSupabase.historicoAcoesAdmin = function (tipo, id) {
    var cliente = clienteSupabase();
    var coluna = tipo === "academia" ? "academia_id" : "personal_id";
    return cliente.from("parceiro_acoes_admin")
      .select("id, acao, motivo, criado_em")
      .eq(coluna, id)
      .order("criado_em", { ascending: false })
      .then(function (resultado) {
        if (resultado.error) {
          throw new Error("Não deu para ler o histórico de ações agora.");
        }
        return (resultado.data || []).map(function (linha) { return linhaAcaoParaItem(linha, tipo, id); });
      });
  };

  ParceirosStoreSupabase.statusCobranca = function (tipo, id) {
    var cliente = clienteSupabase();
    var params;
    try {
      params = parametrosPorTipo(tipo, id);
    } catch (e) {
      return Promise.reject(e);
    }
    return cliente.rpc("parceiro_status_cobranca", params).then(function (resultado) {
      if (resultado.error) {
        throw new Error("Não deu para ver o status de cobrança agora.");
      }
      var linha = (resultado.data || [])[0] || {};
      var dias = linha.dias_em_atraso;
      var rotulo;
      if (dias === null || dias === undefined) {
        rotulo = linha.ultimo_vencimento ? "em dia" : "sem cobrança registrada";
      } else if (dias > 0) {
        rotulo = "vencido há " + dias + " dia" + (dias === 1 ? "" : "s");
      } else {
        rotulo = "em dia";
      }
      return {
        ultimoVencimento: linha.ultimo_vencimento || null,
        ultimoPagamentoEm: linha.ultimo_pagamento_em || null,
        diasEmAtraso: (dias === null || dias === undefined) ? 0 : Math.max(0, dias),
        rotulo: rotulo
      };
    });
  };

  // Sem função RPC correspondente na migration 020 e sem nenhuma tela
  // chamando isso hoje -- ver nota no topo deste bloco. Continua stub,
  // de propósito, fora do escopo literal da D043.
  ParceirosStoreSupabase.registrarAjuste = function () {
    throw new Error("ParceirosStore (Supabase): 'registrarAjuste' ainda não implementada — não existe função admin_registrar_ajuste na migration 020, e nenhuma tela chama isso hoje (D043).");
  };

  // ⚠️ NÃO TROCAR — o site publicado continua em demonstração até a
  // Backend confirmar (D089 dela) que a migration 019 foi aplicada em
  // produção. Ver aviso completo no cabeçalho da seção Supabase acima
  // e no STATUS.md (P26/D037).
  global.ParceirosStore = ParceirosStoreSupabase; // D045 (2026-10-01): switch ligado -- ver STATUS.md P34
  global.ParceirosStoreDemo = ParceirosStoreDemo;
  global.ParceirosStoreSupabase = ParceirosStoreSupabase;
})(window);
