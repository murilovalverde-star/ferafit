// Fera Fit — páginas públicas: blocos entram ao rolar a tela (parado com "reduzir movimento").
(function () {
  "use strict";
  var raiz = document.documentElement;
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) { return; }
  raiz.classList.add("ff-js");
  var obs = new IntersectionObserver(function (itens) {
    itens.forEach(function (i) {
      if (i.isIntersecting) { i.target.classList.add("ff-visivel"); obs.unobserve(i.target); }
    });
  }, { rootMargin: "0px 0px -10% 0px" });
  document.querySelectorAll(".ff-rev").forEach(function (el) { obs.observe(el); });
})();
