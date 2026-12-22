// =============================================================
// Fera Fit -- regras da aba Treinos do MODO PERSONAL, iguais às do app (src/domain/treinoBiblioteca.js, versão 3f4b783).
//  · Fera Básico: 60 min, 3 séries, 90 s = 7 exercícios por treino. Só TROCA exercício (não aumenta nem reduz).
//    Salva "no Fera Básico" ou vira Treino Base.
//  · Treino Base: divisão + tempo + descanso definem quantos exercícios cabem por treino; nome obrigatório.
//  · Personalizado: livre (até 20 por treino); salva em Treinos Base ou liga a um aluno.
//  · Treino com quantidade definida e menos exercícios = "incompleto": salva, mas não liga a aluno.
// O tipo e os parâmetros vão em CADA item da lista (jsonb), como o app grava; o app lê o mesmo formato.
// Sem DOM e sem rede: só regra, para poder ser testada em Node.
// =============================================================
(function (global) {
  "use strict";

  var R = {};
  R.TEMPOS_TREINO = [40, 50, 60, 70, 80, 90];
  R.DESCANSOS_TREINO = [60, 90, 120];
  R.LIMITE_LIVRE = 20;
  R.MAX_ALUNO = 12; // montar direto no aluno (personalizado), igual ao app (MAX_EXERCICIOS_POR_DIA)
  R.PADRAO = { series: 3, repeticoes: 10, descanso: 60 };
  R.FERA_BASE = { minutos: 60, series: 3, descanso: 90, exercicios: 7 };
  R.NIVEIS_TREINO = [{ id: "iniciante", nome: "Iniciante" }, { id: "intermediario", nome: "Intermediário" }, { id: "avancado", nome: "Avançado" }];
  R.EXEMPLO_NOME_TREINO = 'Ex.: "Iniciante - com dor lombar"';
  R.NOME_FERA_BASICO = "Fera Básico";

  // exerciseCountFromMinutes(minutos, 3 séries, descanso) do app (src/domain/splits.js), calculado no próprio app
  // para cada tempo e descanso que a tela oferece. Mudou lá, recalcular aqui.
  var QTD = { 40: { 60: 6, 90: 5, 120: 4 }, 50: { 60: 7, 90: 6, 120: 5 }, 60: { 60: 9, 90: 7, 120: 6 },
    70: { 60: 10, 90: 8, 120: 7 }, 80: { 60: 12, 90: 10, 120: 8 }, 90: { 60: 13, 90: 11, 120: 9 } };
  R.exerciciosPorTreino = function (minutos, descansoSeg) {
    var m = Number(minutos) || R.FERA_BASE.minutos, d = Number(descansoSeg) || R.FERA_BASE.descanso;
    return QTD[m] && QTD[m][d] ? QTD[m][d] : R.FERA_BASE.exercicios;
  };

  R.textoDescanso = function (seg) {
    var n = Number(seg) || 0;
    if (n % 60 === 0) { return (n / 60) + " min"; }
    return Math.floor(n / 60) + " min e " + (n % 60) + " s";
  };

  // Fera Básico: troca um exercício por outro, mantendo a posição e as séries/repetições/descanso fixos.
  R.trocarExercicio = function (dia, srcAntigo, ex) {
    if (!dia || srcAntigo === ex.src || dia.exercicios.some(function (e) { return e.src === ex.src; })) { return false; }
    dia.exercicios = dia.exercicios.map(function (e) { return e.src === srcAntigo ? Object.assign({}, e, { grupo: ex.grupo, subgrupo: ex.subgrupo, src: ex.src }) : e; });
    var grupos = [];
    dia.exercicios.forEach(function (e) { if (grupos.indexOf(e.grupo) === -1) { grupos.push(e.grupo); } });
    // os músculos do dia continuam aparecendo no seletor; os do treino vêm primeiro
    dia.grupos.forEach(function (g) { if (grupos.indexOf(g) === -1) { grupos.push(g); } });
    dia.grupos = grupos;
    return true;
  };

  var CHAVES_META = ["tipoTreino", "tempoMinutos", "descansoBase", "nivel", "sexo", "incompleto", "divisao"];
  R.comMeta = function (lista, meta) {
    var m = {};
    CHAVES_META.forEach(function (k) { if (meta && meta[k] != null) { m[k] = meta[k]; } });
    return (lista || []).map(function (e) { return Object.assign({}, e, m); });
  };
  R.metaDaLista = function (lista) {
    var e = (Array.isArray(lista) ? lista : []).filter(function (x) { return x && x.tipoTreino; })[0] || {};
    return { tipoTreino: e.tipoTreino || "treino_base", tempoMinutos: e.tempoMinutos || null, descansoBase: e.descansoBase || null,
      nivel: e.nivel || null, sexo: e.sexo || null, incompleto: e.incompleto === true, divisao: e.divisao || null };
  };
  R.ehFeraBasico = function (treino) { return R.metaDaLista(treino && treino.exercicios).tipoTreino === "fera_basico"; };
  R.nomeFeraBasicoPadrao = function (nomeDivisao, nivel) {
    var n = (R.NIVEIS_TREINO.filter(function (x) { return x.id === nivel; })[0] || {}).nome;
    return [R.NOME_FERA_BASICO, nomeDivisao, n].filter(Boolean).join(" - ");
  };
  R.nomeValido = function (nome) { return String(nome || "").trim().length >= 3; };
  R.normalizarNome = function (s) { return String(s || "").trim().toLowerCase().replace(/\s+/g, " "); };

  // Treino com quantidade definida (Treino Base, Fera Básico): completo = todo dia com exatamente o limite.
  R.faltasDoPlano = function (plano, limite) {
    return ((plano && plano.dias) || []).map(function (d) { return { letra: d.letra, rotulo: d.rotulo, faltam: Math.max(0, limite - d.exercicios.length) }; })
      .filter(function (x) { return x.faltam > 0; });
  };

  // Limite por treino, como o app decide (MontarTreino.js, limiteDia).
  //  tipo "fera_basico" -> 7; "treino_base" -> o que cabe no tempo (treino salvo sem tempo = livre, 20);
  //  "personalizado" -> 20 na aba Treinos, 12 montando direto no aluno.
  R.limiteDoTreino = function (tipo, tempoMinutos, descansoBase, noAluno) {
    if (tipo === "fera_basico") { return R.FERA_BASE.exercicios; }
    if (tipo === "treino_base") { return tempoMinutos ? R.exerciciosPorTreino(tempoMinutos, descansoBase) : R.LIMITE_LIVRE; }
    return noAluno ? R.MAX_ALUNO : R.LIMITE_LIVRE;
  };
  // Treino com quantidade fixa? (só esses podem ficar "incompletos")
  R.temQuantidadeFixa = function (tipo, tempoMinutos) {
    return tipo === "fera_basico" || (tipo === "treino_base" && !!tempoMinutos);
  };

  global.TreinoBiblioteca = R;
})(typeof window !== "undefined" ? window : globalThis);
