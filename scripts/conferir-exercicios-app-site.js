// Regra do Murilo (18/12/2026): TODO exercício do app tem que estar também no site, e vice-versa.
// Uso: node scripts/conferir-exercicios-app-site.js <pasta do app>   (ex.: C:\XGym\wt\pub)
// Lê os `src:` de <app>/src/data/exercises.js e os aliases de <app>/src/domain/legacy.js e confere com
// assets/data/MAPA_ID_MOTOR_PARA_CATALOGO_190.json + catalogo-exercicios.json (+ capa local, quando "local/").
// Sai com código 1 se faltar qualquer coisa.
"use strict";
var fs = require("fs");
var path = require("path");
var app = process.argv[2];
if (!app) { console.error("Informe a pasta do app. Ex.: node scripts/conferir-exercicios-app-site.js C:\\XGym\\wt\\pub"); process.exit(2); }
var raiz = path.join(__dirname, "..");
var exs = fs.readFileSync(path.join(app, "src", "data", "exercises.js"), "utf8");
var srcsApp = {};
exs.replace(/\bsrc:\s*"([^"]+)"/g, function (_, s) { srcsApp[s] = true; return _; });
var aliases = {};
try {
  fs.readFileSync(path.join(app, "src", "domain", "legacy.js"), "utf8")
    .replace(/^\s*([A-Za-z0-9_]+):\s*"([^"]+)",?\s*$/gm, function (_, velho, novo) { aliases[velho] = novo; return _; });
} catch (e) { /* sem legacy.js: sem aliases */ }
var mapa = JSON.parse(fs.readFileSync(path.join(raiz, "assets", "data", "MAPA_ID_MOTOR_PARA_CATALOGO_190.json"), "utf8"));
var catalogo = JSON.parse(fs.readFileSync(path.join(raiz, "assets", "data", "catalogo-exercicios.json"), "utf8"));
var idsCatalogo = {};
catalogo.forEach(function (c) { idsCatalogo[c.id] = c; });
var noSite = {};
var problemas = [];
mapa.forEach(function (m) {
  noSite[m.srcMotor] = true;
  var c = idsCatalogo[m.idCatalogoSite];
  if (!c) { problemas.push("Mapa aponta para id que não está no catálogo do site: " + m.srcMotor + " -> " + m.idCatalogoSite); return; }
  if (c.arquivo && c.arquivo.indexOf("local/") === 0 && !fs.existsSync(path.join(raiz, "assets", "img", "capas-43", c.arquivo.slice(6)))) {
    problemas.push("Capa local não encontrada: " + c.arquivo);
  }
  if (!srcsApp[m.srcMotor] && !aliases[m.srcMotor]) { problemas.push("No site, mas não no app: " + m.srcMotor); }
});
Object.keys(srcsApp).forEach(function (s) { if (!noSite[s]) { problemas.push("No app, mas não no site: " + s); } });
console.log("App: " + Object.keys(srcsApp).length + " exercícios. Site: " + mapa.length + " entradas no mapa, " + catalogo.length + " no catálogo.");
if (problemas.length) { console.log(problemas.length + " problema(s):\n- " + problemas.join("\n- ")); process.exit(1); }
console.log("OK: todo exercício do app está no site, e vice-versa.");
