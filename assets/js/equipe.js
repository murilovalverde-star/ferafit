// Fera Fit — /equipe/: convite por e-mail, entrada e painel do Educador Físico e do Auxiliar.
(function () {
  "use strict";
  var A = window.AcademiaAcessos, el = A.el;
  var topo = document.getElementById("eq-topo"), menu = document.getElementById("eq-menu"), tela = document.getElementById("eq-tela"), sair = document.getElementById("eq-sair"), lado = document.getElementById("eq-lado"), fora = document.getElementById("eq-fora");
  // O link do e-mail traz no endereço o tipo (invite, magiclink, recovery) ou o erro. Lido antes de a biblioteca apagar.
  var doLink = new URLSearchParams(location.hash.slice(1)), tipoDoLink = doLink.get("type") || sessionStorage.getItem("eq-tipo"), linkVencido = !!doLink.get("error");
  if (tipoDoLink) { sessionStorage.setItem("eq-tipo", tipoDoLink); }   // recarregar a página não dispensa a senha
  var banco = A.iniciar(true);

  // logado: menu do lado; antes disso (entrar, convite): só a caixa no meio
  function painel(logado) { document.body.classList.toggle("pn-logado", logado); lado.hidden = !logado; fora.hidden = !logado; topo.innerHTML = ""; (logado ? topo : document.getElementById("eq-cab")).appendChild(sair); }
  function titulo(t, nota) { A.limpar(tela); tela.appendChild(el("h1", { classe: "aa-titulo", texto: t })); if (nota) { tela.appendChild(el("p", { classe: "aa-nota", style: "margin-top:8px", texto: nota })); } }
  function acao(texto, fazer) { var d = el("div", { classe: "aa-acoes" }, [A.botao(texto, function (ev) { A.executar(ev.currentTarget, fazer); }, "pri")]); tela.appendChild(d); return d; }
  function recusar(t) { return Promise.reject(new Error(t)); }

  sair.addEventListener("click", function () { sessionStorage.removeItem("eq-tipo"); banco.auth.signOut({ scope: "local" }).then(function () { location.replace("/equipe/"); }); });

  function comecar() {
    banco.auth.getSession().then(function (x) {
      if (location.hash) { history.replaceState(null, "", location.pathname); }
      if (!x.data.session) { entrar(linkVencido); return; }
      sair.style.display = "";
      if (tipoDoLink === "recovery") { novaSenha(); return; }
      abrir();
    });
  }

  function abrir() {
    return Promise.all([A.rpc("meus_convites_de_equipe"), A.rpc("minha_rede")]).then(function (x) {
      var novo = x[0].filter(function (c) { return c.situacao === "convidado"; })[0], espera = x[0].filter(function (c) { return c.situacao === "esperando_master"; })[0], redes = [];
      x[1].forEach(function (u) { if (!redes.some(function (r) { return r.academia_id === u.academia_id; })) { redes.push(u); } });
      var equipe = redes.filter(function (r) { return r.meu_papel === "educador" || r.meu_papel === "auxiliar"; });
      if (novo) { responder(novo); } else if (equipe.length) { trabalhar(equipe, equipe[0]); } else if (espera) { aguardar(espera); }
      else if (redes.length) { painel(false); titulo("Você é o Master", "O painel do Master fica na área do parceiro."); tela.appendChild(el("a", { classe: "aa-btn pri", href: "/parceiro.html", style: "display:inline-block;text-decoration:none", texto: "Ir para a área do parceiro" })); }
      else { painel(false); titulo("Nenhum convite para este e-mail", "Peça ao Master da academia para enviar o convite para o e-mail com que você entrou."); }
    }).catch(function (e) { painel(false); A.falhou(tela, e, abrir); });
  }

  // ---- entrar
  function entrar(venceu) {
    painel(false); titulo("Equipe da academia", venceu ? null : "Entre com o e-mail que recebeu o convite.");
    if (venceu) { tela.appendChild(el("p", { classe: "aa-erro", role: "alert", texto: "Este link venceu ou já foi usado. Se você já criou a senha, entre aqui. Se não, peça outro convite ao Master." })); }
    var email = A.campo("E-mail", { type: "email", autocomplete: "username" }), senha = A.campo("Senha", { type: "password", autocomplete: "current-password" });
    tela.appendChild(email); tela.appendChild(senha); VerSenha(senha.entrada);
    var d = acao("Entrar", function () {
      return banco.auth.signInWithPassword({ email: email.entrada.value.trim(), password: senha.entrada.value }).then(function (x) { if (x.error) { return recusar(x.error.status === 400 ? "E-mail ou senha incorretos." : "Não deu para entrar agora. Tente de novo."); } sair.style.display = ""; return abrir(); });
    });
    d.appendChild(A.botao("Esqueci a senha", function (ev) {
      var b = ev.currentTarget; A.executar(b, function () {
        if (!email.entrada.value.trim()) { return recusar("Digite o seu e-mail primeiro."); }
        return banco.auth.resetPasswordForEmail(email.entrada.value.trim(), { redirectTo: "https://ferafit.app.br/equipe/" }).then(function (x) { if (x.error) { return recusar("Não deu para enviar agora. Tente em um minuto."); } titulo("Confira o seu e-mail", "Se houver uma conta com este e-mail, o link para criar outra senha chega em instantes."); });
      });
    }));
  }

  function salvarSenha(s1, s2) {
    if (s1.length < 8) { return recusar("A senha precisa de pelo menos 8 caracteres."); }
    if (s1 !== s2) { return recusar("As duas senhas estão diferentes."); }
    return banco.auth.updateUser({ password: s1 }).then(function (x) {
      var e = x.error;
      if (!e || e.code === "same_password") {   // tira da conta quem tenha entrado antes com outra senha
        return banco.auth.signOut({ scope: "others" }).then(function (r) {
          if (r.error) { return recusar("A senha foi salva, mas não deu para sair dos outros aparelhos. Toque de novo."); }
          tipoDoLink = null; sessionStorage.removeItem("eq-tipo");
        });
      }
      var motivos = e.reasons || [];
      if (e.code === "weak_password") { return recusar(motivos.indexOf("pwned") >= 0 ? "Essa senha já apareceu em vazamentos de dados na internet. Escolha outra. Uma frase com 3 ou 4 palavras funciona bem." : "Escolha uma senha mais forte, com letras e números."); }
      return recusar("Não deu para salvar a senha agora. Tente de novo.");
    });
  }
  function novaSenha() {
    painel(false); titulo("Criar outra senha");
    var s1 = A.campo("Nova senha", { type: "password", autocomplete: "new-password" }), s2 = A.campo("Repita a senha", { type: "password", autocomplete: "new-password" }); tela.appendChild(s1); tela.appendChild(s2); VerSenha(s1.entrada); VerSenha(s2.entrada);
    acao("Salvar senha", function () { return salvarSenha(s1.entrada.value, s2.entrada.value).then(abrir); });
  }

  // ---- responder o convite
  function responder(c) {
    var obrigatoria = tipoDoLink === "invite";
    painel(false); titulo("Convite de " + c.academia, "Você foi convidado como " + A.NOMES[c.papel] + ", unidade " + c.unidade + ". Preencha os seus dados. Depois disso, o Master da academia confirma o seu acesso.");
    banco.auth.getUser().then(function (x) { if (x.data && x.data.user) { tela.insertBefore(el("p", { classe: "aa-nota", texto: "Você entrou como " + x.data.user.email + ". Não é o seu e-mail? Toque em Sair." }), tela.children[2] || null); } });
    var nome = A.campo("Seu nome completo", { autocomplete: "name", maxlength: 80 }), zap = A.campo("WhatsApp com DDD", { type: "tel", autocomplete: "tel", placeholder: "(11) 98888-7777" }), cref = c.papel === "educador" ? A.campo("CREF", { placeholder: "123456-G/SP", autocomplete: "off" }) : null;
    var foto = A.campo("Sua foto", { type: "file", accept: "image/*" }, "Só você e o Master da academia veem.");
    var s1 = A.campo(obrigatoria ? "Crie uma senha" : "Senha", { type: "password", autocomplete: "new-password" }, obrigatoria ? "Pelo menos 8 caracteres." : "Já tem senha no Fera Fit? Deixe em branco para manter a sua. Se nunca criou uma, crie agora."), s2 = A.campo("Repita a senha", { type: "password", autocomplete: "new-password" });
    [nome, zap, cref, foto, s1, s2].forEach(function (x) { if (x) { tela.appendChild(x); } }); VerSenha(s1.entrada); VerSenha(s2.entrada);
    acao("Aceitar o convite", function () {
      var arquivo = foto.entrada.files[0];
      if (nome.entrada.value.trim().length < 2) { return recusar("Digite o seu nome."); }
      if (!/^\d{10,13}$/.test(zap.entrada.value.replace(/\D/g, ""))) { return recusar("Digite o WhatsApp com DDD."); }
      if (cref && !/^\d{6}-[GP]\/[A-Z]{2}$/.test(cref.entrada.value.replace(/\s/g, "").toUpperCase())) { return recusar("Digite o CREF neste formato: 123456-G/SP."); }
      if (!arquivo) { return recusar("Escolha a sua foto."); }
      var senha = obrigatoria || s1.entrada.value || s2.entrada.value ? salvarSenha(s1.entrada.value, s2.entrada.value) : Promise.resolve();
      return senha.then(function () { return A.rpc("responder_convite_de_equipe", { p_convite_id: c.id, p_nome: nome.entrada.value, p_whatsapp: zap.entrada.value, p_cref: cref ? cref.entrada.value : null }); })
        .then(function (r) { return A.enviarFoto(r.id, arquivo).then(function () { aguardar(c); }, function (e) { aguardar(c, e.message); }); });
    });
  }

  function aguardar(c, erroDaFoto) {
    painel(false); titulo("Falta o Master confirmar", "Seus dados foram enviados para " + c.academia + ". Assim que o Master confirmar, você entra aqui com o seu e-mail e a sua senha.");
    if (erroDaFoto) { tela.appendChild(el("p", { classe: "aa-erro", role: "alert", texto: erroDaFoto })); }
    var foto = A.campo(erroDaFoto ? "Escolha outra foto" : "Trocar a foto", { type: "file", accept: "image/*" }); foto.style.marginTop = "16px"; tela.appendChild(foto);
    foto.entrada.addEventListener("change", function () { var f = foto.entrada.files[0]; if (f) { A.enviarFoto(c.id, f).then(function () { aguardar(c); tela.appendChild(el("p", { classe: "aa-ok", role: "status", texto: "Foto enviada." })); }, function (e) { aguardar(c, e.message); }); } });
    tela.appendChild(el("div", { classe: "aa-acoes" }, [A.botao("Já confirmou? Ver de novo", abrir)]));
  }

  // ---- painel
  function trabalhar(academias, a) {
    var ctx = { academiaId: a.academia_id, papel: a.meu_papel }, atual = 0;
    painel(true);
    topo.insertBefore(el("strong", { texto: a.academia_nome }), sair);
    topo.insertBefore(el("span", { classe: "ff-pequeno", texto: A.NOMES[a.meu_papel] }), sair);
    if (a.meu_papel === "auxiliar") { topo.insertBefore(el("span", { classe: "ff-pequeno ff-aviso", texto: "Só leitura" }), sair); }
    fora.innerHTML = "";
    fora.appendChild(el("h2", { classe: "ff-tit", texto: "Fora do seu acesso" }));
    fora.appendChild(el("div", { texto: a.meu_papel === "educador" ? "Cadastro de alunos, cobranças, equipe e aparelhos ficam com o Master da academia." : "Saúde e medidas do aluno, mudança de treino, cadastro, cobranças e equipe. Para mudar um treino, fale com o Educador Físico." }));
    if (academias.length > 1) {
      var s = A.campo("Academia", { tag: "select", opcoes: academias.map(function (x) { return [x.academia_id, x.academia_nome]; }), valor: a.academia_id }); topo.insertBefore(s, topo.firstChild);
      s.entrada.addEventListener("change", function () { trabalhar(academias, academias.filter(function (x) { return x.academia_id === s.entrada.value; })[0]); });
    }
    var partes = [["Alunos", A.telaAlunos]]; if (a.meu_papel === "educador") { partes.push(["Treinos-base", A.telaBases], ["Para aprovar", A.telaAprovar], ["Sugerir exercício", A.telaSugestoes]); }
    function desenhar(n) {
      menu.innerHTML = "";
      partes.forEach(function (p, i) { menu.appendChild(el("button", { type: "button", classe: "ff-menu-item", "aria-current": i === atual ? "page" : "false", texto: p[0] + (i === 2 && n ? " (" + n + ")" : ""), onclick: function () { atual = i; desenhar(n); contar(); p[1](tela, ctx); } })); });
    }
    function contar() { if (a.meu_papel === "educador") { A.treinosAAprovar(ctx).then(function (x) { desenhar(x.length); }, function () {}); } }
    desenhar(); contar(); A.telaAlunos(tela, ctx);
  }

  comecar();
})();
