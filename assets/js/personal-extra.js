// =============================================================
// Fera Fit -- Painel do PERSONAL no site: o que entrou no Modo Personal do app (22/12) e faltava aqui.
//  1) Interessados: quem tocou em "Entrar em contato" na busca do app (tabela interessados_personal, 075/102).
//  2) "Receber contato de alunos novos": liga/desliga (rpc ligar_contato_personal, 102). Mesmo texto do app.
//  3) Agenda de aulas: alunos do dia por horário (fichas_aluno_parceiro.dias_treino.horarios/local, igual ao app).
// Mesmas tabelas e funções do app (src/store/buscaPersonal.js, src/store/supabase.js); nada de banco novo.
// Só chave publishable; a RLS restringe cada personal às próprias linhas.
// Erro do servidor nunca vai cru para a tela.
// =============================================================
(function (global) {
  "use strict";

  var SUPABASE_URL = "https://jgzbxouzqtwfjapnfooj.supabase.co";
  var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_vKEyW3okSfWu_RtxR-vbuw_Vl711Dy_";
  var DIAS = [["seg", "Seg"], ["ter", "Ter"], ["qua", "Qua"], ["qui", "Qui"], ["sex", "Sex"], ["sab", "Sáb"], ["dom", "Dom"]];
  var POR_GETDAY = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];

  function cliente() {
    if (cliente._i) { return cliente._i; }
    if (!global.supabase || typeof global.supabase.createClient !== "function") { throw new Error("supabase.js não carregado"); }
    cliente._i = global.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    return cliente._i;
  }
  global.PersonalExtraTestes_definirCliente = function (c) { cliente._i = c; };

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function primeiroNome(n) { return String(n || "").trim().split(/\s+/)[0] || ""; }
  function soDigitos(t) { return String(t || "").replace(/\D/g, ""); }
  // 55 também é DDD (oeste do RS): só é código do país com 12 ou 13 dígitos (igual ao app, resumoAluno.js).
  function linkWhatsapp(tel, texto) {
    var n = soDigitos(tel);
    if (n.length < 10) { return null; }
    var num = n.length >= 12 && n.indexOf("55") === 0 ? n : "55" + n;
    return "https://wa.me/" + num + (texto ? "?text=" + encodeURIComponent(texto) : "");
  }

  // ---------- regras puras (mesmas do app) ----------
  var R = {};
  R.interessadosEmAberto = function (lista) {
    return (lista || []).filter(function (i) { return !i.recusado_em && !i.arquivado_em && !i.convertido_em; });
  };
  R.mensagemAoInteressado = function (nome) {
    var n = primeiroNome(nome);
    return (n ? "Oi, " + n + "!" : "Oi!") + " Vi que você quer treinar comigo. Vamos conversar?";
  };
  R.normalizarHorario = function (txt) {
    var d = soDigitos(txt);
    if (!d) { return ""; }
    var h, m;
    if (d.length <= 2) { h = parseInt(d, 10); m = 0; } else { h = parseInt(d.slice(0, d.length - 2), 10); m = parseInt(d.slice(-2), 10); }
    if (!(h >= 0 && h <= 23 && m >= 0 && m <= 59)) { return ""; }
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  };
  R.lerAgenda = function (dt) {
    var d = dt && typeof dt === "object" ? dt : {};
    var pres = DIAS.map(function (x) { return x[0]; }).filter(function (c) { return Array.isArray(d.presencialComPersonal) && d.presencialComPersonal.indexOf(c) !== -1; });
    var h = d.horarios && typeof d.horarios === "object" ? d.horarios : {};
    var horarios = {};
    pres.forEach(function (c) { var v = R.normalizarHorario(h[c]); if (v) { horarios[c] = v; } });
    return { presencial: pres, horarios: horarios, local: typeof d.local === "string" ? d.local.trim() : "" };
  };
  R.aulasDoDia = function (fichas, data) {
    var c = POR_GETDAY[new Date(data).getDay()];
    var out = [];
    (fichas || []).forEach(function (f) {
      var a = R.lerAgenda(f && f.dias_treino);
      if (a.presencial.indexOf(c) === -1) { return; }
      out.push({ fichaId: f.id, alunoId: f.aluno_user_id || null, nome: f.nome || "Aluno", horario: a.horarios[c] || "", local: a.local });
    });
    return out.sort(function (x, y) {
      if (x.horario && y.horario && x.horario !== y.horario) { return x.horario < y.horario ? -1 : 1; }
      if (!!x.horario !== !!y.horario) { return x.horario ? -1 : 1; }
      return String(x.nome).localeCompare(String(y.nome), "pt-BR");
    });
  };
  R.proximosDias = function (hoje, n) {
    var out = [];
    for (var i = 0; i < (n || 7); i++) {
      var d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + i);
      var chave = POR_GETDAY[d.getDay()];
      var rot = i === 0 ? "Hoje" : DIAS.filter(function (x) { return x[0] === chave; })[0][1];
      out.push({ data: d, chave: chave, rotulo: rot, numero: d.getDate() });
    }
    return out;
  };

  // ---------- dados ----------
  function falha(onde, error) {
    try { console.warn("[personal-extra] " + onde + " falhou:", error && error.message ? error.message : String(error)); } catch (e) { /* sem console */ }
    return { ok: false, error: "falha_servidor" };
  }
  var D = {};
  D.meusInteressados = function () {
    return cliente().from("interessados_personal")
      .select("id, nome, whatsapp, criado_em, visto_em, recusado_em, arquivado_em, convertido_em")
      .order("criado_em", { ascending: false })
      .then(function (r) { return r.error ? falha("meusInteressados", r.error) : { ok: true, interessados: r.data || [] }; });
  };
  D.responderInteressado = function (id, acao) {
    return cliente().rpc("responder_interessado", { p_id: id, p_acao: acao })
      .then(function (r) { return r.error ? falha("responderInteressado", r.error) : { ok: true }; });
  };
  D.meuContatoLigado = function () {
    var sb = cliente();
    return sb.auth.getUser().then(function (u) {
      var user = u && u.data && u.data.user;
      if (!user) { return { ok: false, error: "sem_sessao" }; }
      return sb.from("personais").select("recebe_contato").eq("user_id", user.id).single()
        .then(function (r) { return r.error ? falha("meuContatoLigado", r.error) : { ok: true, ligado: !!r.data.recebe_contato }; });
    });
  };
  D.ligarContato = function (ligado) {
    return cliente().rpc("ligar_contato_personal", { p_ligado: !!ligado })
      .then(function (r) { return r.error ? falha("ligarContato", r.error) : { ok: true }; });
  };
  D.fichasDaAgenda = function (personalId) {
    return cliente().from("fichas_aluno_parceiro").select("id, nome, aluno_user_id, dias_treino, telefone")
      .eq("personal_id", personalId).is("desvinculada_em", null).order("nome")
      .then(function (r) { return r.error ? falha("fichasDaAgenda", r.error) : { ok: true, fichas: r.data || [] }; });
  };

  // ---------- telas ----------
  var BTN = "border-radius:8px;padding:9px 16px;cursor:pointer;font-family:inherit;font-size:0.86rem;font-weight:700;";
  var BTN_PRI = "background:var(--laranja);color:#140C06;border:none;" + BTN;
  var BTN_SEC = "background:none;color:var(--texto);border:1px solid var(--card-border);" + BTN;
  var CARTAO = "background:var(--card);border:1px solid var(--card-border);border-radius:12px;padding:14px;margin-bottom:10px;";

  var T = {};

  T.renderInteressados = function (alvo) {
    alvo.innerHTML = '<h2 style="font-size:1.05rem;font-weight:800;margin:0 0 4px;">Interessados</h2>' +
      '<p style="color:var(--texto-secundario);font-size:0.86rem;margin:0 0 14px;">Quem tocou em "Entrar em contato" na busca do app. A mensagem da pessoa chega no seu WhatsApp.</p>' +
      '<p id="int-erro" style="display:none;color:#c0392b;font-size:0.85rem;margin:0 0 10px;"></p>' +
      '<div id="int-lista"><p style="color:var(--texto-secundario);">Carregando…</p></div>';
    var lista = alvo.querySelector("#int-lista");
    var erro = alvo.querySelector("#int-erro");
    function mostrarErro(t) { erro.textContent = t || ""; erro.style.display = t ? "block" : "none"; }
    D.meusInteressados().then(function (r) {
      if (!r.ok) { lista.innerHTML = ""; mostrarErro("Não foi possível carregar agora. Confira a internet e tente de novo."); return; }
      var abertos = R.interessadosEmAberto(r.interessados);
      if (!abertos.length) {
        lista.innerHTML = '<p style="color:var(--texto-secundario);">Ninguém entrou em contato ainda. Preencha a cidade no seu perfil: é por ela que o aluno filtra.</p>';
        return;
      }
      lista.innerHTML = "";
      abertos.forEach(function (i) {
        var c = document.createElement("div");
        c.style.cssText = CARTAO;
        var data = i.criado_em ? new Date(i.criado_em).toLocaleDateString("pt-BR") : "";
        c.innerHTML = '<strong style="display:block;">' + esc(i.nome) + '</strong>' +
          '<span style="color:var(--texto-secundario);font-size:0.78rem;">Entrou em contato em ' + esc(data) + '</span>' +
          '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;"></div>';
        var linha = c.lastChild;
        var link = linkWhatsapp(i.whatsapp, R.mensagemAoInteressado(i.nome));
        if (link) {
          var a = document.createElement("a");
          a.href = link; a.target = "_blank"; a.rel = "noopener";
          a.textContent = "WhatsApp";
          a.style.cssText = BTN_PRI + "text-decoration:none;display:inline-block;";
          a.addEventListener("click", function () { if (!i.visto_em) { D.responderInteressado(i.id, "visto"); } });
          linha.appendChild(a);
        }
        var b = document.createElement("button");
        b.type = "button"; b.textContent = "Dispensar"; b.style.cssText = BTN_SEC;
        b.addEventListener("click", function () {
          b.disabled = true;
          D.responderInteressado(i.id, "recusar").then(function (x) {
            if (x.ok) { c.parentNode && c.parentNode.removeChild(c); if (!lista.children.length) { T.renderInteressados(alvo); } }
            else { b.disabled = false; mostrarErro("Não foi possível dispensar agora. Tente de novo."); }
          });
        });
        linha.appendChild(b);
        lista.appendChild(c);
      });
    });
  };

  // Liga/desliga do contato. Vale na hora do clique (como no app, sem "Salvar").
  T.renderContato = function (alvo) {
    alvo.innerHTML = '<div style="' + CARTAO + 'margin-top:16px;">' +
      '<label style="display:flex;align-items:center;gap:10px;cursor:pointer;">' +
      '<input type="checkbox" id="pc-contato" disabled style="width:20px;height:20px;">' +
      '<strong>Receber contato de alunos novos</strong></label>' +
      '<p id="pc-contato-nota" style="color:var(--texto-secundario);font-size:0.84rem;margin:8px 0 0;">Carregando…</p></div>';
    var cx = alvo.querySelector("#pc-contato");
    var nota = alvo.querySelector("#pc-contato-nota");
    function texto(lig) {
      return lig ? "Quem acha você na busca do app pode chamar no seu WhatsApp. Sem horário vago? Desligue."
        : 'Desligado. Na busca, seu perfil aparece com "Sem horários no momento".';
    }
    D.meuContatoLigado().then(function (r) {
      if (!r.ok) { nota.textContent = "Não foi possível carregar agora. Confira a internet e tente de novo."; return; }
      cx.checked = r.ligado; cx.disabled = false; nota.textContent = texto(r.ligado);
    });
    cx.addEventListener("change", function () {
      var valor = cx.checked;
      cx.disabled = true;
      D.ligarContato(valor).then(function (r) {
        cx.disabled = false;
        if (r.ok) { nota.textContent = texto(valor); }
        else { cx.checked = !valor; nota.textContent = "Não foi possível salvar agora. Confira a internet e tente de novo."; }
      });
    });
  };

  // Agenda: 7 dias a partir de hoje e os alunos de cada dia por horário. Clique no aluno abre a ficha.
  T.renderAgenda = function (alvo, personalId, abrirAluno) {
    var indice = 0;
    var fichas = [];
    alvo.innerHTML = '<h2 style="font-size:1.05rem;font-weight:800;margin:0 0 4px;">Agenda de aulas</h2>' +
      '<p style="color:var(--texto-secundario);font-size:0.86rem;margin:0 0 12px;">Dias, horário e academia vêm da ficha de cada aluno (campo "Dias de treino"), os mesmos do app.</p>' +
      '<div id="ag-dias" style="display:flex;gap:8px;overflow-x:auto;margin-bottom:14px;"></div>' +
      '<div id="ag-lista"><p style="color:var(--texto-secundario);">Carregando…</p></div>';
    var diasEl = alvo.querySelector("#ag-dias");
    var listaEl = alvo.querySelector("#ag-lista");
    var dias = R.proximosDias(new Date(), 7);
    function desenhar() {
      diasEl.innerHTML = "";
      dias.forEach(function (d, i) {
        var n = R.aulasDoDia(fichas, d.data).length;
        var b = document.createElement("button");
        b.type = "button";
        var on = i === indice;
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.style.cssText = "min-width:70px;border-radius:12px;padding:8px 6px;cursor:pointer;font-family:inherit;text-align:center;" +
          (on ? "background:var(--laranja);color:#140C06;border:1px solid var(--laranja);" : "background:var(--card);color:var(--texto);border:1px solid var(--card-border);");
        b.innerHTML = '<div style="font-size:0.74rem;font-weight:700;">' + esc(d.rotulo) + '</div><div style="font-size:1.2rem;font-weight:800;">' + d.numero +
          '</div><div style="font-size:0.72rem;">' + n + (n === 1 ? " aluno" : " alunos") + "</div>";
        b.addEventListener("click", function () { indice = i; desenhar(); });
        diasEl.appendChild(b);
      });
      var dia = dias[indice];
      var aulas = R.aulasDoDia(fichas, dia.data);
      listaEl.innerHTML = "";
      if (!aulas.length) {
        listaEl.innerHTML = '<div style="' + CARTAO + '"><strong>Nenhum aluno marcado para ' + (indice === 0 ? "hoje" : esc(dia.rotulo.toLowerCase()) + ", dia " + dia.numero) +
          '.</strong><p style="color:var(--texto-secundario);font-size:0.84rem;margin:6px 0 0;">Marque os dias presenciais, o horário e a academia na ficha de cada aluno (editar aluno, "Dias de treino").</p></div>';
        return;
      }
      aulas.forEach(function (a) {
        var c = document.createElement("button");
        c.type = "button";
        c.style.cssText = CARTAO + "display:flex;align-items:center;gap:14px;width:100%;cursor:pointer;font-family:inherit;color:var(--texto);text-align:left;";
        c.innerHTML = '<span style="font-size:1.2rem;font-weight:800;min-width:64px;color:' + (a.horario ? "var(--laranja)" : "var(--texto-secundario)") + ';">' + esc(a.horario || "--:--") +
          '</span><span style="flex:1;"><strong style="display:block;">' + esc(a.nome) + '</strong><span style="color:var(--texto-secundario);font-size:0.82rem;">' +
          esc(a.local || "Academia não informada") + "</span></span>";
        c.addEventListener("click", function () { if (abrirAluno) { abrirAluno(a); } });
        listaEl.appendChild(c);
      });
    }
    D.fichasDaAgenda(personalId).then(function (r) {
      if (!r.ok) { listaEl.innerHTML = '<p style="color:#c0392b;font-size:0.85rem;">Não foi possível carregar a agenda. Confira a internet e tente de novo.</p>'; return; }
      fichas = r.fichas;
      desenhar();
    });
  };


  // ---------- questionário de saúde (D457/D458) -- mesma leitura e mesmo texto do app (questionarioSaude.js) ----------
  // Texto aprovado pelo Murilo em 16/12: não mudar nenhuma palavra sem nova aprovação. NÃO é PAR-Q.
  var Q_BLOCOS = [
    { titulo: "Bloco 1. Seu momento agora", perguntas: [
      { id: "p1", texto: "Você está grávida ou teve bebê nos últimos 6 meses?" },
      { id: "p2", texto: "Você fez alguma cirurgia ou ficou internado nos últimos 3 meses?" }] },
    { titulo: "Bloco 2. O que você sente", perguntas: [
      { id: "p3", texto: "Durante algum esforço, como subir escada, correr ou carregar peso, você já sentiu dor, aperto ou pressão no peito?" },
      { id: "p4", texto: "Nas últimas 4 semanas, teve dor ou aperto no peito mesmo parado, sem fazer esforço?" },
      { id: "p5", texto: "Você já desmaiou ou ficou tonto a ponto de quase cair durante ou logo depois de um esforço?" }] },
    { titulo: "Bloco 3. Diagnósticos", perguntas: [
      { id: "p6", texto: "Você tem pressão alta, mesmo que esteja controlada com remédio?" },
      { id: "p7", texto: "Algum médico já falou que você tem problema no coração, como arritmia, sopro ou infarto?" },
      { id: "p8", texto: "Você tem diabetes ou outra doença que acompanha há tempo, como asma, problema nos rins, epilepsia ou doença na tireoide?" }] },
    { titulo: "Bloco 4. Corpo e remédios", perguntas: [
      { id: "p9", texto: "Hoje você tem alguma dor, lesão ou problema na coluna, em articulação, osso ou músculo que piora quando você se movimenta?" },
      { id: "p10", texto: "Você toma algum remédio todos os dias, receitado por médico?" }] }
  ];
  R.resumoParaPersonal = function (total) { return "Questionário de saúde: " + total + " de 10 respostas \"Sim\"."; };
  R.RECOMENDACAO_PERSONAL = "Recomende avaliação médica antes de iniciar ou progredir a carga. As respostas estão na aba Resumo.";
  R.LINHA_FIXA_PERSONAL = "O Fera Fit não avalia, não libera e não impede o treino de ninguém. O questionário registra o que o aluno informou; a conduta é sua responsabilidade profissional.";
  R.PENDENCIA = "questionário não respondido";
  R.respostasParaPersonal = function (respostas) {
    var r = respostas && typeof respostas === "object" ? respostas : {};
    return Q_BLOCOS.map(function (b) {
      return { titulo: b.titulo, perguntas: b.perguntas.map(function (p) {
        return { id: p.id, texto: p.texto, sim: r[p.id] === true,
          resposta: r[p.id] === true ? "Sim" : r[p.id] === false ? "Não" : p.id === "p1" ? "Não se aplica" : "Não informado" };
      }) };
    });
  };
  R.textoAssinadoEm = function (iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) { return ""; }
    var dd = (d.getDate() < 10 ? "0" : "") + d.getDate(), mm = (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1);
    return "Respondido e assinado em " + dd + "/" + mm + "/" + d.getFullYear() + ".";
  };
  D.triagemDoAluno = function (alunoId) {
    return cliente().rpc("triagem_saude_do_aluno", { p_aluno_id: alunoId })
      .then(function (r) {
        if (r.error) { return falha("triagemDoAluno", r.error); }
        var linha = Array.isArray(r.data) ? r.data[0] : r.data;
        return { ok: true, triagem: linha || null };
      });
  };
  T.renderQuestionario = function (alvo, alunoId) {
    alvo.innerHTML = '<div style="' + CARTAO + 'margin-top:14px;"><p style="color:var(--texto-secundario);margin:0;">Carregando o questionário de saúde…</p></div>';
    D.triagemDoAluno(alunoId).then(function (r) {
      var box = alvo.firstChild;
      if (!r.ok) { box.innerHTML = '<strong>Questionário de saúde</strong><p style="color:var(--texto-secundario);font-size:0.84rem;margin:6px 0 0;">Não foi possível carregar o questionário. Atualize a página.</p>'; return; }
      var t = r.triagem;
      var h = "<strong>" + esc(t ? R.resumoParaPersonal(t.total_sim || 0) : "Questionário de saúde: " + R.PENDENCIA + ".") + "</strong>";
      if (t && t.assinado_em) { h += '<p style="color:var(--texto-secundario);font-size:0.8rem;margin:2px 0 0;">' + esc(R.textoAssinadoEm(t.assinado_em)) + "</p>"; }
      if (t && t.algum_sim) { h += '<p style="font-size:0.86rem;margin:8px 0 0;">' + esc(R.RECOMENDACAO_PERSONAL) + "</p>"; }
      if (t) {
        R.respostasParaPersonal(t.respostas).forEach(function (b) {
          h += '<p style="color:var(--texto-secundario);font-size:0.8rem;font-weight:700;margin:12px 0 4px;">' + esc(b.titulo) + "</p>";
          b.perguntas.forEach(function (p) {
            h += '<div style="padding:5px 0;border-bottom:1px solid var(--card-border);font-size:0.86rem;">' + esc(p.texto) +
              '<div style="' + (p.sim ? "font-weight:800;" : "color:var(--texto-secundario);") + '">' + esc(p.resposta) + "</div></div>";
          });
        });
      }
      h += '<p style="color:var(--texto-secundario);font-size:0.8rem;margin:10px 0 0;">' + esc(R.LINHA_FIXA_PERSONAL) + "</p>";
      box.innerHTML = h;
    });
  };


  // ---------- Perfil editável do personal (D458; mesma função do app: atualizar_meu_perfil_personal, 098) ----------
  var LIMITE_APRESENTACAO = 2000;
  var DDDS = [11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,41,42,43,44,45,46,47,48,49,51,53,54,55,61,62,63,64,65,66,67,68,69,71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,91,92,93,94,95,96,97,98,99];
  // Mesma regra do app (fichaEnxuta.normalizarTelefoneBR / telefoneWhatsappValido).
  function normalizarTelefoneBR(v) {
    var d = soDigitos(v).replace(/^0+/, "");
    if (d.indexOf("55") === 0 && (d.length === 12 || d.length === 13)) { d = d.slice(2); }
    return d;
  }
  R.whatsappValido = function (v) {
    var d = normalizarTelefoneBR(v);
    return d.length === 11 && DDDS.indexOf(parseInt(d.slice(0, 2), 10)) !== -1 && d.charAt(2) === "9";
  };
  R.mascararTelefone = function (v) {
    var d = normalizarTelefoneBR(v).slice(0, 11);
    if (d.length > 10) { return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7); }
    if (d.length > 6) { return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6); }
    if (d.length > 2) { return "(" + d.slice(0, 2) + ") " + d.slice(2); }
    return d.length ? "(" + d : "";
  };
  R.normalizarInstagram = function (v) {
    var t = String(v || "").trim();
    var m = /instagram\.com\/([A-Za-z0-9._]+)/i.exec(t);
    if (m) { t = m[1]; }
    return t.replace(/^@+/, "").trim();
  };
  R.validarPerfil = function (f) {
    if (!String(f.nome || "").trim()) { return { ok: false, erro: "Preencha o nome que o aluno vai ver." }; }
    if (!R.whatsappValido(f.telefone)) { return { ok: false, erro: "O WhatsApp é obrigatório: (DDD) 9XXXX-XXXX, com DDD brasileiro real." }; }
    var ig = R.normalizarInstagram(f.instagram);
    if (ig && !/^[A-Za-z0-9._]{1,30}$/.test(ig)) { return { ok: false, erro: "Instagram inválido. Use só o nome de usuário, sem @." }; }
    if (String(f.apresentacao || "").length > LIMITE_APRESENTACAO) { return { ok: false, erro: "A apresentação passa de " + LIMITE_APRESENTACAO + " caracteres." }; }
    return { ok: true };
  };
  R.mensagemErroPerfil = function (e) {
    e = String(e || "");
    if (/whatsapp_obrigatorio/.test(e)) { return "O WhatsApp é obrigatório: (DDD) 9XXXX-XXXX."; }
    if (/instagram_invalido/.test(e)) { return "Instagram inválido. Use só o nome de usuário, sem @."; }
    if (/nome_obrigatorio/.test(e)) { return "Preencha o nome que o aluno vai ver."; }
    if (/apresentacao_longa/.test(e)) { return "A apresentação passa de " + LIMITE_APRESENTACAO + " caracteres."; }
    if (/texto_longo/.test(e)) { return "Algum campo ficou longo demais. Encurte e tente de novo."; }
    if (/nao_e_personal/.test(e)) { return "Esta conta não é de personal."; }
    return "Não foi possível salvar agora. Tente de novo em instantes.";
  };
  D.meuPerfil = function () {
    var sb = cliente();
    return sb.auth.getUser().then(function (u) {
      var user = u && u.data && u.data.user;
      if (!user) { return { ok: false, error: "sem_sessao" }; }
      return sb.from("personais").select("id, nome_exibicao, telefone, instagram, cidade, bairro, formacao, especializacao, apresentacao")
        .eq("user_id", user.id).maybeSingle().then(function (r) {
          if (r.error || !r.data) { return falha("meuPerfil", r.error || "sem linha"); }
          return { ok: true, perfil: r.data };
        });
    });
  };
  D.salvarPerfil = function (f) {
    return cliente().rpc("atualizar_meu_perfil_personal", {
      p_nome_exibicao: f.nome, p_telefone: f.telefone, p_instagram: f.instagram, p_cidade: f.cidade, p_bairro: f.bairro,
      p_formacao: f.formacao, p_especializacao: f.especializacao, p_apresentacao: f.apresentacao
    }).then(function (r) { return r.error ? { ok: false, error: r.error.message } : { ok: true }; });
  };
  // Foto: bucket privado "foto-perfil-personal", arquivo "{personal_id}.jpg" (igual ao app). Reduz para 800 px em JPEG.
  D.urlFoto = function (personalId) {
    return cliente().storage.from("foto-perfil-personal").createSignedUrl(personalId + ".jpg", 3600)
      .then(function (r) { return r.error ? null : (r.data && r.data.signedUrl) || null; }, function () { return null; });
  };
  D.enviarFoto = function (personalId, arquivo) {
    return new Promise(function (ok) {
      var img = new Image();
      var url = URL.createObjectURL(arquivo);
      img.onload = function () {
        var lado = 800, w = img.width, h = img.height, k = Math.min(1, lado / Math.max(w, h));
        var cv = document.createElement("canvas"); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(function (blob) {
          if (!blob) { ok({ ok: false }); return; }
          cliente().storage.from("foto-perfil-personal").upload(personalId + ".jpg", blob, { contentType: "image/jpeg", upsert: true })
            .then(function (r) { ok(r.error ? falha("enviarFoto", r.error) : { ok: true }); }, function (e) { ok(falha("enviarFoto", e)); });
        }, "image/jpeg", 0.85);
      };
      img.onerror = function () { URL.revokeObjectURL(url); ok({ ok: false }); };
      img.src = url;
    });
  };
  T.renderPerfil = function (alvo, aoSalvar) {
    alvo.innerHTML = '<div style="' + CARTAO + 'margin-top:16px;"><p style="color:var(--texto-secundario);margin:0;">Carregando o perfil…</p></div>';
    D.meuPerfil().then(function (r) {
      var box = alvo.firstChild;
      if (!r.ok) { box.innerHTML = '<p style="color:#c0392b;margin:0;">Não foi possível carregar o perfil. Atualize a página.</p>'; return; }
      var p = r.perfil;
      function campo(id, rot, val, extra) {
        return '<div class="campo"><label for="' + id + '">' + rot + '</label><input id="' + id + '" type="text" value="' + esc(val || "") + '"' + (extra || "") + "></div>";
      }
      box.innerHTML = '<strong style="display:block;margin-bottom:10px;">Perfil que o aluno vê</strong>' +
        '<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;"><span style="width:72px;height:72px;border-radius:50%;background:var(--card-border);overflow:hidden;display:inline-block;flex:none;"><img id="pf-foto" alt="Foto de perfil" style="width:72px;height:72px;object-fit:cover;display:none;"></span>' +
        '<label style="' + BTN_SEC + 'display:inline-block;">Trocar foto<input id="pf-foto-arq" type="file" accept="image/*" style="display:none;"></label></div>' +
        campo("pf-nome", "Nome que o aluno vê", p.nome_exibicao, ' maxlength="80"') +
        campo("pf-telefone", "WhatsApp (obrigatório)", R.mascararTelefone(p.telefone), ' inputmode="tel" maxlength="15" placeholder="(11) 91234-5678"') +
        campo("pf-instagram", "Instagram (só o usuário, sem @)", p.instagram, ' maxlength="60"') +
        campo("pf-cidade", "Cidade (é por ela que o aluno filtra na busca)", p.cidade, ' maxlength="80"') +
        campo("pf-bairro", "Bairro", p.bairro, ' maxlength="80"') +
        campo("pf-formacao", "Formação", p.formacao, ' maxlength="120"') +
        campo("pf-especializacao", "Especialização", p.especializacao, ' maxlength="120"') +
        '<div class="campo"><label for="pf-apresentacao">Apresentação (até ' + LIMITE_APRESENTACAO + ' caracteres)</label><textarea id="pf-apresentacao" rows="5" maxlength="' + LIMITE_APRESENTACAO + '">' + esc(p.apresentacao || "") + "</textarea></div>" +
        '<p id="pf-msg" style="display:none;font-size:0.85rem;margin:0 0 10px;"></p>' +
        '<button type="button" id="pf-salvar" style="' + BTN_PRI + '">Salvar perfil</button>';
      var $ = function (id) { return box.querySelector("#" + id); };
      var msg = $("pf-msg");
      function aviso(t, okk) { msg.textContent = t; msg.style.color = okk ? "var(--laranja)" : "#c0392b"; msg.style.display = t ? "block" : "none"; }
      $("pf-foto").addEventListener("load", function (e) { e.target.style.display = "block"; });
      D.urlFoto(p.id).then(function (u) { if (u) { $("pf-foto").src = u; } });
      $("pf-telefone").addEventListener("input", function (e) { e.target.value = R.mascararTelefone(e.target.value); });
      $("pf-foto-arq").addEventListener("change", function (e) {
        var arq = e.target.files && e.target.files[0];
        if (!arq) { return; }
        aviso("Enviando a foto…", true);
        D.enviarFoto(p.id, arq).then(function (x) {
          if (!x.ok) { aviso("Não foi possível enviar a foto. Tente outra imagem.", false); return; }
          aviso("Foto atualizada.", true);
          D.urlFoto(p.id).then(function (u) { if (u) { $("pf-foto").src = u + "&t=" + Date.now(); } });
        });
      });
      $("pf-salvar").addEventListener("click", function () {
        var f = { nome: $("pf-nome").value.trim(), telefone: R.mascararTelefone($("pf-telefone").value), instagram: R.normalizarInstagram($("pf-instagram").value),
          cidade: $("pf-cidade").value.trim(), bairro: $("pf-bairro").value.trim(), formacao: $("pf-formacao").value.trim(),
          especializacao: $("pf-especializacao").value.trim(), apresentacao: $("pf-apresentacao").value };
        var v = R.validarPerfil(f);
        if (!v.ok) { aviso(v.erro, false); return; }
        var b = $("pf-salvar"); b.disabled = true; aviso("", true);
        D.salvarPerfil(f).then(function (x) {
          b.disabled = false;
          if (!x.ok) { aviso(R.mensagemErroPerfil(x.error), false); return; }
          aviso("Perfil salvo.", true);
          if (aoSalvar) { aoSalvar(f); }
        });
      });
    });
  };


  // ---------- Início: semáforo "entra / não entra no app" (D369; mesmas regras do app, personalInicio.js) ----------
  var ROT_SEM = { urgente: "Urgente", atencao: "Atenção", boas: "Boas notícias" };
  var COR_SEM = { urgente: "#e74c3c", atencao: "#f1c40f", boas: "#2ecc71" };
  R.diasSemEntrar = function (ultima, agora) {
    if (ultima == null) { return null; }
    var d = new Date(ultima); if (isNaN(d.getTime())) { return null; }
    agora = agora || new Date();
    var ini = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
    return Math.max(0, Math.round((ini(agora) - ini(d)) / 86400000));
  };
  R.textoDias = function (n) { return n === 0 ? "hoje" : n === 1 ? "ontem" : "há " + n + " dias"; };
  R.alertaDoAluno = function (a, agora) {
    if (a && (a.ainda_nao_abriu_o_app || a.ultima_sincronizacao == null)) { return { nivel: "atencao", texto: "Ainda não entrou no app" }; }
    var n = R.diasSemEntrar(a && a.ultima_sincronizacao, agora);
    if (n == null) { return null; }
    if (n >= 3) { return { nivel: "urgente", texto: "Não entra no app " + R.textoDias(n) }; }
    if (n >= 2) { return { nivel: "atencao", texto: "Não entra no app " + R.textoDias(n) }; }
    return { nivel: "boas", texto: "Entrou no app " + R.textoDias(n) };
  };
  R.alertasDeHoje = function (alunos, agora) {
    var ORD = { urgente: 0, atencao: 1, boas: 2 };
    return (alunos || []).map(function (a) { var x = R.alertaDoAluno(a, agora); return x ? { aluno: a, nivel: x.nivel, texto: x.texto } : null; })
      .filter(Boolean).sort(function (x, y) { return ORD[x.nivel] - ORD[y.nivel] || String(x.aluno.nome).localeCompare(String(y.aluno.nome), "pt-BR"); });
  };
  // Texto neutro, editável, NUNCA cita o Fera Fit (igual ao app).
  R.mensagemPronta = function (nivel, nome) {
    var n = primeiroNome(nome); var oi = n ? "Oi, " + n + "!" : "Oi!";
    if (nivel === "boas") { return oi + " Vi que você está treinando em dia. Parabéns, continue assim!"; }
    if (nivel === "atencao") { return oi + " Como estão os treinos? Se precisar, ajusto seu treino."; }
    return oi + " Faz alguns dias que não te vejo por aqui. Está tudo bem? Se quiser, ajusto seu treino.";
  };
  T.renderAlertas = function (alvo, vinculados, personalId, abrirAluno) {
    var alertas = R.alertasDeHoje(vinculados, new Date());
    var filtro = null;
    var fones = {};
    alvo.innerHTML = "";
    if (!alertas.length) { return; }
    var tit = document.createElement("h3"); tit.style.cssText = "font-size:0.95rem;font-weight:800;margin:4px 0 8px;"; tit.textContent = "Alunos do app hoje";
    var chips = document.createElement("div"); chips.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;";
    var lista = document.createElement("div");
    alvo.appendChild(tit); alvo.appendChild(chips); alvo.appendChild(lista);
    function contar(n) { return alertas.filter(function (x) { return x.nivel === n; }).length; }
    function desenhar() {
      chips.innerHTML = "";
      ["urgente", "atencao", "boas"].forEach(function (n) {
        var b = document.createElement("button"); b.type = "button";
        var on = filtro === n;
        b.setAttribute("aria-pressed", on ? "true" : "false");
        b.style.cssText = "border-radius:999px;padding:7px 14px;cursor:pointer;font-family:inherit;font-size:0.82rem;font-weight:700;border:1px solid " + COR_SEM[n] + ";" +
          (on ? "background:" + COR_SEM[n] + ";color:#140C06;" : "background:none;color:var(--texto);");
        b.textContent = ROT_SEM[n] + " (" + contar(n) + ")";
        b.addEventListener("click", function () { filtro = filtro === n ? null : n; desenhar(); });
        chips.appendChild(b);
      });
      lista.innerHTML = "";
      alertas.filter(function (x) { return !filtro || x.nivel === filtro; }).forEach(function (x) {
        var c = document.createElement("div");
        c.style.cssText = CARTAO + "display:flex;align-items:center;gap:12px;flex-wrap:wrap;border-left:4px solid " + COR_SEM[x.nivel] + ";";
        c.innerHTML = '<span style="flex:1;min-width:160px;"><strong style="display:block;">' + esc(x.aluno.nome) + '</strong><span style="color:var(--texto-secundario);font-size:0.82rem;">' + esc(x.texto) + "</span></span>";
        var fone = fones[x.aluno.user_id];
        var link = linkWhatsapp(fone, R.mensagemPronta(x.nivel, x.aluno.nome));
        if (link) {
          var a = document.createElement("a"); a.href = link; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Mensagem no WhatsApp";
          a.style.cssText = BTN_PRI + "text-decoration:none;display:inline-block;";
          c.appendChild(a);
        }
        var b = document.createElement("button"); b.type = "button"; b.textContent = "Abrir aluno"; b.style.cssText = BTN_SEC;
        b.addEventListener("click", function () { if (abrirAluno) { abrirAluno(x.aluno); } });
        c.appendChild(b);
        lista.appendChild(c);
      });
    }
    desenhar();
    // WhatsApp do aluno vem da ficha dele (o app faz igual); sem número, fica só "Abrir aluno".
    if (personalId) {
      D.fichasDaAgenda(personalId).then(function (r) {
        if (!r.ok) { return; }
        r.fichas.forEach(function (f) { if (f.aluno_user_id && f.telefone) { fones[f.aluno_user_id] = f.telefone; } });
        desenhar();
      });
    }
  };

  global.PersonalExtra = { regras: R, dados: D, telas: T, linkWhatsapp: linkWhatsapp };
})(typeof window !== "undefined" ? window : globalThis);
