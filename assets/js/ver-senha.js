// Botão de olho para mostrar ou esconder a senha digitada. Os campos que já estão na página ganham o botão sozinhos;
// tela montada depois chama VerSenha(campo), com o campo já dentro da tela. Mesmo desenho do olho de criar-senha.html.
(function (global) {
  var SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var ABERTO = SVG + '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/></svg>';
  var FECHADO = SVG + '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/><path d="M2 2l20 20"/></svg>';

  function VerSenha(campo) {
    var caixa = document.createElement('div'), b = document.createElement('button');
    caixa.style.cssText = 'position:relative;width:100%;margin:0 0 ' + getComputedStyle(campo).marginBottom;
    b.type = 'button';
    b.style.cssText = 'position:absolute;right:0;top:0;bottom:0;width:44px;display:flex;align-items:center;justify-content:center;background:none;border:0;padding:0;color:inherit;cursor:pointer';
    function pintar() {
      var escondida = campo.type === 'password';
      b.innerHTML = escondida ? ABERTO : FECHADO;
      b.setAttribute('aria-label', escondida ? 'Mostrar senha' : 'Esconder senha');
    }
    b.addEventListener('click', function () { campo.type = campo.type === 'password' ? 'text' : 'password'; pintar(); });
    campo.parentNode.insertBefore(caixa, campo);
    caixa.appendChild(campo); caixa.appendChild(b);
    campo.style.marginBottom = '0'; campo.style.width = '100%'; campo.style.paddingRight = '44px'; campo.style.boxSizing = 'border-box';
    pintar();
  }

  document.querySelectorAll('input[type="password"]').forEach(VerSenha);
  global.VerSenha = VerSenha;
})(window);
