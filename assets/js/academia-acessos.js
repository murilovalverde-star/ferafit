// Fera Fit — telas dos três acessos da academia (Master, Educador Físico, Auxiliar).
// Usado por /equipe/ (Educador e Auxiliar) e por parceiro.html (Master).
// Quem decide o que cada um vê é o banco (script 104): aqui só se mostra o que ele devolve.
(function (global) {
  "use strict";
  var A = {}, cliente = null, catalogo = null;
  var URL_BANCO = "https://jgzbxouzqtwfjapnfooj.supabase.co";
  var CHAVE_PUBLICA = "sb_publishable_vKEyW3okSfWu_RtxR-vbuw_Vl711Dy_";
  var CAPAS = URL_BANCO + "/storage/v1/object/public/capas-43/";
  A.NOMES = { master: "Master", educador: "Educador Físico", auxiliar: "Auxiliar" };

  // soNestaAba: em /equipe/ a sessão acaba ao fechar a aba (computador da academia é de todos).
  A.iniciar = function (soNestaAba) {
    if (!cliente) {
      var auth = { persistSession: true, autoRefreshToken: true, detectSessionInUrl: !!soNestaAba };
      if (soNestaAba) { auth.flowType = "implicit"; auth.storage = global.sessionStorage; }
      cliente = global.supabase.createClient(URL_BANCO, CHAVE_PUBLICA, { auth: auth });
    }
    return cliente;
  };

  var FRASES = {
    nao_encontrado: "Não encontrado, ou você não tem mais acesso a este aluno.",
    sem_permissao: "O seu acesso não permite fazer isso.", so_master: "Só o Master pode fazer isso.",
    aluno_com_personal: "Este aluno tem personal próprio. A academia vê só presença, pagamento e plano.",
    saude_nao_autorizada: "O aluno ainda não autorizou a academia a guardar dados de saúde.",
    saude_so_com_autorizacao_do_aluno: "Dados de saúde só entram pela parte Saúde da ficha, com autorização do aluno.",
    treino_precisa_de_educador: "Sem CREF, o treino precisa ser salvo pelo botão Salvar treino, para um Educador aprovar.",
    treino_mudou_ou_ja_decidido: "Este treino mudou ou já foi decidido. Abra o aluno de novo.",
    exercicio_desconhecido: "Um dos exercícios não está no catálogo do Fera Fit.",
    menor_de_18: "Aluno menor de 18 anos: a academia não guarda dados de saúde dele no Fera Fit.",
    falta_data_de_nascimento: "Falta a data de nascimento do aluno. O Master preenche no cadastro.",
    data_da_assinatura_invalida: "Confira a data em que o aluno assinou.",
    aluno_autoriza_no_app: "Este aluno usa o app: quem autoriza é ele, no próprio app.",
    academia_sem_cnpj_ou_contato: "Falta o CNPJ ou o telefone da academia. O Master precisa completar o cadastro.",
    email_invalido: "Confira o e-mail digitado.", email_do_proprio_master: "Este é o seu próprio e-mail.",
    ja_esta_na_equipe: "Esta pessoa já está na equipe ou esperando a sua confirmação.",
    espere_um_minuto: "Um convite acabou de sair para este e-mail. Espere um minuto para enviar outro.",
    limite_de_convites_do_dia: "Limite de 20 convites por dia. Tente amanhã.", limite_deste_email: "Já saíram 3 convites hoje para este e-mail. Peça para a pessoa olhar o spam, ou tente amanhã.",
    ligar_so_o_master: "Só o nome é igual. Peça ao Master da academia para conferir e juntar.",
    ficha_do_app_em_uso: "A ficha do app deste aluno já tem dados. Passe para ela o que falta, inclusive a cobrança, e só depois desvincule esta.",
    ligar_precisa_de_educador: "Esta ficha tem treino. Sem CREF, peça para um Educador Físico juntar as fichas.",
    limite_de_equipe: "A equipe chegou ao limite de 300 pessoas.",
    email_nao_enviado: "O convite ficou guardado, mas o e-mail não saiu. Tente de novo em um minuto.",
    convite_invalido: "Este convite venceu ou não é para este e-mail. Peça outro ao Master da academia.",
    nome_invalido: "Digite o seu nome.", whatsapp_invalido: "Digite o WhatsApp com DDD.",
    cref_invalido: "Digite o CREF neste formato: 123456-G/SP.", medidas_invalidas: "Confira as medidas: só números, de 0 a 500.",
    sugestao_incompleta: "Escreva o nome do exercício e o aparelho.", sugestao_sem_foto: "Escolha uma imagem do aparelho ou do exercício.",
    sugestao_limite: "A academia já tem 20 pedidos em análise. Espere a resposta para enviar outro.",
    numero_invalido: "Confira o número: de 1 a 9999. Pode ter uma letra no fim, como 24A.", numero_repetido: "Este número já está em outro aparelho desta unidade.",
    aparelho_sem_nome: "Escreva o nome do aparelho.", aparelho_sem_exercicio: "Marque de 1 a 60 exercícios feitos neste aparelho.", limite_de_aparelhos: "Esta unidade chegou ao limite de 500 aparelhos."
  };
  function erroDe(e) {
    var m = (e && e.message) || "";
    if (FRASES[m]) { var x = new Error(FRASES[m]); x.codigo = m; return x; }
    if (e && e.code === "PGRST202") { return new Error("Esta parte ainda não está ligada no Fera Fit."); }
    return new Error("Não deu certo agora. Confira a internet e tente de novo.");
  }
  function rpc(nome, dados) {
    return cliente.rpc(nome, dados || {}).then(function (r) { if (r.error) { throw erroDe(r.error); } return r.data; });
  }
  A.rpc = rpc;

  // ---- montagem de tela: todo texto entra como texto, nunca como HTML
  function el(tag, props, filhos) {
    var e = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === "onclick") { e.addEventListener("click", props[k]); }
      else if (k === "texto") { e.textContent = props[k]; }
      else if (k === "classe") { e.className = props[k]; }
      else if (props[k] !== null && props[k] !== undefined && props[k] !== false) { e.setAttribute(k, props[k] === true ? "" : props[k]); }
    });
    [].concat(filhos || []).forEach(function (f) { if (f) { e.appendChild(typeof f === "string" ? document.createTextNode(f) : f); } });
    return e;
  }
  A.el = el;
  function botao(texto, aoClicar, classe) { return el("button", { type: "button", classe: "aa-btn " + (classe || ""), texto: texto, onclick: aoClicar }); }
  function limpar(r) { r.innerHTML = ""; r.classList.add("aa-tela"); return r; }
  var serie = 0;
  function campo(rotulo, props, nota) {
    var id = "aa-c" + (++serie), tag = props.tag || "input", ops = props.opcoes, v = props.valor; delete props.tag; delete props.opcoes; delete props.valor;
    props.id = id; if (tag === "input" && !props.type) { props.type = "text"; }
    var c = el(tag, props, (ops || []).map(function (o) { return el("option", { value: o[0], texto: o[1] }); }));
    if (v !== undefined && v !== null) { c.value = v; }
    var d = el("div", { classe: "campo" }, [el("label", { "for": id, texto: rotulo }), c, nota ? el("p", { classe: "aa-nota", texto: nota }) : null]);
    d.entrada = c; return d;
  }
  // Mostra o andamento no botão e o erro logo abaixo dele
  function executar(b, promessa) {
    var antes = b.textContent, pai = b.closest(".aa-acoes") || b, velho = pai.nextElementSibling;
    if (velho && velho.classList.contains("aa-erro")) { velho.remove(); }
    b.disabled = true; b.textContent = "Um momento…";
    return promessa().then(function (r) { b.disabled = false; b.textContent = antes; return r; }, function (e) {
      b.disabled = false; b.textContent = antes; pai.insertAdjacentElement("afterend", el("p", { classe: "aa-erro", role: "alert", texto: e.message }));
    });
  }
  function carregando(r) { limpar(r).appendChild(el("p", { classe: "aa-nota", texto: "Carregando…" })); }
  function falhou(r, e, voltar) { limpar(r).appendChild(el("p", { classe: "aa-erro", role: "alert", texto: e.message })); if (voltar) { r.appendChild(botao("Voltar", voltar)); } }
  function dataBr(d) { return d ? String(d).slice(0, 10).split("-").reverse().join("/") : ""; }
  function hoje() { return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }); }

  // ---- catálogo de exercícios
  A.catalogo = function () {
    if (!catalogo) {
      catalogo = Promise.all(["/assets/data/catalogo-exercicios.json?v=20261227", "/assets/data/MAPA_ID_MOTOR_PARA_CATALOGO_190.json?v=20261227"].map(function (u) {
        return fetch(u).then(function (r) { if (!r.ok) { throw new Error("Não deu para carregar o catálogo de exercícios."); } return r.json(); });
      })).then(function (r) {
        var porId = {}, src = {}; r[1].forEach(function (m) { porId[m.idCatalogoSite] = m.srcMotor; });
        var lista = r[0].filter(function (x) { return porId[x.id]; }).map(function (x) { return (src[porId[x.id]] = { nome: x.nome, grupo: x.grupo, subgrupo: x.subgrupo, src: porId[x.id], busca: x.busca || "", capa: x.arquivo.indexOf("local/") === 0 ? "/assets/img/capas-43/" + x.arquivo.slice(6) : CAPAS + x.arquivo }); });
        return { lista: lista, porSrc: src };
      });
      catalogo.catch(function () { catalogo = null; });
    }
    return catalogo;
  };
  function porDia(lista) {
    var g = {}, ordem = [];
    (lista || []).forEach(function (x) { var d = x.dia || ""; if (!g[d]) { g[d] = []; ordem.push(d); } g[d].push(x); });
    return ordem.sort().map(function (d) { return [d, g[d]]; });
  }
  function desenharTreino(lista, cat, numeros) {
    var caixa = el("div");
    if (!lista || !lista.length) { caixa.appendChild(el("p", { classe: "aa-nota", texto: "Nenhum treino montado pela academia. O aluno segue o treino do próprio app." })); return caixa; }
    porDia(lista).forEach(function (g) {
      if (g[0]) { caixa.appendChild(el("div", { classe: "aa-dia", texto: "Treino " + g[0] })); }
      g[1].forEach(function (x) {
        var c = cat.porSrc[x.src];
        caixa.appendChild(el("div", { classe: "aa-ex" }, [c ? el("img", { src: c.capa, alt: "", loading: "lazy" }) : null, el("span", {}, [c ? c.nome : (x.src || "Exercício fora do catálogo"),
          el("small", { texto: [x.series && x.repeticoes ? x.series + " séries de " + x.repeticoes : "", x.descanso ? "descanso de " + x.descanso + " s" : ""].filter(Boolean).join(", ") })]), seloNumero(numeros, x.src)]));
      });
    });
    return caixa;
  }

  // ---- número dos aparelhos (script 114): { src: "24 ou 25" }. Com ficha, só a unidade do aluno. É um complemento: se falhar, o treino abre sem número.
  function numerosDe(ctx, fichaId) {
    return rpc("aparelhos_da_academia", { p_academia_id: ctx.academiaId, p_ficha_id: fichaId || null }).then(numerosPorExercicio, function () { return {}; });
  }
  function numerosPorExercicio(aparelhos) {
    var unidades = {}, por = {}, txt = {};
    aparelhos.forEach(function (a) { unidades[a.unidade_id] = 1; a.exercicios.forEach(function (s) { var p = por[s] = por[s] || {}; (p[a.unidade_id] = p[a.unidade_id] || { nome: a.unidade, n: [] }).n.push(a.numero); }); });
    var varias = Object.keys(unidades).length > 1;
    Object.keys(por).forEach(function (s) { txt[s] = Object.keys(por[s]).map(function (u) { return por[s][u].n.join(" ou ") + (varias ? " (" + por[s][u].nome + ")" : ""); }).join(", "); });
    return txt;
  }
  A.numerosPorExercicio = numerosPorExercicio; A.numerosDe = numerosDe;
  function seloNumero(numeros, src) { return numeros && numeros[src] ? el("span", { classe: "aa-aparelho", texto: "Aparelho " + numeros[src] }) : null; }

  // ===== Alunos: pesquisa =====
  // ctx = { academiaId, papel }
  A.telaAlunos = function (r, ctx) {
    limpar(r);
    r.appendChild(el("h2", { classe: "aa-titulo", texto: "Alunos da academia" }));
    r.appendChild(el("p", { classe: "aa-nota", texto: "Pesquise qualquer aluno, de qualquer unidade." }));
    var c = campo("Nome, matrícula ou telefone completo", { type: "search", autocomplete: "off", placeholder: "Ex.: Ana, 1042 ou (11) 98888-7777" }), lista = el("div", { "aria-live": "polite" }), vez = 0, espera;
    r.appendChild(c); r.appendChild(lista);
    function buscar() {
      var t = c.entrada.value.trim(), minha = ++vez;
      if (!t) { lista.innerHTML = ""; lista.className = ""; return; }
      rpc("academia_buscar_alunos", { p_academia_id: ctx.academiaId, p_busca: t }).then(function (x) {
        if (minha !== vez) { return; }
        lista.innerHTML = ""; lista.className = x.length ? "ff-cartao" : "";
        if (!x.length) { lista.appendChild(el("p", { classe: "aa-nota", texto: t.length < 3 ? "Digite pelo menos 3 letras do nome, ou a matrícula inteira." : "Nenhum aluno encontrado." })); }
        x.forEach(function (a) {
          lista.appendChild(el("button", { type: "button", classe: "aa-linha", disabled: a.tem_personal, onclick: function () { abrir(a); } }, [
            el("span", {}, [a.nome, el("small", { texto: [a.matricula ? "Matrícula " + a.matricula : "", a.unidade].filter(Boolean).join(" · ") })]),
            a.tem_personal ? el("span", { classe: "aa-selo", texto: "Tem personal próprio" }) : null]));
        });
        if (x.length === 30) { lista.appendChild(el("p", { classe: "aa-nota", texto: "Mostrando os 30 primeiros. Escreva mais do nome." })); }
      }).catch(function (e) { if (minha === vez) { falhou(lista, e); } });
    }
    c.entrada.addEventListener("input", function () { clearTimeout(espera); espera = setTimeout(buscar, 300); });
    function abrir(a) {
      var voltar = function () { A.telaAlunos(r, ctx); };
      if (a.ficha_id) { A.telaAluno(r, ctx, a.ficha_id, voltar); return; }
      carregando(r);
      rpc("academia_abrir_ficha", { p_academia_id: ctx.academiaId, p_aluno_id: a.aluno_id }).then(function (id) {
        if (id) { A.telaAluno(r, ctx, id, voltar); return; }
        limpar(r); r.appendChild(el("h2", { classe: "aa-titulo", texto: a.nome })); r.appendChild(el("p", { classe: "aa-nota", texto: "Este aluno ainda não tem treino montado pela academia." })); r.appendChild(botao("Voltar", voltar));
      }).catch(function (e) { falhou(r, e, voltar); });
    }
    c.entrada.focus();
  };

  // ===== Aluno: saúde + treino =====
  A.telaAluno = function (r, ctx, fichaId, voltar) {
    carregando(r);
    var refazer = function () { A.telaAluno(r, ctx, fichaId, voltar); };
    var ligar = ctx.papel === "auxiliar" ? Promise.resolve([]) : rpc("academia_fichas_a_ligar", { p_academia_id: ctx.academiaId }).catch(function () { return []; });   // é só um aviso: não derruba a ficha
    return Promise.all([rpc("academia_treino_do_aluno", { p_ficha_id: fichaId }), A.catalogo(), ligar, numerosDe(ctx, fichaId)]).then(function (x) {
      var t = x[0], cat = x[1], numeros = x[3], edita = ctx.papel !== "auxiliar";
      limpar(r);
      if (voltar) { r.appendChild(el("div", { classe: "aa-topo" }, [el("h2", { texto: t.nome + (t.matricula ? " · matrícula " + t.matricula : "") }), botao("Voltar", voltar)])); }
      x[2].filter(function (l) { return l.ficha_id === fichaId; }).forEach(function (l) { r.appendChild(quadroLigar(l, ctx, refazer)); });
      if (edita) { r.appendChild(quadroSaude(r, ctx, fichaId, t.saude, refazer)); }
      if (edita && t.esperando_aprovacao) { r.appendChild(quadroEspera(ctx, fichaId, t.esperando_aprovacao, cat, refazer, numeros)); }
      var q = el("section", { classe: "aa-quadro" }, [el("h3", { texto: t.treino_modo === "base" ? "Treino atual (treino base)" : t.treino_modo === "personalizado" ? "Treino atual (individual)" : "Treino atual" })]);
      var vale = [t.treino_fim ? "até " + dataBr(t.treino_fim) : null, nTreinos(t) ? "por " + nTreinos(t) + (nTreinos(t) === 1 ? " treino" : " treinos") : null].filter(Boolean).join(" ou ");
      if (vale) { q.appendChild(el("p", { classe: "aa-nota", texto: "Vale " + vale })); }
      q.appendChild(desenharTreino(t.treino_exercicios, cat, numeros));
      if (edita) {
        q.appendChild(el("div", { classe: "aa-acoes" }, [
          botao("Usar um treino base", function () { escolherBase(r, ctx, t, refazer, numeros); }, "pri"),
          botao(t.treino_exercicios.length ? "Editar o treino" : "Montar treino", function () { A.editorDeTreino(r, { numeros: numeros, titulo: "Treino de " + t.nome, aviso: "O que você mudar vale só para este aluno.", lista: t.treino_exercicios, fim: t.treino_fim, nTreinos: nTreinos(t), pedeFim: true, voltar: refazer, salvar: function (v) { return salvarTreino(t, "personalizado", null, v.lista, v.fim, v.nTreinos); }, depois: function (s) { avisar(r, ctx, s, refazer); } }); })]));
      }
      r.appendChild(q);
    }).catch(function (e) { falhou(r, e, voltar); });
  };
  // Ficha feita à mão de quem depois entrou pelo app. Só com o nome igual, quem confirma é o Master.
  function quadroLigar(l, ctx, refazer) {
    var pode = l.mesmo_email || ctx.papel === "master";
    return el("section", { classe: "aa-quadro atencao" }, [el("h3", { texto: "Este aluno já usa o app?" }), el("p", { texto: "Existe um aluno do app chamado " + l.nome_no_app + (l.mesmo_email ? ", com o mesmo e-mail desta ficha." : ", com o mesmo nome desta ficha.") }),
      el("p", { classe: "aa-nota", texto: pode ? "Confirme com o aluno antes: depois de juntar, não dá para separar. A autorização em papel termina e ele passa a autorizar a saúde pelo app." : "Peça ao Master da academia para conferir e juntar as duas fichas." }),
      pode ? el("div", { classe: "aa-acoes" }, [botao("Sim, é a mesma pessoa", function (ev) { var b = ev.currentTarget; if (!b.dataset.certeza) { b.dataset.certeza = "1"; b.textContent = "Juntar as duas fichas agora?"; return; }
        executar(b, function () { return rpc("academia_ligar_ficha", { p_ficha_id: l.ficha_id, p_aluno_id: l.aluno_id }).then(refazer); }); }, "pri")]) : null].filter(Boolean));
  }
  A.saudeDepoisDaSaida = function (r, fichaId) {
    limpar(r); r.appendChild(el("section", { classe: "aa-quadro" }, [el("h3", { texto: "Autorização de saúde em papel" }), el("p", { classe: "aa-nota", texto: "Se este aluno tinha assinado, a saúde já está bloqueada e será apagada em 30 dias. Se ele pedir para apagar antes, marque aqui." }),
      el("div", { classe: "aa-acoes" }, [botaoCancelarPapel(fichaId, function () { limpar(r); r.appendChild(el("p", { classe: "aa-ok", role: "status", texto: "Saúde e medidas apagadas." })); })])]));
  };
  function nTreinos(t) { return (t.treino_config && t.treino_config.validadeTreinos) || null; }
  function salvarTreino(t, modo, baseId, lista, fim, n) {
    var cfg = Object.assign({}, t.treino_config || {}), d = global.PainelTreinos ? divisaoDe(lista) : null;
    if (d) { cfg.divisao = d; } else { delete cfg.divisao; }
    if (n) { cfg.validadeTreinos = n; } else { delete cfg.validadeTreinos; }   // treino novo não herda a validade do antigo
    return rpc("academia_salvar_treino", { p_ficha_id: t.ficha_id, p_modo: modo, p_treino_base_id: baseId, p_exercicios: lista, p_config: Object.keys(cfg).length ? cfg : null, p_inicio: hoje(), p_fim: fim || null });
  }
  // Alerta de saúde por ficha, para "Aplicar a alunos" (parceiro.html): { ficha_id: situacao }
  A.alertasDeSaude = function (academiaId) {
    return rpc("academia_alertas_de_saude", { p_academia_id: academiaId });
  };
  // Aplicar pela lista de treinos base (parceiro.html)
  A.aplicarNaFicha = function (fichaId, modo, baseId, lista) {
    return cliente.from("fichas_aluno_parceiro").select("treino_config").eq("id", fichaId).single().then(function (x) {
      if (x.error) { throw erroDe(x.error); }
      return salvarTreino({ ficha_id: fichaId, treino_config: x.data.treino_config }, modo, baseId, lista, null);
    });
  };
  function divisaoDe(lista) {
    var P = global.PainelTreinos, g = P.divisaoGravada(null, lista); if (g) { return g; }
    if (!P.ehTreinoComDias(lista)) { return null; }
    var l = []; lista.forEach(function (e) { if (l.indexOf(e.dia) === -1) { l.push(e.dia); } }); var d = P.divisaoPorLetras(l.sort(), null); return d ? d.id : null;
  }
  function avisar(r, ctx, s, depois) {
    if (s && s.situacao === "esperando_educador") {
      limpar(r); r.appendChild(el("div", { classe: "aa-quadro atencao" }, [el("h3", { texto: "Treino enviado para aprovação" }), el("p", { texto: "Você não tem CREF cadastrado. O treino passa a valer quando um Educador Físico da academia aprovar. Até lá, o aluno continua com o treino atual." }), el("div", { classe: "aa-acoes" }, [botao("Entendi", depois, "pri")])]));
    } else { depois(); }
  }
  function quadroEspera(ctx, fichaId, p, cat, refazer, numeros) {
    var q = el("section", { classe: "aa-quadro atencao" }, [el("h3", { texto: "Treino esperando aprovação" }), el("p", { classe: "aa-nota", texto: "Enviado pelo Master em " + new Date(p.enviado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) + ". Ainda não vale para o aluno." }), desenharTreino(p.treino_exercicios, cat, numeros)]);
    if (ctx.papel === "educador") {
      var decidir = function (ok) { return function (ev) { executar(ev.currentTarget, function () { return rpc("academia_decidir_treino", { p_ficha_id: fichaId, p_enviado_em: p.enviado_em, p_aprovar: ok }).then(refazer); }); }; };
      q.appendChild(el("div", { classe: "aa-acoes" }, [botao("Aprovar este treino", decidir(true), "pri"), botao("Recusar", decidir(false), "perigo")]));
    }
    return q;
  }
  function escolherBase(r, ctx, t, voltar, numeros) {
    carregando(r);
    Promise.all([A.listarBases(ctx), A.catalogo()]).then(function (x) {
      limpar(r); r.appendChild(el("div", { classe: "aa-topo" }, [el("h2", { texto: "Treino base para " + t.nome }), botao("Voltar", voltar)]));
      if (!x[0].length) { r.appendChild(el("p", { classe: "aa-nota", texto: "A academia ainda não tem treino base." })); return; }
      x[0].forEach(function (b) {
        r.appendChild(el("section", { classe: "aa-quadro" }, [el("h3", { texto: b.nome }), desenharTreino(b.exercicios, x[1], numeros), el("div", { classe: "aa-acoes" }, [
          botao("Usar assim", function (ev) { executar(ev.currentTarget, function () { return salvarTreino(t, "base", b.id, b.exercicios, null).then(function (s) { avisar(r, ctx, s, voltar); }); }); }, "pri"),
          botao("Ajustar só para este aluno", function () { A.editorDeTreino(r, { numeros: numeros, titulo: "Treino de " + t.nome, aviso: "Vira treino individual: o treino base não muda.", lista: b.exercicios, pedeFim: true, voltar: voltar, salvar: function (v) { return salvarTreino(t, "personalizado", null, v.lista, v.fim, v.nTreinos); }, depois: function (s) { avisar(r, ctx, s, voltar); } }); })])]));
      });
    }).catch(function (e) { falhou(r, e, voltar); });
  }

  // ===== Editor de treino =====
  // o = { titulo, aviso, numeros, lista, nome (treino base), fim, pedeFim, salvar(v), depois(resposta), voltar }
  A.editorDeTreino = function (r, o) {
    carregando(r);
    return A.catalogo().then(function (cat) {
      var lista = (o.lista || []).map(function (x) { return Object.assign({}, x); }), dias = ["A"], dia = "A";
      lista.forEach(function (x) { if (!x.dia) { x.dia = "A"; } if (dias.indexOf(x.dia) < 0) { dias.push(x.dia); } }); dias.sort(); dia = dias[0];
      limpar(r);
      r.appendChild(el("div", { classe: "aa-topo" }, [el("h2", { texto: o.titulo }), botao("Voltar sem salvar", o.voltar)]));
      if (o.aviso) { r.appendChild(el("p", { classe: "aa-nota", texto: o.aviso })); }
      var nome = o.nome !== undefined ? campo("Nome do treino base", { valor: o.nome, maxlength: 80, placeholder: "Ex.: Iniciante 3 dias" }) : null; if (nome) { r.appendChild(nome); }
      var abas = el("div", { classe: "aa-menu" }), escolhidos = el("div"), busca = campo("Adicionar exercício", { type: "search", placeholder: "Nome do exercício" }), grupos = [];
      cat.lista.forEach(function (x) { if (grupos.indexOf(x.grupo) < 0) { grupos.push(x.grupo); } });
      var grupo = campo("Músculo", { tag: "select", opcoes: [["", "Todos"]].concat(grupos.sort().map(function (g) { return [g, g]; })) }), resultado = el("div", { classe: "aa-catalogo" });
      r.appendChild(abas); r.appendChild(escolhidos); r.appendChild(el("div", { classe: "aa-grade", style: "margin-top:18px" }, [busca, grupo])); r.appendChild(resultado);
      var fim = o.pedeFim ? campo("Vale até (pode deixar em branco)", { type: "date", valor: o.fim, min: hoje() }) : null; if (fim) { fim.style.marginTop = "16px"; r.appendChild(fim); }
      var qtd = o.pedeFim ? campo("Ou número de treinos (de 1 a 500)", { type: "number", valor: o.nTreinos || "", min: 1, max: 500, inputmode: "numeric" }) : null; if (qtd) { r.appendChild(qtd); }
      function desenhar() {
        abas.innerHTML = "";
        dias.forEach(function (d) { abas.appendChild(el("button", { type: "button", "aria-pressed": d === dia ? "true" : "false", texto: "Treino " + d, onclick: function () { dia = d; desenhar(); } })); });
        if (dias.length < 7) { abas.appendChild(el("button", { type: "button", texto: "+ Dia", onclick: function () { dia = "ABCDEFG".split("").filter(function (l) { return dias.indexOf(l) < 0; })[0]; dias.push(dia); dias.sort(); desenhar(); } })); }
        escolhidos.innerHTML = ""; var doDia = lista.filter(function (x) { return x.dia === dia; });
        if (!doDia.length) { escolhidos.appendChild(el("p", { classe: "aa-nota", texto: "Nenhum exercício no Treino " + dia + "." })); }
        doDia.forEach(function (x) {
          var c = cat.porSrc[x.src], num = function (rot, k, max) { var i = el("input", { type: "number", min: 1, max: max, inputmode: "numeric" }); i.value = x[k] || ""; i.addEventListener("change", function () { var n = parseInt(i.value, 10); if (n >= 1 && n <= max) { x[k] = n; } else { i.value = x[k] || ""; } }); return el("label", {}, [rot, i]); };
          escolhidos.appendChild(el("div", { classe: "aa-ex editar" }, [c ? el("img", { src: c.capa, alt: "", loading: "lazy" }) : null, el("span", {}, [c ? c.nome : "Exercício fora do catálogo", seloNumero(o.numeros, x.src)]), num("Séries", "series", 20), num("Repetições", "repeticoes", 100), num("Descanso (s)", "descanso", 900),
            botao("Tirar", function () { lista.splice(lista.indexOf(x), 1); desenhar(); }, "perigo")]));
        });
        procurar();
      }
      function procurar() {
        var t = semAcento(busca.entrada.value), g = grupo.entrada.value; resultado.innerHTML = "";
        cat.lista.filter(function (x) { return (!t || semAcento(x.nome + " " + x.busca).indexOf(t) >= 0) && (!g || x.grupo === g); }).forEach(function (x) {
          var tem = lista.some(function (y) { return y.dia === dia && y.src === x.src; });
          resultado.appendChild(el("button", { type: "button", classe: "aa-linha", disabled: tem, onclick: function () { lista.push({ grupo: x.grupo, subgrupo: x.subgrupo, src: x.src, series: 3, repeticoes: 10, descanso: 60, dia: dia }); desenhar(); } }, [
            el("span", { classe: "aa-ex", style: "border:none;padding:0" }, [el("img", { src: x.capa, alt: "", loading: "lazy" }), el("span", {}, [x.nome, el("small", { texto: x.grupo }), seloNumero(o.numeros, x.src)])]), el("span", { classe: "aa-selo", texto: tem ? "No treino" : "Adicionar" })]));
        });
      }
      busca.entrada.addEventListener("input", procurar); grupo.entrada.addEventListener("change", procurar); desenhar();
      r.appendChild(el("div", { classe: "aa-acoes" }, [botao(o.rotulo || "Salvar treino", function (ev) {
        executar(ev.currentTarget, function () {
          if (!lista.length) { return Promise.reject(new Error("Coloque pelo menos um exercício.")); }
          if (nome && !nome.entrada.value.trim()) { return Promise.reject(new Error("Dê um nome ao treino base.")); }
          var quantos = qtd && qtd.entrada.value !== "" ? Number(qtd.entrada.value) : null;
          if (qtd && (qtd.entrada.validity.badInput || (quantos !== null && !(quantos >= 1 && quantos <= 500 && quantos % 1 === 0)))) { return Promise.reject(new Error("O número de treinos vai de 1 a 500.")); }
          var final = lista.slice().sort(function (a, b) { return a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0; }); final.forEach(function (x) { delete x.divisao; });
          return o.salvar({ lista: final, fim: fim ? fim.entrada.value : null, nTreinos: quantos, nome: nome ? nome.entrada.value.trim() : null }).then(o.depois);
        });
      }, "pri")]));
    }).catch(function (e) { falhou(r, e, o.voltar); });
  };
  function semAcento(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }

  // ===== Treinos base (Educador; o Master usa a tela que já existe em parceiro.html) =====
  A.listarBases = function (ctx) {
    return cliente.from("treinos_base_parceiro").select("id, nome, exercicios, criado_por_equipe_id").eq("academia_id", ctx.academiaId).order("nome").then(function (x) { if (x.error) { throw erroDe(x.error); } return x.data; });
  };
  A.telaBases = function (r, ctx) {
    carregando(r); var numeros = {}, voltar = function () { A.telaBases(r, ctx); };
    Promise.all([A.listarBases(ctx), rpc("meu_id_de_educador", { p_academia_id: ctx.academiaId }), numerosDe(ctx)]).then(function (x) {
      numeros = x[2];
      limpar(r);
      r.appendChild(el("div", { classe: "aa-topo" }, [el("h2", { texto: "Treinos base da academia" }), botao("Criar treino base", function () { abrir(null); }, "pri")]));
      r.appendChild(el("p", { classe: "aa-nota", texto: "Você usa todos e edita os que criou. Mudar um treino base não muda o treino de quem já recebeu." }));
      if (!x[0].length) { r.appendChild(el("p", { classe: "aa-nota", texto: "Nenhum treino base ainda." })); }
      x[0].forEach(function (b) {
        var meu = b.criado_por_equipe_id && b.criado_por_equipe_id === x[1];
        r.appendChild(el("button", { type: "button", classe: "aa-linha", disabled: !meu, onclick: function () { abrir(b); } }, [el("span", {}, [b.nome, el("small", { texto: b.exercicios.length + (b.exercicios.length === 1 ? " exercício" : " exercícios") })]), el("span", { classe: "aa-selo", texto: meu ? "Editar" : "De outra pessoa" })]));
      });
    }).catch(function (e) { falhou(r, e); });
    function abrir(b) {
      A.editorDeTreino(r, { numeros: numeros, titulo: b ? "Editar treino base" : "Novo treino base", nome: b ? b.nome : "", lista: b ? b.exercicios : [], rotulo: "Salvar treino base", voltar: voltar, depois: voltar, salvar: function (v) {
        return cliente.auth.getUser().then(function (u) {
          var t = cliente.from("treinos_base_parceiro"), dados = { nome: v.nome, exercicios: v.lista };
          return (b ? t.update(dados).eq("id", b.id) : t.insert(Object.assign(dados, { academia_id: ctx.academiaId, criado_por: u.data.user.id }))).select("id").single();
        }).then(function (x) { if (x.error) { throw erroDe(x.error); } return x.data; });
      } });
    }
  };

  // ===== Treinos para aprovar =====
  A.treinosAAprovar = function (ctx) { return rpc("academia_treinos_a_aprovar", { p_academia_id: ctx.academiaId }); };
  A.telaAprovar = function (r, ctx) {
    carregando(r); var voltar = function () { A.telaAprovar(r, ctx); };
    A.treinosAAprovar(ctx).then(function (x) {
      limpar(r); r.appendChild(el("h2", { classe: "aa-titulo", texto: "Treinos para aprovar" }));
      r.appendChild(el("p", { classe: "aa-nota", texto: "Treinos que o Master mudou sem ter CREF. Só valem para o aluno depois da aprovação de um Educador Físico." }));
      if (!x.length) { r.appendChild(el("p", { classe: "aa-nota", texto: "Nada esperando." })); }
      x.forEach(function (a) { r.appendChild(el("button", { type: "button", classe: "aa-linha", onclick: function () { A.telaAluno(r, ctx, a.ficha_id, voltar); } }, [el("span", {}, [a.nome, el("small", { texto: [a.matricula ? "Matrícula " + a.matricula : "", a.unidade].filter(Boolean).join(" · ") })]), el("span", { classe: "aa-selo atencao", texto: "Ver e decidir" })])); });
    }).catch(function (e) { falhou(r, e); });
  };

  // ===== Saúde =====
  var CAMPOS_SAUDE = [["lesoes", "Lesões"], ["restricoes", "Restrições médicas"], ["doencas", "Doenças"], ["medicamentos", "Medicamentos"], ["gestacao", "Gestação ou pós-parto"]];
  var MEDIDAS = [["peso_kg", "Peso (kg)"], ["altura_cm", "Altura (cm)"], ["percentual_gordura", "Gordura (%)"], ["peito_cm", "Peito (cm)"], ["braco_cm", "Braço (cm)"], ["abdomen_cm", "Abdômen (cm)"], ["quadril_cm", "Quadril (cm)"], ["coxa_cm", "Coxa (cm)"], ["panturrilha_cm", "Panturrilha (cm)"]];
  function quadroSaude(r, ctx, fichaId, s, refazer) {
    var abrir = function () { A.telaSaude(r, ctx, fichaId, refazer); };
    if (s.situacao === "nao_autorizada") {
      return el("section", { classe: "aa-quadro atencao" }, [el("h3", { texto: "Saúde não autorizada" }), el("p", { texto: "Pergunte ao aluno sobre lesões e restrições antes de montar o treino." }), el("p", { classe: "aa-nota", texto: "Aluno do app autoriza no próprio app. Aluno sem app assina a autorização em papel." }), el("div", { classe: "aa-acoes" }, [botao("Autorização em papel", function () { telaPapel(r, ctx, fichaId, refazer); })])]);
    }
    if (s.situacao === "nao_informada") { return el("section", { classe: "aa-quadro" }, [el("h3", { texto: "Saúde autorizada, ainda sem informação" }), el("div", { classe: "aa-acoes" }, [botao("Preencher saúde", abrir, "pri")])]); }
    var tem = s.lesoes || s.restricoes || s.algum_sim;
    return el("section", { classe: "aa-quadro" + (tem ? " atencao" : "") }, [el("h3", { texto: tem ? "Atenção à saúde do aluno" : "Saúde: sem lesão ou restrição informada" }), s.lesoes ? el("p", { texto: "Lesões: " + s.lesoes }) : null, s.restricoes ? el("p", { texto: "Restrições médicas: " + s.restricoes }) : null,
      s.algum_sim ? el("p", { texto: "Respondeu SIM em alguma pergunta do questionário de saúde." }) : null, el("div", { classe: "aa-acoes" }, [botao("Ver saúde e medidas", abrir)])]);
  }
  A.telaSaude = function (r, ctx, fichaId, voltar) {
    carregando(r); var refazer = function () { A.telaSaude(r, ctx, fichaId, voltar); };
    rpc("academia_saude_do_aluno", { p_ficha_id: fichaId }).then(function (s) {
      limpar(r); r.appendChild(el("div", { classe: "aa-topo" }, [el("h2", { texto: "Saúde e medidas" }), botao("Voltar", voltar)]));
      if (s.situacao === "nao_autorizada") { r.appendChild(el("p", { classe: "aa-erro", texto: FRASES.saude_nao_autorizada })); return; }
      r.appendChild(el("p", { classe: "aa-nota", texto: "O Master e todos os Educadores Físicos da academia leem. O Auxiliar não. Cada leitura fica registrada." }));
      var d = s.dados || {}, cs = CAMPOS_SAUDE.map(function (c) { var x = campo(c[1], { tag: "textarea", rows: 2, maxlength: 1000, valor: d[c[0]] || "" }); r.appendChild(x); return [c[0], x]; });
      r.appendChild(el("div", { classe: "aa-acoes" }, [botao("Salvar saúde", function (ev) {
        executar(ev.currentTarget, function () { var n = {}; cs.forEach(function (c) { var v = c[1].entrada.value.trim(); if (v) { n[c[0]] = v; } }); if (d.questionario) { n.questionario = d.questionario; } return rpc("academia_salvar_saude", { p_ficha_id: fichaId, p_dados: n }).then(voltar); });
      }, "pri")]));
      r.appendChild(el("h3", { classe: "aa-dia", texto: "Medidas" }));
      s.medidas.forEach(function (m) {
        r.appendChild(el("div", { classe: "aa-ex" }, [el("span", {}, [dataBr(m.data), el("small", { texto: MEDIDAS.filter(function (k) { return m[k[0]] !== undefined; }).map(function (k) { return k[1].replace(/ \(.*/, "") + " " + String(m[k[0]]).replace(".", ",") + (/_kg$/.test(k[0]) ? " kg" : /_cm$/.test(k[0]) ? " cm" : "%"); }).join(" · ") })]),
          botao("Apagar", function (ev) { var b = ev.currentTarget; if (b.dataset.certeza) { executar(b, function () { return rpc("academia_apagar_medida", { p_ficha_id: fichaId, p_medida_id: m.id }).then(refazer); }); } else { b.dataset.certeza = "1"; b.textContent = "Apagar mesmo?"; } }, "perigo")]));
      });
      var g = el("div", { classe: "aa-grade", style: "margin-top:14px" }), ms = MEDIDAS.map(function (k) { var x = campo(k[1], { inputmode: "decimal" }); g.appendChild(x); return [k[0], x]; }), dt = campo("Data", { type: "date", valor: hoje(), max: hoje() }); g.appendChild(dt); r.appendChild(g);
      r.appendChild(el("div", { classe: "aa-acoes" }, [botao("Guardar medidas", function (ev) {
        executar(ev.currentTarget, function () { var n = {}, ruim = false; ms.forEach(function (k) { var v = k[1].entrada.value.trim().replace(",", "."); if (v) { if (isNaN(Number(v))) { ruim = true; } n[k[0]] = Number(v); } }); if (ruim || !Object.keys(n).length) { return Promise.reject(new Error(FRASES.medidas_invalidas)); } return rpc("academia_registrar_medidas", { p_ficha_id: fichaId, p_medidas: n, p_data: dt.entrada.value }).then(refazer); });
      })]));
      if (ctx.papel !== "auxiliar" && s.em_papel) { r.appendChild(el("div", { classe: "aa-acoes" }, [botaoCancelarPapel(fichaId, voltar)])); }
    }).catch(function (e) { falhou(r, e, voltar); });
  };
  function botaoCancelarPapel(fichaId, voltar) {
    return botao("O aluno cancelou a autorização", function (ev) { var b = ev.currentTarget; if (!b.dataset.certeza) { b.dataset.certeza = "1"; b.textContent = "Apagar a saúde e as medidas dele agora?"; return; } executar(b, function () { return rpc("academia_cancelar_autorizacao_papel", { p_ficha_id: fichaId }).then(voltar); }); }, "perigo");
  }
  function telaPapel(r, ctx, fichaId, voltar) {
    carregando(r);
    rpc("academia_texto_autorizacao_papel", { p_academia_id: ctx.academiaId }).then(function (texto) {
      limpar(r); r.appendChild(el("div", { classe: "aa-topo" }, [el("h2", { texto: "Autorização em papel" }), botao("Voltar", voltar)]));
      r.appendChild(el("p", { classe: "aa-nota", texto: "Para aluno de 18 anos ou mais que não usa o app. Imprima, o aluno lê e assina, a academia guarda o papel. Depois marque aqui." }));
      r.appendChild(el("div", { classe: "aa-quadro" }, [el("p", { texto: texto })]));
      r.appendChild(el("div", { classe: "aa-acoes" }, [botao("Imprimir para assinar", function () {
        var p = document.getElementById("aa-papel") || document.body.appendChild(el("div", { id: "aa-papel" }));
        p.textContent = texto;
        document.body.classList.add("aa-imprimindo"); global.print(); document.body.classList.remove("aa-imprimindo");
      })]));
      var c = campo("Data em que o aluno assinou", { type: "date", max: hoje() }), id = "aa-c" + (++serie), m = el("input", { type: "checkbox", id: id }); c.style.marginTop = "20px"; r.appendChild(c);
      r.appendChild(el("div", { classe: "campo campo-checkbox" }, [m, el("label", { "for": id, texto: "O aluno assinou este texto e a academia guardou o papel." })]));
      r.appendChild(el("div", { classe: "aa-acoes" }, [botao("Marcar autorização assinada", function (ev) {
        executar(ev.currentTarget, function () { if (!m.checked || !c.entrada.value) { return Promise.reject(new Error("Informe a data e marque que o aluno assinou.")); } return rpc("academia_registrar_autorizacao_papel", { p_ficha_id: fichaId, p_assinada_em: c.entrada.value }).then(function () { A.telaSaude(r, ctx, fichaId, voltar); }); });
      }, "pri")]));
    }).catch(function (e) { falhou(r, e, voltar); });
  }

  // ===== Equipe (só o Master) =====
  // ctx = { academiaId, papel: 'master', cref }
  A.telaEquipe = function (r, ctx) {
    carregando(r); var refazer = function () { A.telaEquipe(r, ctx); };
    Promise.all([rpc("academia_equipe_do_master", { p_academia_id: ctx.academiaId }), rpc("minha_rede"), A.treinosAAprovar(ctx)]).then(function (x) {
      var unidades = x[1].filter(function (u) { return u.academia_id === ctx.academiaId && u.ativa; });
      limpar(r); r.appendChild(el("h2", { classe: "aa-titulo", texto: "Equipe e permissões" }));
      r.appendChild(el("p", { classe: "aa-nota", texto: "Educador Físico: vê todos os alunos, monta treino e lê a saúde de quem autorizou. Auxiliar: pesquisa alunos e lê o treino, sem saúde." }));
      var espera = x[0].filter(function (p) { return p.situacao === "esperando_master"; });
      if (espera.length) { r.appendChild(el("section", { classe: "aa-quadro atencao" }, [el("h3", { texto: "Esperando a sua confirmação" }), el("p", { classe: "aa-nota", texto: "Confira se é mesmo a pessoa. Antes de você confirmar, ela não vê nenhum aluno." })].concat(espera.map(pessoa)))); }
      var email = campo("E-mail da pessoa", { type: "email", autocomplete: "off", placeholder: "nome@exemplo.com" }), papel = campo("Acesso", { tag: "select", opcoes: [["educador", "Educador Físico"], ["auxiliar", "Auxiliar"]] }), un = unidades.length > 1 ? campo("Unidade", { tag: "select", opcoes: unidades.map(function (u) { return [u.unidade_id, u.unidade_nome]; }) }) : null;
      r.appendChild(el("section", { classe: "aa-quadro" }, [el("h3", { texto: "Convidar por e-mail" }), el("div", { classe: "aa-grade" }, [email, papel, un]), el("p", { classe: "aa-nota", texto: "A pessoa recebe o e-mail, preenche os dados dela e volta para você confirmar. O convite vale 7 dias." }), el("div", { classe: "aa-acoes" }, [botao("Enviar convite", function (ev) {
        executar(ev.currentTarget, function () { return convidar(un ? un.entrada.value : (unidades[0] || {}).unidade_id, papel.entrada.value, email.entrada.value).then(refazer); });
      }, "pri")])]));
      var resto = x[0].filter(function (p) { return p.situacao !== "esperando_master"; });
      r.appendChild(el("section", { classe: "aa-quadro" }, [el("h3", { texto: "Quem está na equipe" })].concat(resto.length ? resto.map(pessoa) : [el("p", { classe: "aa-nota", texto: "Só você, por enquanto." })])));
      r.appendChild(matriz());
      var cref = campo("Seu CREF (se tiver)", { valor: ctx.cref || "", placeholder: "123456-G/SP", autocomplete: "off" });
      r.appendChild(el("section", { classe: "aa-quadro" }, [el("h3", { texto: "Seu CREF" }), el("p", { classe: "aa-nota", texto: ctx.cref ? "Com CREF, o treino que você muda vale na hora." : "Sem CREF, o treino que você muda só vale depois que um Educador Físico da academia aprovar." }), x[2].length ? el("p", { texto: x[2].length + (x[2].length === 1 ? " treino seu está" : " treinos seus estão") + " esperando aprovação." }) : null, cref, el("div", { classe: "aa-acoes" }, [botao("Salvar CREF", function (ev) {
        executar(ev.currentTarget, function () { return rpc("academia_informar_meu_cref", { p_academia_id: ctx.academiaId, p_cref: cref.entrada.value }).then(function (v) { ctx.cref = v; refazer(); }); });
      })])]));
    }).catch(function (e) { falhou(r, e); });
    // Regras de 22/12/2026. [o que faz, Master, Educador Físico, Auxiliar]
    function matriz() {
      var linhas = [["Pesquisar alunos e ver o treino completo", 1, 1, 1], ["Montar e mudar treino, criar treino-base", 1, 1, 0], ["Ver saúde e medidas de quem autorizou", 1, 1, 0], ["Aprovar treino de Master sem CREF", 0, 1, 0], ["Sugerir exercício que falta no app", 1, 1, 0], ["Cadastrar aluno, cobranças e aparelhos", 1, 0, 0], ["Convidar, confirmar e tirar pessoas da equipe", 1, 0, 0]];
      var cel = function (v) { return el("td", { classe: v ? "sim" : "nao", texto: v ? "Sim" : "Não" }); }, th = function (t) { return el("th", { scope: "col", texto: t }); };
      return el("section", { classe: "aa-quadro" }, [el("h3", { texto: "O que cada acesso pode fazer" }), el("div", { classe: "pn-rola", style: "margin:-16px -20px" }, [el("table", { classe: "pn-tabela pn-matriz" }, [el("thead", {}, [el("tr", {}, [th("Ação"), th("Master"), th("Educador Físico"), th("Auxiliar")])]), el("tbody", {}, linhas.map(function (l) { return el("tr", {}, [el("td", { texto: l[0] }), cel(l[1]), cel(l[2]), cel(l[3])]); }))])])]);
    }
    function pessoa(p) {
      var selo = { ativo: ["Ativo", "bom"], esperando_master: ["Esperando você", "atencao"], convidado: ["Convite enviado", ""], convite_vencido: ["Convite vencido", "atencao"] }[p.situacao], nome = p.situacao === "ativo" || p.situacao === "esperando_master" ? p.nome : p.email, foto = el("div", { classe: "aa-foto", "aria-hidden": "true", texto: nome.charAt(0).toUpperCase() });
      if (p.situacao === "ativo" || p.situacao === "esperando_master") { A.verFoto(p.id).then(function (u) { if (u) { foto.replaceWith(el("img", { classe: "aa-foto", src: u, alt: "Foto de " + nome })); } }); }
      return el("div", { classe: "aa-pessoa" }, [foto, el("div", {}, [nome, el("small", { texto: [A.NOMES[p.papel], p.unidade, p.cref ? "CREF " + p.cref : ""].filter(Boolean).join(" · ") }), nome !== p.email ? el("small", { texto: [p.email, p.whatsapp].filter(Boolean).join(" · ") }) : null]), el("span", { classe: "aa-selo " + selo[1], texto: selo[0] }),
        p.situacao === "esperando_master" ? botao("Confirmar", function (ev) { executar(ev.currentTarget, function () { return rpc("academia_confirmar_da_equipe", { p_equipe_id: p.id }).then(refazer); }); }, "pri") : null,
        botao(p.situacao === "esperando_master" ? "Recusar" : "Tirar da equipe", function (ev) { var b = ev.currentTarget; if (!b.dataset.certeza) { b.dataset.certeza = "1"; b.textContent = "Tem certeza?"; return; } executar(b, function () { return A.apagarFoto(p.id).then(function () { return rpc("remover_da_equipe", { p_equipe_id: p.id }); }).then(refazer); }); }, "perigo")]);
    }
  };
  function convidar(unidade, papel, email) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { return Promise.reject(new Error(FRASES.email_invalido)); }
    return cliente.functions.invoke("convidar-equipe", { body: { unidade_id: unidade, papel: papel, email: email.trim() } }).then(function (x) {
      if (!x.error) { return x.data; }
      var c = x.error.context; return (c && c.json ? c.json().catch(function () { return {}; }) : Promise.resolve({})).then(function (b) { throw erroDe({ message: b.error }); });
    });
  }

  // ===== Sugerir exercício que falta no app (Master e Educador Físico) =====
  var IMAGENS = "sugestao-exercicio";
  function quando(d, soDia) { return new Date(d).toLocaleString("pt-BR", soDia ? { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" } : { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).replace(",", " às"); }
  function situacaoSugestao(s) {
    if (s.status === "aprovada") { return ["Aprovado", "bom", "Entra no app até " + quando(s.incluir_ate, true) + "."]; }
    if (s.status === "implantada") { return ["No app", "bom", "Já está no app de todos."]; }
    if (s.status === "recusada") { return ["Não entrou", "", "Este pedido não foi aprovado."]; }
    return ["Em análise", "atencao", "Resposta até " + quando(s.analisar_ate) + "."];
  }
  function reduzirImagem(arquivo) {
    return global.createImageBitmap(arquivo).then(function (img) {
      var e = Math.min(1, 1200 / Math.max(img.width, img.height)), w = Math.round(img.width * e), h = Math.round(img.height * e), c = el("canvas", { width: w, height: h }), t = c.getContext("2d");
      t.fillStyle = "#fff"; t.fillRect(0, 0, w, h); t.drawImage(img, 0, 0, w, h);
      return new Promise(function (ok) { c.toBlob(ok, "image/jpeg", 0.8); });
    });
  }
  A.telaSugestoes = function (r, ctx) {
    carregando(r); var refazer = function () { A.telaSugestoes(r, ctx); };
    Promise.all([rpc("academia_sugestoes_de_exercicio", { p_academia_id: ctx.academiaId }), A.catalogo()]).then(function (x) {
      limpar(r); r.appendChild(el("h2", { classe: "aa-titulo", texto: "Sugerir exercício" }));
      r.appendChild(el("p", { classe: "aa-nota", texto: "Falta no app um exercício ou aparelho que a academia tem? Respondemos em até 24 horas. Se for aprovado, ele entra em até 7 dias, para todos os alunos do Fera Fit." }));
      var nome = campo("Nome do exercício", { maxlength: 120, placeholder: "Ex.: Remada articulada", autocomplete: "off" }), aparelho = campo("Nome do aparelho", { maxlength: 120, placeholder: "Ex.: Remada articulada com anilhas", autocomplete: "off" });
      var foto = campo("Imagem (foto da academia ou da internet)", { type: "file", accept: "image/*" }, "Serve só para a nossa análise e não aparece no app. Evite fotos com pessoas."), previa = el("img", { classe: "aa-previa", alt: "Imagem escolhida", hidden: true }), abrir = botao("Enviar arquivo de imagem", function () { foto.entrada.click(); }), obs = campo("Como se faz (opcional)", { tag: "textarea", rows: 2, maxlength: 500 });
      foto.entrada.hidden = true; foto.insertBefore(previa, foto.entrada); foto.insertBefore(abrir, foto.entrada);
      foto.entrada.addEventListener("change", function () {
        var f = foto.entrada.files[0]; global.URL.revokeObjectURL(previa.src); previa.hidden = !f;
        if (f) { previa.src = global.URL.createObjectURL(f); } abrir.textContent = f ? "Trocar arquivo de imagem" : "Enviar arquivo de imagem";
      });
      var parecidos = el("p", { classe: "aa-nota", role: "status" });
      nome.entrada.addEventListener("input", function () {
        var p = semAcento(nome.entrada.value).split(/\s+/).filter(function (t) { return t.length > 2; });
        var achados = p.length ? x[1].lista.filter(function (e) { return p.every(function (t) { return semAcento(e.nome + " " + e.busca).indexOf(t) >= 0; }); }).slice(0, 4) : [];
        parecidos.textContent = achados.length ? "Já temos parecidos: " + achados.map(function (e) { return e.nome; }).join(", ") + ". Se não for nenhum destes, continue." : "";
      });
      r.appendChild(el("section", { classe: "aa-quadro" }, [nome, parecidos, aparelho, foto, obs, el("div", { classe: "aa-acoes" }, [botao("Enviar pedido", function (ev) {
        executar(ev.currentTarget, function () {
          var arquivo = foto.entrada.files[0], destino = ctx.academiaId + "/" + global.crypto.randomUUID() + ".jpg";
          if (nome.entrada.value.trim().length < 3 || aparelho.entrada.value.trim().length < 2) { return Promise.reject(new Error(FRASES.sugestao_incompleta)); }
          if (!arquivo) { return Promise.reject(new Error(FRASES.sugestao_sem_foto)); }
          return reduzirImagem(arquivo).then(function (b) { return cliente.storage.from(IMAGENS).upload(destino, b, { contentType: "image/jpeg" }); }).then(function (u) { if (u.error) { throw u.error; } }).catch(function () { throw new Error("Não deu para enviar esta imagem. Tente outra."); })
            .then(function () { return rpc("academia_sugerir_exercicio", { p_academia_id: ctx.academiaId, p_nome: nome.entrada.value, p_aparelho: aparelho.entrada.value, p_foto: destino, p_observacao: obs.entrada.value }); }).then(refazer);
        });
      }, "pri")])]));
      r.appendChild(el("section", { classe: "aa-quadro" }, [el("h3", { texto: "Pedidos da academia" })].concat(x[0].length ? x[0].map(function (s) {
        var t = situacaoSugestao(s), quadro = el("div", { classe: "aa-foto", "aria-hidden": "true" });
        cliente.storage.from(IMAGENS).createSignedUrl(s.foto, 3600).then(function (u) { if (!u.error) { quadro.replaceWith(el("img", { classe: "aa-foto", src: u.data.signedUrl, alt: "Imagem de " + s.nome })); } }, function () {});
        return el("div", { classe: "aa-pessoa" }, [quadro, el("div", {}, [s.nome, el("small", { texto: s.aparelho }), el("small", { texto: t[2] }), s.resposta ? el("small", { texto: "Resposta: " + s.resposta }) : null]), el("span", { classe: "aa-selo " + t[1], texto: t[0] })]);
      }) : [el("p", { classe: "aa-nota", texto: "Nenhum pedido ainda." })])));
    }).catch(function (e) { falhou(r, e); });
  };

  // ===== Número dos aparelhos (só o Master mexe) =====
  // O número é do aparelho, por unidade: um aparelho serve a vários exercícios, e dois aparelhos iguais têm cada um o seu número.
  A.telaAparelhos = function (r, ctx) {
    carregando(r);
    var refazer = function () { return A.telaAparelhos(r, ctx); };
    return Promise.all([rpc("aparelhos_da_academia", { p_academia_id: ctx.academiaId }), rpc("minha_rede"), A.catalogo()]).then(function (x) {
      var aparelhos = x[0], unidades = x[1].filter(function (u) { return u.academia_id === ctx.academiaId; }), cat = x[2], varias = unidades.length > 1;
      function nomes(a) { return a.exercicios.map(function (s) { return cat.porSrc[s] ? cat.porSrc[s].nome : s; }); }
      limpar(r);
      r.appendChild(el("div", { classe: "aa-topo" }, [el("h2", { texto: "Número dos aparelhos" }), botao("Numerar aparelho", function () { abrir({ exercicios: [] }); }, "pri")]));
      r.appendChild(el("p", { classe: "aa-nota", texto: "Use o número que está colado no aparelho. Um aparelho pode servir a vários exercícios. Quem monta ou confere o treino na academia vê o número ao lado do exercício." }));
      if (!aparelhos.length) { r.appendChild(el("p", { classe: "aa-nota", texto: "Nenhum aparelho numerado ainda." })); return; }
      var busca = campo("Procurar", { type: "search", autocomplete: "off", placeholder: "Número, aparelho ou exercício" }), lista = el("div", { "aria-live": "polite" });
      r.appendChild(busca); r.appendChild(lista);
      function desenhar() {
        var t = semAcento(busca.entrada.value), so = /^\d+[a-z]?$/.test(t);
        lista.innerHTML = "";
        var achados = aparelhos.filter(function (a) { return !t || (so && a.numero.toLowerCase().indexOf(t) === 0) || semAcento([a.nome].concat(nomes(a)).join(" ")).indexOf(t) >= 0; });
        if (!achados.length) { lista.appendChild(el("p", { classe: "aa-nota", texto: "Nenhum aparelho encontrado." })); }
        unidades.forEach(function (u) {
          var daqui = achados.filter(function (a) { return a.unidade_id === u.unidade_id; }); if (!daqui.length) { return; }
          if (varias) { lista.appendChild(el("div", { classe: "aa-dia", texto: u.unidade_nome })); }
          lista.appendChild(el("div", { classe: "ff-cartao" }, daqui.map(function (a) {
            return el("button", { type: "button", classe: "aa-linha", onclick: function () { abrir(a); } }, [el("span", { classe: "aa-numero", texto: a.numero }), el("span", { classe: "aa-cresce" }, [a.nome, el("small", { texto: nomes(a).join(", ") })]), el("span", { classe: "aa-selo", texto: "Editar" })]);
          })));
        });
      }
      busca.entrada.addEventListener("input", desenhar); desenhar();

      function abrir(a) {
        var marcados = a.exercicios.slice(), grupos = [];
        limpar(r);
        r.appendChild(el("div", { classe: "aa-topo" }, [el("h2", { texto: a.id ? "Aparelho " + a.numero : "Numerar aparelho" }), botao("Voltar sem salvar", refazer)]));
        var numero = campo("Número", { valor: a.numero, maxlength: 5, autocomplete: "off", placeholder: "Ex.: 24" }), nome = campo("Nome do aparelho", { valor: a.nome, maxlength: 60, autocomplete: "off", placeholder: "Ex.: Leg Press 45" });
        var unidade = varias ? campo("Unidade", { tag: "select", disabled: !!a.id, opcoes: unidades.map(function (u) { return [u.unidade_id, u.unidade_nome]; }), valor: a.unidade_id || unidades[0].unidade_id }) : null;
        cat.lista.forEach(function (e) { if (grupos.indexOf(e.grupo) < 0) { grupos.push(e.grupo); } });
        var procura = campo("Exercícios feitos neste aparelho", { type: "search", autocomplete: "off", placeholder: "Nome do exercício" }), grupo = campo("Músculo", { tag: "select", opcoes: [["", "Todos"]].concat(grupos.sort().map(function (g) { return [g, g]; })) });
        var resumo = el("p", { classe: "aa-nota", role: "status" }), resultado = el("div", { classe: "aa-catalogo" });
        r.appendChild(el("div", { classe: "aa-grade" }, [numero, nome, unidade])); r.appendChild(el("div", { classe: "aa-grade" }, [procura, grupo])); r.appendChild(resumo); r.appendChild(resultado);
        function contar() { resumo.textContent = marcados.length ? "Marcados: " + nomes({ exercicios: marcados }).join(", ") + "." : "Nenhum exercício marcado."; }
        function procurar() {
          var t = semAcento(procura.entrada.value), g = grupo.entrada.value; resultado.innerHTML = "";
          cat.lista.filter(function (e) { return (!t || semAcento(e.nome + " " + e.busca).indexOf(t) >= 0) && (!g || e.grupo === g); }).sort(function (p, q) { return (a.exercicios.indexOf(q.src) >= 0) - (a.exercicios.indexOf(p.src) >= 0); }).forEach(function (e) {
            var tem = marcados.indexOf(e.src) >= 0, selo = el("span", { classe: "aa-selo" + (tem ? " atencao" : ""), texto: tem ? "Marcado" : "Marcar" });
            var b = el("button", { type: "button", classe: "aa-linha", "aria-pressed": String(tem), onclick: function () {
              var i = marcados.indexOf(e.src), liga = i < 0; if (liga) { marcados.push(e.src); if (!nome.entrada.value.trim()) { nome.entrada.value = e.nome.slice(0, 60); } } else { marcados.splice(i, 1); }
              b.setAttribute("aria-pressed", String(liga)); selo.className = "aa-selo" + (liga ? " atencao" : ""); selo.textContent = liga ? "Marcado" : "Marcar"; contar();
            } }, [el("span", { classe: "aa-ex", style: "border:none;padding:0" }, [el("img", { src: e.capa, alt: "", loading: "lazy" }), el("span", {}, [e.nome, el("small", { texto: e.grupo })])]), selo]);
            resultado.appendChild(b);
          });
        }
        procura.entrada.addEventListener("input", procurar); grupo.entrada.addEventListener("change", procurar); procurar(); contar();
        function salvar(depois) {
          return function (ev) { executar(ev.currentTarget, function () {
            return rpc("salvar_aparelho", { p_unidade_id: unidade ? unidade.entrada.value : unidades[0].unidade_id, p_id: a.id || null, p_numero: numero.entrada.value, p_nome: nome.entrada.value, p_exercicios: marcados }).then(depois);
          }); };
        }
        r.appendChild(el("div", { classe: "aa-acoes" }, [botao("Salvar", salvar(refazer), "pri"),
          botao("Salvar e numerar outro igual", salvar(function () { abrir({ nome: nome.entrada.value.trim(), unidade_id: unidade ? unidade.entrada.value : null, exercicios: marcados }); r.scrollIntoView(); })),
          a.id ? botao("Apagar número", function (ev) { var b = ev.currentTarget; if (!b.dataset.certeza) { b.dataset.certeza = "1"; b.textContent = "Tem certeza?"; return; } executar(b, function () { return rpc("remover_aparelho", { p_id: a.id }).then(refazer); }); }, "perigo") : null]));
        numero.entrada.focus();
      }
    }).catch(function (e) { falhou(r, e); });
  };

  // ===== Foto da equipe =====
  var FOTOS = "foto-equipe-academia";
  A.verFoto = function (id) { return cliente.storage.from(FOTOS).createSignedUrl(id + ".jpg", 3600).then(function (x) { return x.error ? null : x.data.signedUrl; }, function () { return null; }); };
  A.apagarFoto = function (id) { return cliente.storage.from(FOTOS).remove([id + ".jpg"]).then(function () {}, function () {}); };
  A.enviarFoto = function (id, arquivo) {
    return global.createImageBitmap(arquivo).then(function (img) {
      var l = Math.min(img.width, img.height), c = el("canvas", { width: 512, height: 512 }); c.getContext("2d").drawImage(img, (img.width - l) / 2, (img.height - l) / 2, l, l, 0, 0, 512, 512);
      return new Promise(function (ok) { c.toBlob(ok, "image/jpeg", 0.85); });
    }).then(function (b) { return cliente.storage.from(FOTOS).upload(id + ".jpg", b, { contentType: "image/jpeg", upsert: true }); }).then(function (x) { if (x.error) { throw new Error("A foto não foi enviada. Tente outra."); } }, function () { throw new Error("Não deu para abrir esta foto. Tente outra."); });
  };

  A.campo = campo; A.botao = botao; A.limpar = limpar; A.executar = executar; A.falhou = falhou; A.erroDe = erroDe;
  global.AcademiaAcessos = A;

  // celular: o botão "Menu" abre e fecha o menu; escolher um item fecha
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-abre-menu]"), item = e.target.closest(".ff-menu .ff-menu-item");
    if (!b && !item) { return; }
    var m = (b || item).closest(".ff-menu"), abre = !!b && !m.classList.contains("aberto");
    m.classList.toggle("aberto", abre);
    var bt = m.querySelector("[data-abre-menu]"); if (bt) { bt.setAttribute("aria-expanded", String(abre)); bt.textContent = abre ? "Fechar" : "Menu"; }
  });
})(window);
