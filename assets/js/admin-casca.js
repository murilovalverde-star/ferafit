/* Moldura do painel do dono: login, menu e saída. Usada por admin.html e admin-exercicios.html.
   AdminCasca.iniciar(ativo, aoEntrar): "ativo" é o item do menu; aoEntrar roda quando o administrador está dentro. */
(function (global) {
  'use strict';
  var ICONES = {
    inicio: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
    academias: 'M4 21V6l8-3 8 3v15M9 21v-5h6v5M8.5 9h.01M12 9h.01M15.5 9h.01M8.5 12.5h.01M12 12.5h.01M15.5 12.5h.01',
    personais: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4.5 21c.6-4 3.7-6 7.5-6s6.9 2 7.5 6',
    exercicios: 'M3 12h18M6 8v8M9 6v12M15 6v12M18 8v8',
    numeros: 'M5 20v-7M12 20V5M19 20v-11',
    opinioes: 'M4 5h16v11H10l-5 4v-4H4z',
    precos: 'M4 12V4h8l8 8-8 8zM8.5 8.5h.01',
    atendimento: 'M3 6h18v12H3zM3 7l9 7 9-7',
    mais: 'M5 12h.01M12 12h.01M19 12h.01',
    sair: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9'
  };
  var MENU = [['inicio', 'Início'], ['academias', 'Academias'], ['personais', 'Personais'], ['exercicios', 'Exercícios e aparelhos'], ['numeros', 'Números'], ['opinioes', 'Opiniões'], ['precos', 'Planos e preços'], ['atendimento', 'Atendimento']];
  var NA_BARRA = ['inicio', 'academias', 'personais', 'exercicios'];

  // h('p', {class:'x', onclick:f}, 'texto', outroElemento): texto entra sempre como texto, nunca como HTML.
  function h(tag, attrs) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v);
    });
    [].slice.call(arguments, 2).forEach(function por(f) {
      if (Array.isArray(f)) f.forEach(por); else if (f !== null && f !== undefined && f !== false) e.append(f);
    });
    return e;
  }
  function icone(nome) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', nome === 'mais' ? '3' : '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', ICONES[nome]); s.appendChild(p); return s;
  }
  function marca() {
    return h('a', { class: 'pn-marca', href: 'admin.html#inicio' }, h('img', { src: 'assets/img/logo.png', alt: '' }), h('span', {}, 'Fera Fit', h('small', {}, 'Painel do dono')));
  }
  function item(id, rotulo) { return h('a', { class: 'pn-item', href: 'admin.html#' + id, 'data-menu': id }, icone(id), h('span', {}, rotulo)); }
  function abrirMenu(sim) {
    document.querySelector('.pn-lateral').classList.toggle('aberta', sim);
    document.getElementById('pn-mais').setAttribute('aria-expanded', String(sim));
  }
  function marcar(id) {
    document.querySelectorAll('[data-menu]').forEach(function (a) { if (a.dataset.menu === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    var mais = document.getElementById('pn-mais');
    if (NA_BARRA.indexOf(id) < 0) mais.setAttribute('aria-current', 'page'); else mais.removeAttribute('aria-current');
    abrirMenu(false);
  }
  function contar(id, n) {
    document.querySelectorAll('[data-menu="' + id + '"]').forEach(function (a) {
      var c = a.querySelector('.pn-conta'); if (c) c.remove();
      if (n) a.appendChild(h('span', { class: 'pn-conta', 'aria-label': n + ' esperando você' }, String(n)));
    });
  }

  function iniciar(ativo, aoEntrar) {
    var tela = document.getElementById('pn-tela');
    function sair() { AdminComum.sair().then(function () { location.href = 'admin.html'; }); }
    function dentro() {
      document.body.textContent = '';
      document.body.append(
        h('div', { class: 'pn-topo-cel' }, h('img', { src: 'assets/img/logo.png', alt: '' }), 'Fera Fit', h('small', {}, 'Painel do dono')),
        h('div', { class: 'pn-moldura' },
          h('nav', { class: 'pn-lateral', 'aria-label': 'Menu do painel' }, marca(), MENU.map(function (m) { return item(m[0], m[1]); }),
            h('button', { class: 'pn-item sair', type: 'button', onclick: sair }, icone('sair'), h('span', {}, 'Sair'))),
          tela),
        h('nav', { class: 'pn-barra', 'aria-label': 'Atalhos' }, NA_BARRA.map(function (id) { return item(id, id === 'exercicios' ? 'Exercícios' : MENU.find(function (m) { return m[0] === id; })[1]); }),
          h('button', { class: 'pn-item', id: 'pn-mais', type: 'button', 'aria-expanded': 'false', onclick: function () { abrirMenu(!document.querySelector('.pn-lateral').classList.contains('aberta')); } }, icone('mais'), h('span', {}, 'Mais'))));
      document.querySelector('.pn-lateral').addEventListener('click', function (ev) { if (ev.target.closest('a')) abrirMenu(false); });
      tela.hidden = false; marcar(ativo); aoEntrar();
    }
    function fora() {
      var email = h('input', { type: 'email', autocomplete: 'username', required: true }), senha = h('input', { type: 'password', autocomplete: 'current-password', required: true });
      var erro = h('p', { class: 'pn-erro', role: 'alert' }), bt = h('button', { class: 'pn-btn pri', type: 'submit' }, 'Entrar');
      var form = h('form', {}, h('label', { class: 'pn-campo' }, 'E-mail', email), h('label', { class: 'pn-campo' }, 'Senha', senha), bt, erro);
      var f = h('div', { class: 'pn-login' }, h('header', {}, marca()), h('div', {}, h('h1', {}, 'Entrar no painel'), form));
      form.addEventListener('submit', function (ev) {
        ev.preventDefault(); erro.textContent = ''; bt.disabled = true; bt.textContent = 'Entrando...';
        AdminComum.entrar(email.value, senha.value).then(function () { f.remove(); dentro(); })
          .catch(function (e) { erro.textContent = e.message; bt.disabled = false; bt.textContent = 'Entrar'; });
      });
      document.body.appendChild(f); VerSenha(senha); email.focus();
    }
    document.body.classList.add('ff', 'pn');
    AdminComum.jaLogado().then(function (sim) { if (sim) dentro(); else fora(); });
  }

  global.AdminCasca = { iniciar: iniciar, marcar: marcar, contar: contar, h: h };
})(window);
