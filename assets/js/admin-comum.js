/* admin-comum.js (D105) -- login do admin compartilhado pelas telas novas
   (admin-metricas, admin-exercicios, admin-vitrine). Mesmo molde do admin.html:
   Supabase Auth + checagem de sou_admin(); sessao so na aba (sessionStorage).
   Nenhuma credencial fica guardada aqui: a chave publicavel e a mesma do admin.html. */
(function (global) {
  'use strict';
  var URL_SB = 'https://jgzbxouzqtwfjapnfooj.supabase.co';
  var CHAVE_PUBLICAVEL = 'sb_publishable_vKEyW3okSfWu_RtxR-vbuw_Vl711Dy_';
  var cliente = null;

  function obterCliente() {
    if (!cliente) {
      cliente = global.supabase.createClient(URL_SB, CHAVE_PUBLICAVEL, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: global.sessionStorage }
      });
    }
    return cliente;
  }
  function definirClienteParaTestes(c) { cliente = c; }

  function entrar(email, senha) {
    var c = obterCliente();
    return c.auth.signInWithPassword({ email: String(email || '').trim(), password: String(senha || '') })
      .then(function (r) {
        if (r.error) throw new Error('E-mail ou senha incorretos.');
        return c.rpc('sou_admin');
      })
      .then(function (r) {
        if (r.error) throw new Error('Não foi possível entrar agora. Tente de novo em instantes.');
        if (r.data !== true) {
          return c.auth.signOut().then(function () { throw new Error('Esta conta não tem acesso ao painel.'); });
        }
        return true;
      });
  }
  function sair() { return obterCliente().auth.signOut(); }
  function jaLogado() {
    var c = obterCliente();
    return c.auth.getSession().then(function (r) {
      if (!r || !r.data || !r.data.session) return false;
      return c.rpc('sou_admin').then(function (x) { return !x.error && x.data === true; });
    }).catch(function () { return false; });
  }

  global.AdminComum = { obterCliente: obterCliente, definirClienteParaTestes: definirClienteParaTestes, entrar: entrar, sair: sair, jaLogado: jaLogado };
})(typeof window !== 'undefined' ? window : globalThis);
