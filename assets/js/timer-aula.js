// =============================================================
// Fera Fit -- TIMER DE AULA no painel do personal (site). Mesmo Timer do Modo Personal do app (versão 3f4b783).
// A lógica (modelos prontos, sequência, agenda de avisos, relógio) é CÓPIA do app: src/domain/vozesTimer.js,
// src/domain/timerAula.js e src/domain/timerAulaRelogio.js, só sem import/export. Mudou lá, copiar de novo para cá.
// Sons, vozes gravadas (Mako/Nyla) e festa: os mesmos arquivos do app, em mp3 (assets/sons/timer).
// Poses do Chato nos modelos: as mesmas do app (assets/img/timer).
// =============================================================
(function (global) {
  "use strict";

  // ----- src/domain/vozesTimer.js (app 3f4b783, sem mudança) -----
// 18/12 (Murilo): vozes do Timer "extremamente robóticas" -> vozes gravadas (Google AI Studio, Gemini TTS, conta da agência):
// masculina = Mako, feminina = Nyla. Cada fala conhecida toca o arquivo gravado; nome de intervalo criado pelo personal
// (que não tem gravação) cai na voz do celular. "Do celular" mantém a voz antiga para quem preferir.
const VOZES_TIMER = [
  { id: "masculina", nome: "Masculina" },
  { id: "feminina", nome: "Feminina" },
  { id: "celular", nome: "Do celular" },
];
const VOZ_PADRAO = "masculina";
function vozValida(v) {
  return VOZES_TIMER.some((x) => x.id === v) ? v : VOZ_PADRAO;
}

// Ordem EXATA da gravação (43 falas). O script scripts/cortar-vozes-timer.py corta o áudio nesta ordem.
const FALAS_GRAVADAS = [
  "prepare_se", "tres", "dois", "um", "metade", "faltam_dez_segundos", "a_seguir", "vai_fera", "descanso", "troca",
  "volta_a_calma", "minuto", "pedala_forte", "pedala_leve", "pula_fera", "respira", "abdominal", "prancha", "obliquo", "infra",
  "corre", "caminha", "rema_forte", "rema_leve", "round", "intervalo", "o_maximo_de_voltas",
  "estacao_1", "estacao_2", "estacao_3", "estacao_4", "estacao_5", "estacao_6",
  "posicao_1", "posicao_2", "posicao_3", "posicao_4", "posicao_5", "posicao_6", "posicao_7", "posicao_8", "posicao_9", "posicao_10",
];
const NUMERO = { 1: "um", 2: "dois", 3: "tres" };

function chaveDaFala(texto) {
  const t = String(texto == null ? "" : texto).trim();
  if (NUMERO[t]) return NUMERO[t];
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

// Frase da agenda -> lista de chaves gravadas, ou null se alguma parte não tem gravação (aí a frase inteira vai pela voz do celular,
// para não misturar duas vozes na mesma frase).
function partesGravadas(frase, disponiveis = FALAS_GRAVADAS) {
  const ok = new Set(disponiveis);
  const m = String(frase || "").split(/\.\s*A seguir:\s*/);
  const chaves = m.length === 2 ? [chaveDaFala(m[0]), "a_seguir", chaveDaFala(m[1])] : [chaveDaFala(frase)];
  // "Vai, Fera! 20 s" (modelo Escada): o tempo já está na tela; a voz fala só "Vai, Fera!".
  const ajust = chaves.map((c) => (ok.has(c) ? c : String(c).replace(/_\d+_s$/, "")));
  return ajust.every((c) => c && ok.has(c)) ? ajust : null;
}

  // ----- src/domain/timerAula.js (app 3f4b783, sem mudança) -----

// D444 -- "Timer de Aula" do Modo Personal/Academia. Lógica pura (sem React, sem áudio): modelos prontos, normalização,
// sequência de intervalos (preparar -> séries x rondas x ciclos -> relaxe), tempo total e a AGENDA de avisos.
// A tela só pergunta "o que dispara agora?" com o tempo decorrido; assim o som sai no segundo certo e o teste confere.

const SONS_TIMER = [
  { id: "apito", nome: "Apito", ms: 1000 },
  { id: "sino", nome: "Sino", ms: 2200 },
  { id: "gongo", nome: "Gongo", ms: 2800 },
  { id: "buzina", nome: "Buzina", ms: 1100 },
  { id: "bip_duplo", nome: "Bip duplo", ms: 380 },
  { id: "tambor", nome: "Tambor", ms: 1080 },
  { id: "palmas", nome: "Palmas", ms: 760 },
  { id: "sirene", nome: "Sirene", ms: 1600 },
  { id: "sobe", nome: "Sobe (intensifique)", ms: 820 },
  { id: "desce", nome: "Desce (relaxe)", ms: 820 },
];
const SOM_TIQUE = { id: "tique", ms: 30 };
const SOM_BIP_CURTO = { id: "bip_curto", ms: 180 };

const CORES_TIMER = ["#FF6A1A", "#EF4444", "#4ADE80", "#38BDF8", "#A78BFA", "#FFB836", "#F472B6", "#94A3B8"];
// 18/12 (Murilo): "TRABALHO" saiu (escolha errada). A tela e a voz agora dizem "VAI, FERA!" no intervalo de esforço.
const NOME_ESFORCO = "Vai, Fera!";
const COR_TRABALHO = "#EF4444", COR_DESCANSO = "#38BDF8", COR_PREPARAR = "#FFB836", COR_RELAXE = "#4ADE80", COR_FERA = "#FF6A1A";

const LIMITES = { nome: 40, seg: 3600 * 2, rondas: 99, ciclos: 99, series: 20, intervalos: 20, preparar: 600, relaxe: 1800, maxTimers: 200 };

const AVISOS_PADRAO = { contagem: true, faltam10: true, metade: false, nomeDoIntervalo: true, nomeDoProximo: false, tique: false, vibracao: true };
const VOLUMES_PADRAO = { geral: 1, voz: 1, sons: 1 };

const num = (v, min, max, pad) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return pad;
  return Math.min(max, Math.max(min, n));
};
const somValido = (id, pad) => (SONS_TIMER.some((s) => s.id === id) ? id : pad);
const corValida = (c, pad) => (CORES_TIMER.includes(c) ? c : pad);

function novoId() {
  return "t" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
}

function intervalo(nome, seg, cor, som) {
  return { nome, seg, cor, som };
}
function serie(nome, rondas, intervalos) {
  return { nome, rondas, intervalos };
}

// ---- Modelos prontos (D444 item 2) ----
function modeloTabata() {
  return { nome: "Tabata 20/10", cor: COR_TRABALHO, preparar: 10, ciclos: 1, relaxe: 0, progressivo: false,
    series: [serie("Tabata", 8, [intervalo(NOME_ESFORCO, 20, COR_TRABALHO, "apito"), intervalo("Descanso", 10, COR_DESCANSO, "sino")])] };
}
function modeloHiit(trab, desc, rondas) {
  return { nome: `HIIT ${trab}/${desc}`, cor: COR_FERA, preparar: 10, ciclos: 1, relaxe: 0, progressivo: false,
    series: [serie("HIIT", rondas, [intervalo(NOME_ESFORCO, trab, COR_TRABALHO, "buzina"), intervalo("Descanso", desc, COR_DESCANSO, "sino")])] };
}
function modeloCircuito(estacoes = 6, trab = 40, troca = 20, ciclos = 2) {
  const itens = [];
  for (let i = 1; i <= estacoes; i++) {
    itens.push(intervalo(`Estação ${i}`, trab, COR_TRABALHO, "tambor"));
    if (i < estacoes) itens.push(intervalo("Troca", troca, COR_DESCANSO, "sirene"));
  }
  return { nome: `Circuito ${estacoes} estações`, cor: "#A78BFA", preparar: 10, ciclos, relaxe: 0, progressivo: false, series: [serie("Circuito", 1, itens)] };
}
function modeloEmom(minutos = 10) {
  return { nome: `EMOM ${minutos} min`, cor: "#FFB836", preparar: 10, ciclos: 1, relaxe: 0, progressivo: false,
    series: [serie("EMOM", minutos, [intervalo("Minuto", 60, COR_FERA, "sino")])] };
}
function modeloCronometro() {
  return { nome: "Cronômetro livre", cor: "#94A3B8", preparar: 0, ciclos: 1, relaxe: 0, progressivo: true, series: [] };
}
// 18/12 (Murilo): mais tipos de timer, com cartão ilustrado (pose do Chato) em vez de só texto.
function modeloIntervalado(nome, cor, preparar, rondas, esforcoNome, esf, descNome, desc, somEsf = "buzina") {
  return { nome, cor, preparar, ciclos: 1, relaxe: 0, progressivo: false,
    series: [serie(nome, rondas, [intervalo(esforcoNome, esf, COR_TRABALHO, somEsf), intervalo(descNome, desc, COR_DESCANSO, "sino")])] };
}
function modeloAbdominal() {
  const itens = [];
  ["Abdominal", "Prancha", "Oblíquo", "Infra"].forEach((n, i, arr) => {
    itens.push(intervalo(n, 40, COR_TRABALHO, "tambor"));
    if (i < arr.length - 1) itens.push(intervalo("Troca", 20, COR_DESCANSO, "sino"));
  });
  return { nome: "Abdominal 4 exercícios", cor: "#F472B6", preparar: 10, ciclos: 3, relaxe: 60, progressivo: false, series: [serie("Abdominal", 1, itens)] };
}
function modeloEscada() {
  const itens = [];
  [10, 20, 30, 40, 50].forEach((seg) => { itens.push(intervalo(`${NOME_ESFORCO} ${seg} s`, seg, COR_TRABALHO, "sobe")); itens.push(intervalo("Descanso", 15, COR_DESCANSO, "sino")); });
  return { nome: "Escada 10 a 50 s", cor: "#FFB836", preparar: 10, ciclos: 1, relaxe: 0, progressivo: false, series: [serie("Escada", 1, itens)] };
}
function modeloAmrap(minutos = 12) {
  return { nome: `AMRAP ${minutos} min`, cor: COR_FERA, preparar: 10, ciclos: 1, relaxe: 0, progressivo: false,
    series: [serie("AMRAP", 1, [intervalo("O máximo de voltas", minutos * 60, COR_TRABALHO, "buzina")])] };
}
function modeloAlongamento() {
  const itens = [];
  for (let i = 1; i <= 10; i++) { itens.push(intervalo(`Posição ${i}`, 30, COR_RELAXE, "sino")); if (i < 10) itens.push(intervalo("Troca", 5, COR_DESCANSO, "bip_duplo")); }
  return { nome: "Alongamento 10 posições", cor: "#4ADE80", preparar: 5, ciclos: 1, relaxe: 0, progressivo: false, series: [serie("Alongamento", 1, itens)] };
}

// `arte` = pose do Chato no cartão (ui/Brand.js). Ordem: os ilustrados primeiro.
const MODELOS_PRONTOS = [
  { id: "m_bike", resumo: "60 s forte / 60 s leve × 10", arte: "chato_20_timer_bicicleta", faz: () => modeloIntervalado("Bike intervalada", "#38BDF8", 10, 10, "Pedala forte", 60, "Pedala leve", 60) },
  { id: "m_corda", resumo: "30 s pulando / 15 s × 10", arte: "chato_20_timer_corda", faz: () => modeloIntervalado("Pular corda", "#A78BFA", 10, 10, "Pula, Fera!", 30, "Respira", 15, "apito") },
  { id: "m_abdominal", resumo: "4 exercícios de 40 s × 3 voltas", arte: "chato_11_treino_02", faz: modeloAbdominal },
  { id: "m_corrida", resumo: "1 min correndo / 90 s andando × 8", arte: "chato_20_timer_corrida", faz: () => modeloIntervalado("Corrida intervalada", "#4ADE80", 10, 8, "Corre!", 60, "Caminha", 90, "sirene") },
  { id: "m_remo", resumo: "2 min forte / 1 min leve × 5", arte: "chato_20_timer_remo", faz: () => modeloIntervalado("Remo intervalado", "#94A3B8", 10, 5, "Rema forte", 120, "Rema leve", 60) },
  { id: "m_luta", resumo: "Rounds de 3 min / 1 min × 6", arte: "chato_11_treino_03", faz: () => modeloIntervalado("Rounds de luta", "#EF4444", 10, 6, "Round", 180, "Intervalo", 60, "gongo") },
  { id: "m_tabata", resumo: "20 s forte / 10 s descanso × 8", arte: "chato_11_treino_01", faz: modeloTabata },
  { id: "m_hiit3030", resumo: "30 s / 30 s × 10", arte: "chato_16_prepara_01", faz: () => modeloHiit(30, 30, 10) },
  { id: "m_hiit4515", resumo: "45 s / 15 s × 8", arte: "chato_16_prepara_02", faz: () => modeloHiit(45, 15, 8) },
  { id: "m_circuito", resumo: "6 estações de 40 s + troca de 20 s", arte: "chato_16_prepara_03", faz: () => modeloCircuito() },
  { id: "m_emom", resumo: "1 minuto por rodada × 10", arte: "chato_16_prepara_04", faz: () => modeloEmom() },
  { id: "m_amrap", resumo: "O máximo de voltas em 12 min", arte: "chato_18_card_05", faz: () => modeloAmrap(12) },
  { id: "m_escada", resumo: "10, 20, 30, 40 e 50 s com 15 s de pausa", arte: "chato_07_freq_04", faz: modeloEscada },
  { id: "m_alongamento", resumo: "10 posições de 30 s", arte: "chato_15_rest_01", faz: modeloAlongamento },
  { id: "m_livre", resumo: "Conta o tempo para cima", arte: "chato_17_conclusao_01", faz: modeloCronometro },
];

// ---- Normalização (qualquer coisa vinda do armazenamento ou do editor vira um timer válido) ----
function normalizarTimer(t) {
  const x = t && typeof t === "object" ? t : {};
  const progressivo = x.progressivo === true;
  const series = (Array.isArray(x.series) ? x.series : []).slice(0, LIMITES.series).map((s, i) => ({
    nome: String((s && s.nome) || `Série ${i + 1}`).slice(0, LIMITES.nome),
    rondas: num(s && s.rondas, 1, LIMITES.rondas, 1),
    intervalos: (Array.isArray(s && s.intervalos) ? s.intervalos : []).slice(0, LIMITES.intervalos).map((v, j) => ({
      nome: (String((v && v.nome) || `Intervalo ${j + 1}`).trim().toLowerCase() === "trabalho" ? NOME_ESFORCO : String((v && v.nome) || `Intervalo ${j + 1}`)).slice(0, LIMITES.nome),
      seg: num(v && v.seg, 1, LIMITES.seg, 30),
      cor: corValida(v && v.cor, COR_TRABALHO),
      som: somValido(v && v.som, "apito"),
    })),
  })).filter((s) => s.intervalos.length > 0);
  return {
    id: typeof x.id === "string" && x.id ? x.id : novoId(),
    nome: String(x.nome || "Meu timer").slice(0, LIMITES.nome),
    cor: corValida(x.cor, COR_FERA),
    preparar: num(x.preparar, 0, LIMITES.preparar, 10),
    series,
    ciclos: num(x.ciclos, 1, LIMITES.ciclos, 1),
    relaxe: num(x.relaxe, 0, LIMITES.relaxe, 0),
    progressivo,
    avisos: { ...AVISOS_PADRAO, ...(x.avisos && typeof x.avisos === "object" ? Object.fromEntries(Object.keys(AVISOS_PADRAO).map((k) => [k, x.avisos[k] === undefined ? AVISOS_PADRAO[k] : x.avisos[k] === true])) : {}) },
    volumes: Object.fromEntries(Object.keys(VOLUMES_PADRAO).map((k) => [k, x.volumes && Number.isFinite(Number(x.volumes[k])) ? Math.min(1, Math.max(0, Number(x.volumes[k]))) : 1])),
    somPreparar: somValido(x.somPreparar, "bip_duplo"),
    somRelaxe: somValido(x.somRelaxe, "desce"),
    voz: vozValida(x.voz),
    // Festa no fim (Murilo, teste da prévia 3): ACABOOOU! PARABÉNS, FERA! com palmas, gritos e fogos. Padrão ligado.
    festa: x.festa !== false,
  };
}

// Erro de validação para o botão "Salvar/Iniciar" (texto para a pessoa). null = ok.
function problemaDoTimer(t) {
  const n = normalizarTimer(t);
  if (!n.progressivo && n.series.length === 0) return "Adicione pelo menos uma série com um intervalo.";
  return null;
}

// ---- Sequência plana ----
// Cada passo: { tipo: "preparar"|"intervalo"|"relaxe", nome, seg, cor, som, serie, serieTotal, ronda, rondasTotal, ciclo, ciclosTotal, inicioMs, fimMs }
function sequenciaDoTimer(timer) {
  const t = normalizarTimer(timer);
  const passos = [];
  const empurra = (p) => passos.push({ serie: 0, serieTotal: 0, ronda: 0, rondasTotal: 0, ciclo: 0, ciclosTotal: 0, ...p });
  if (t.progressivo) return [];
  if (t.preparar > 0) empurra({ tipo: "preparar", nome: "Preparar", seg: t.preparar, cor: COR_PREPARAR, som: t.somPreparar });
  for (let c = 1; c <= t.ciclos; c++) {
    t.series.forEach((s, si) => {
      for (let r = 1; r <= s.rondas; r++) {
        for (const v of s.intervalos) {
          empurra({ tipo: "intervalo", nome: v.nome, seg: v.seg, cor: v.cor, som: v.som, serie: si + 1, serieTotal: t.series.length, nomeSerie: s.nome, ronda: r, rondasTotal: s.rondas, ciclo: c, ciclosTotal: t.ciclos });
        }
      }
    });
  }
  if (t.relaxe > 0) empurra({ tipo: "relaxe", nome: "Volta à calma", seg: t.relaxe, cor: COR_RELAXE, som: t.somRelaxe });
  let acc = 0;
  for (const p of passos) { p.inicioMs = acc; acc += p.seg * 1000; p.fimMs = acc; }
  return passos;
}
function totalSegundos(timer) {
  const seq = sequenciaDoTimer(timer);
  return seq.length ? Math.round(seq[seq.length - 1].fimMs / 1000) : 0;
}
// Posição no tempo: qual passo está valendo com `decorridoMs`. fim = true quando passou de tudo.
function posicaoNoTempo(seq, decorridoMs) {
  if (!seq.length) return { idx: -1, fim: false, noPassoMs: Math.max(0, decorridoMs), restanteMs: 0 };
  const total = seq[seq.length - 1].fimMs;
  if (decorridoMs >= total) return { idx: seq.length - 1, fim: true, noPassoMs: seq[seq.length - 1].seg * 1000, restanteMs: 0 };
  const d = Math.max(0, decorridoMs);
  let idx = 0;
  while (idx < seq.length - 1 && d >= seq[idx].fimMs) idx++;
  return { idx, fim: false, noPassoMs: d - seq[idx].inicioMs, restanteMs: seq[idx].fimMs - d };
}
// Rondas e ciclos que FALTAM depois do passo atual (para a tela).
function faltamRondasCiclos(seq, idx) {
  const p = seq[idx];
  if (!p || p.tipo !== "intervalo") return { rondas: 0, ciclos: 0 };
  return { rondas: Math.max(0, p.rondasTotal - p.ronda), ciclos: Math.max(0, p.ciclosTotal - p.ciclo) };
}
function rotuloTempo(segundos) {
  const s = Math.max(0, Math.round(segundos));
  const m = Math.floor(s / 60), r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}
function rotuloTempoFalado(segundos) {
  const m = Math.floor(segundos / 60), r = segundos % 60;
  const partes = [];
  if (m) partes.push(`${m} minuto${m > 1 ? "s" : ""}`);
  if (r) partes.push(`${r} segundo${r > 1 ? "s" : ""}`);
  return partes.join(" e ") || "zero";
}

// ---- Agenda de avisos ----
// Lista ordenada de { tMs, tipo: "som"|"voz"|"vibra"|"tique", som?, frase?, passo } na linha do tempo toda.
// Regras: o som do passo toca no INÍCIO dele; 3-2-1 só em passo de >= 6 s; "faltam 10" só em passo de >= 25 s;
// "metade" só em passo de >= 20 s; a voz do nome sai logo depois do som (offset do tamanho do som, para não cobrir).
function agendaDeAvisos(timer) {
  const t = normalizarTimer(timer);
  const seq = sequenciaDoTimer(t);
  const a = t.avisos;
  const ev = [];
  const duracaoSom = (id) => (SONS_TIMER.find((s) => s.id === id) || SOM_BIP_CURTO).ms;
  seq.forEach((p, i) => {
    const ini = p.inicioMs, fim = p.fimMs, durMs = p.seg * 1000;
    ev.push({ tMs: ini, tipo: "som", som: p.som, passo: i });
    if (a.vibracao) ev.push({ tMs: ini, tipo: "vibra", passo: i });
    if (a.nomeDoIntervalo) {
      // Teste da prévia 3 (Murilo): a voz diz SÓ o que é para fazer agora ("Pedala forte"); o próximo fica na tela.
      const frase = p.tipo === "preparar" ? "Prepare-se" : p.nome;
      ev.push({ tMs: ini + Math.min(duracaoSom(p.som) + 150, Math.max(300, durMs / 3)), tipo: "voz", frase, passo: i });
    }
    if (a.metade && durMs >= 20000 && p.tipo === "intervalo") ev.push({ tMs: ini + Math.round(durMs / 2), tipo: "voz", frase: "Metade", passo: i });
    if (a.faltam10 && durMs >= 25000 && p.tipo !== "preparar") ev.push({ tMs: fim - 10000, tipo: "voz", frase: "Faltam dez segundos", passo: i });
    if (a.contagem && durMs >= 6000) {
      [3, 2, 1].forEach((n) => ev.push({ tMs: fim - n * 1000, tipo: "voz", frase: String(n), passo: i, contagem: n }));
    }
    if (a.tique) {
      for (let s = 1; s < p.seg; s++) {
        const resta = p.seg - s;
        if (a.contagem && durMs >= 6000 && resta <= 3) continue; // a voz do 3-2-1 já ocupa esses segundos
        ev.push({ tMs: ini + s * 1000, tipo: "tique", passo: i });
      }
    }
  });
  if (seq.length) ev.push({ tMs: seq[seq.length - 1].fimMs, tipo: "fim", passo: seq.length - 1 });
  return ev.sort((x, y) => x.tMs - y.tMs || ORDEM_TIPO[x.tipo] - ORDEM_TIPO[y.tipo]);
}
const ORDEM_TIPO = { som: 0, vibra: 1, voz: 2, tique: 3, fim: 4 };

// Avisos que vencem entre dois instantes: (de, ate]. Usado pelo relógio da tela.
function avisosNoIntervalo(agenda, deMs, ateMs) {
  return agenda.filter((e) => e.tMs > deMs && e.tMs <= ateMs);
}
// Primeiro aviso ainda por vir a partir de um instante (ao pular/voltar de passo o relógio recomeça de lá).
function indiceDoProximoAviso(agenda, aPartirDeMs) {
  let i = 0;
  while (i < agenda.length && agenda[i].tMs < aPartirDeMs) i++;
  return i;
}

// Início do passo anterior/seguinte (botões voltar/avançar). Voltar com mais de 3 s no passo recomeça o mesmo passo.
function destinoDoSalto(seq, decorridoMs, direcao) {
  if (!seq.length) return 0;
  const pos = posicaoNoTempo(seq, decorridoMs);
  if (direcao > 0) return pos.idx >= seq.length - 1 ? seq[seq.length - 1].fimMs : seq[pos.idx + 1].inicioMs;
  if (pos.noPassoMs > 3000 || pos.idx === 0) return seq[pos.idx].inicioMs;
  return seq[pos.idx - 1].inicioMs;
}

// ---- Lista guardada (puras: a tela/serviço só grava) ----
function duplicarTimer(t) {
  const n = normalizarTimer(t);
  return { ...n, id: novoId(), nome: `${n.nome} (cópia)`.slice(0, LIMITES.nome + 8) };
}
function salvarNaLista(lista, timer) {
  const n = normalizarTimer(timer);
  const l = Array.isArray(lista) ? lista : [];
  const i = l.findIndex((x) => x.id === n.id);
  if (i >= 0) { const c = l.slice(); c[i] = n; return c; }
  return [n, ...l].slice(0, LIMITES.maxTimers);
}
function apagarDaLista(lista, id) {
  return (Array.isArray(lista) ? lista : []).filter((x) => x.id !== id);
}
function lerLista(bruto) {
  try {
    const v = typeof bruto === "string" ? JSON.parse(bruto) : bruto;
    return Array.isArray(v) ? v.map(normalizarTimer) : [];
  } catch (e) { return []; }
}

  // ----- src/domain/timerAulaRelogio.js (app 3f4b783, sem mudança) -----
// D444 -- relógio do Timer de Aula. Sem React e sem áudio: recebe o "agora" e os ganchos de aviso, então o teste anda o
// tempo à mão. O tempo decorrido vem SEMPRE do relógio do aparelho (agora() - início - pausas), nunca de contar ticks:
// se o JS atrasar (tela escura, segundo plano), o próximo tick calcula o tempo certo e o passo/contagem não "derrapam".

// Aviso que chega mais atrasado que isto (app congelado) é descartado: falar "3" quando já são 0 só confunde.
const ATRASO_MAXIMO_AVISO_MS = 1200;

function criarRelogio({ timer, agora = () => Date.now(), aoAviso = () => {}, aoMudarPasso = () => {}, aoFim = () => {} }) {
  const t = normalizarTimer(timer);
  const progressivo = t.progressivo;
  const seq = sequenciaDoTimer(t);
  const agenda = progressivo ? [] : agendaDeAvisos(t);
  const totalMs = seq.length ? seq[seq.length - 1].fimMs : 0;
  let acumulado = 0;      // ms já contados antes da última retomada
  let retomadoEm = null;  // instante da última retomada (null = parado/pausado)
  let proximo = 0;
  let passoAtual = -1;
  let terminou = false;

  const decorridoMs = () => acumulado + (retomadoEm == null ? 0 : Math.max(0, agora() - retomadoEm));

  function tick() {
    if (terminou) return;
    const d = decorridoMs();
    while (proximo < agenda.length && agenda[proximo].tMs <= d) {
      const ev = agenda[proximo++];
      if (ev.tipo !== "fim" && d - ev.tMs > ATRASO_MAXIMO_AVISO_MS) continue;
      if (ev.tipo === "fim") continue;
      try { aoAviso(ev); } catch (e) { /* um aviso que falha não derruba o timer */ }
    }
    if (!progressivo) {
      const pos = posicaoNoTempo(seq, d);
      if (pos.idx !== passoAtual) { passoAtual = pos.idx; try { aoMudarPasso(pos.idx, seq[pos.idx]); } catch (e) {} }
      if (pos.fim) {
        terminou = true; retomadoEm = null; acumulado = totalMs;
        try { aoFim(); } catch (e) {}
      }
    }
  }

  return {
    seq, agenda, totalMs, progressivo,
    decorridoMs,
    emAndamento: () => retomadoEm != null && !terminou,
    terminou: () => terminou,
    iniciar() { if (retomadoEm == null && !terminou) { retomadoEm = agora(); tick(); } },
    pausar() { if (retomadoEm != null) { acumulado = decorridoMs(); retomadoEm = null; } },
    retomar() { if (retomadoEm == null && !terminou) { retomadoEm = agora(); } },
    // direcao +1 = próximo passo, -1 = passo anterior (ou recomeça o atual se já passou de 3 s)
    saltar(direcao) {
      if (progressivo || terminou) return;
      const alvo = destinoDoSalto(seq, decorridoMs(), direcao);
      acumulado = Math.min(alvo, totalMs); if (retomadoEm != null) retomadoEm = agora();
      proximo = indiceDoProximoAviso(agenda, acumulado);
      passoAtual = -1;
      tick();
    },
    zerar() { acumulado = 0; retomadoEm = null; proximo = 0; passoAtual = -1; terminou = false; },
    tick,
  };
}

// 18/12 (teste da prévia 5, Android): com o app fora da tela quem avisa é o NATIVO (o mesmo da corrida guiada:
// som + voz do celular + vibração, com a tela bloqueada). Converte a agenda do timer, a partir de `decorridoMs`,
// na lista que o nativo aceita: [{ emMs, frase, som: "bipe" | "rugido_corre" | null, vibrar }], um item por instante.
function avisosParaNativo(agenda, decorridoMs, agoraMs, fraseFim = "Acabou! Parabéns, Fera!") {
  const porT = new Map();
  for (const ev of agenda || []) {
    if (ev.tMs <= decorridoMs) continue;
    if (ev.tipo !== "voz" && ev.tipo !== "som" && ev.tipo !== "fim") continue;
    const x = porT.get(ev.tMs) || { emMs: agoraMs + (ev.tMs - decorridoMs), frase: "", som: null, vibrar: false };
    if (ev.tipo === "voz") x.frase = x.frase ? `${x.frase}. ${ev.frase}` : ev.frase;
    if (ev.tipo === "som") { x.som = x.som || "bipe"; x.vibrar = true; }
    if (ev.tipo === "fim") { x.som = "rugido_corre"; x.frase = fraseFim; x.vibrar = true; }
    porT.set(ev.tMs, x);
  }
  return Array.from(porT.values()).sort((a, b) => a.emMs - b.emMs);
}

  // ----- src/services/timerAulaVozesArquivos.js (gerado no app; início e duração de cada fala, em ms) -----
  var TRECHOS_VOZ = {
  masculina: {
    prepare_se: [500, 920],
    tres: [1920, 680],
    dois: [3100, 720],
    um: [4320, 480],
    metade: [5300, 1060],
    faltam_dez_segundos: [6860, 1480],
    a_seguir: [8840, 760],
    vai_fera: [10100, 900],
    descanso: [11500, 900],
    troca: [12900, 640],
    volta_a_calma: [14040, 1100],
    minuto: [15640, 900],
    pedala_forte: [17040, 1020],
    pedala_leve: [18560, 1020],
    pula_fera: [20080, 860],
    respira: [21440, 1100],
    abdominal: [23040, 860],
    prancha: [24400, 680],
    obliquo: [25580, 780],
    infra: [26860, 660],
    corre: [28020, 600],
    caminha: [29120, 680],
    rema_forte: [30300, 920],
    rema_leve: [31720, 1020],
    round: [33240, 680],
    intervalo: [34420, 820],
    o_maximo_de_voltas: [35740, 1420],
    estacao_1: [37660, 860],
    estacao_2: [39020, 960],
    estacao_3: [40480, 1000],
    estacao_4: [41980, 960],
    estacao_5: [43440, 960],
    estacao_6: [44900, 960],
    posicao_1: [46360, 840],
    posicao_2: [47700, 960],
    posicao_3: [49160, 960],
    posicao_4: [50620, 980],
    posicao_5: [52100, 880],
    posicao_6: [53480, 980],
    posicao_7: [54960, 1000],
    posicao_8: [56460, 920],
    posicao_9: [57880, 920],
    posicao_10: [59300, 820],
  },
  feminina: {
    prepare_se: [500, 940],
    tres: [1940, 840],
    dois: [3280, 1060],
    um: [4840, 560],
    metade: [5900, 880],
    faltam_dez_segundos: [7280, 1560],
    a_seguir: [9340, 780],
    vai_fera: [10620, 940],
    descanso: [12060, 1000],
    troca: [13560, 800],
    volta_a_calma: [14860, 1200],
    minuto: [16560, 760],
    pedala_forte: [17820, 1080],
    pedala_leve: [19400, 1100],
    pula_fera: [21000, 920],
    respira: [22420, 880],
    abdominal: [23800, 860],
    prancha: [25160, 820],
    obliquo: [26480, 800],
    infra: [27780, 720],
    corre: [29000, 760],
    caminha: [30260, 800],
    rema_forte: [31560, 1020],
    rema_leve: [33080, 980],
    round: [34560, 780],
    intervalo: [35840, 920],
    o_maximo_de_voltas: [37260, 1520],
    estacao_1: [39280, 920],
    estacao_2: [40700, 1120],
    estacao_3: [42320, 1160],
    estacao_4: [43980, 1120],
    estacao_5: [45600, 1080],
    estacao_6: [47180, 1020],
    posicao_1: [48700, 920],
    posicao_2: [50120, 1060],
    posicao_3: [51680, 1060],
    posicao_4: [53240, 1080],
    posicao_5: [54820, 1060],
    posicao_6: [56380, 1120],
    posicao_7: [58000, 1140],
    posicao_8: [59640, 1040],
    posicao_9: [61180, 1060],
    posicao_10: [62740, 910],
  },
};


  // =============================================================
  // Parte do SITE (navegador): guardar, som, voz e as 3 telas (lista, editor, rodando).
  // Igual ao app: os timers ficam SÓ neste aparelho/navegador (no app: AsyncStorage; aqui: localStorage), sem servidor.
  // Igual ao app (21/12): só funciona com a tela ligada e a aba aberta; o que passar com a aba escondida é descartado.
  // =============================================================
  var CHAVE_TIMERS_AULA = "ferafit.timerAula.v1";
  var BASE_SOM = "assets/sons/timer/";
  var BASE_ARTE = "assets/img/timer/";
  var DURACAO_FESTA_MS = 10000;
  var TEXTO_TELA_LIGADA = "Deixe a tela ligada durante a aula.";

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  // ---------- guardar (puras do app + localStorage) ----------
  function listarTimers() {
    try { return lerLista(global.localStorage.getItem(CHAVE_TIMERS_AULA)); } catch (e) { return []; }
  }
  function gravar(lista) {
    try { global.localStorage.setItem(CHAVE_TIMERS_AULA, JSON.stringify(lista)); return true; } catch (e) { return false; }
  }
  function salvarTimer(timer) { var lista = salvarNaLista(listarTimers(), timer); return { ok: gravar(lista), lista: lista }; }
  function apagarTimer(id) { var lista = apagarDaLista(listarTimers(), id); return { ok: gravar(lista), lista: lista }; }

  // ---------- áudio (Web Audio: o trecho da voz sai no ponto exato do arquivo, como no app) ----------
  var ctx = null;
  var buffers = {};
  var tocando = [];
  function audio() {
    if (!ctx) {
      var C = global.AudioContext || global.webkitAudioContext;
      if (!C) { return null; }
      ctx = new C();
    }
    if (ctx.state === "suspended" && ctx.resume) { ctx.resume(); }
    return ctx;
  }
  function carregar(nome) {
    if (buffers[nome]) { return buffers[nome]; }
    var a = audio();
    if (!a || !global.fetch) { return Promise.resolve(null); }
    buffers[nome] = global.fetch(BASE_SOM + nome + ".mp3")
      .then(function (r) { return r.arrayBuffer(); })
      .then(function (b) { return new Promise(function (ok, erro) { a.decodeAudioData(b, ok, erro); }); })
      .catch(function () { buffers[nome] = null; return null; });
    return buffers[nome];
  }
  // Toca o arquivo `nome` (inteiro ou um trecho [iniMs, durMs]); devolve uma promessa que resolve no fim.
  function tocarArquivo(nome, volume, iniMs, durMs) {
    return carregar(nome).then(function (buf) {
      var a = audio();
      if (!buf || !a) { return; }
      var g = a.createGain(); g.gain.value = Math.min(1, Math.max(0, volume == null ? 1 : volume));
      var s = a.createBufferSource(); s.buffer = buf; s.connect(g); g.connect(a.destination);
      return new Promise(function (ok) {
        s.onended = function () { tocando = tocando.filter(function (x) { return x !== s; }); ok(); };
        tocando.push(s);
        if (iniMs != null) { s.start(0, iniMs / 1000, durMs / 1000); } else { s.start(0); }
      });
    });
  }
  function pararVoz() {
    tocando.slice().forEach(function (s) { try { s.stop(); } catch (e) {} });
    tocando = [];
    try { if (global.speechSynthesis) { global.speechSynthesis.cancel(); } } catch (e) {}
  }
  function falarCelular(frase, volume) {
    try {
      if (!global.speechSynthesis || !global.SpeechSynthesisUtterance) { return; }
      var u = new global.SpeechSynthesisUtterance(String(frase));
      u.lang = "pt-BR"; u.volume = Math.min(1, Math.max(0, volume));
      var v = (global.speechSynthesis.getVoices() || []).filter(function (x) { return /^pt(-|_)BR/i.test(x.lang); })[0];
      if (v) { u.voice = v; }
      global.speechSynthesis.speak(u);
    } catch (e) {}
  }
  var ESPERA_ENTRE_PARTES_MS = 120;
  // Igual ao app: fala gravada (Masculina/Feminina) ou, sem gravação ou com "Do celular", a voz do aparelho.
  function falarNoTimer(frase, opc) {
    var voz = (opc && opc.voz) || VOZ_PADRAO;
    var volume = opc && opc.volume != null ? opc.volume : 1;
    var trechos = voz !== "celular" ? TRECHOS_VOZ[voz] : null;
    var partes = trechos ? partesGravadas(frase, Object.keys(trechos)) : null;
    if (!partes) { falarCelular(frase, volume); return; }
    var i = 0;
    (function proxima() {
      if (i >= partes.length) { return; }
      var t = trechos[partes[i++]];
      tocarArquivo(voz, volume, t[0], t[1]).then(function () { if (i < partes.length) { setTimeout(proxima, ESPERA_ENTRE_PARTES_MS); } });
    })();
  }
  function tocarSomDoTimer(id, volume) { return tocarArquivo(id, volume); }
  function vibrar(p) { try { if (global.navigator && global.navigator.vibrate) { global.navigator.vibrate(p); } } catch (e) {} }
  var naFrente = function () { return !global.document || global.document.visibilityState !== "hidden"; };
  function executarAviso(ev, timer) {
    if (!naFrente()) { return; }
    var v = (timer && timer.volumes) || { geral: 1, voz: 1, sons: 1 };
    try {
      if (ev.tipo === "som") { tocarSomDoTimer(ev.som, v.geral * v.sons); }
      else if (ev.tipo === "tique") { tocarSomDoTimer(SOM_TIQUE.id, v.geral * v.sons * 0.7); }
      else if (ev.tipo === "voz") { if (v.geral * v.voz > 0) { falarNoTimer(ev.frase, { voz: timer && timer.voz, volume: Math.min(1, v.geral * v.voz) }); } }
      else if (ev.tipo === "vibra") { vibrar([0, 250, 120, 250]); }
    } catch (e) { /* um aviso que falha não derruba o timer */ }
  }
  function avisoDeFim(timer) {
    if (!naFrente()) { return; }
    var v = (timer && timer.volumes) || { geral: 1, sons: 1 };
    if (timer && timer.festa !== false) {
      tocarArquivo(timer.voz === "feminina" ? "festa_feminina" : "festa_masculina", Math.min(1, v.geral));
      vibrar([0, 300, 120, 300, 120, 600]);
      return;
    }
    tocarSomDoTimer("gongo", v.geral * v.sons);
    vibrar([0, 400, 150, 400]);
  }

  // ---------- tela acesa (Wake Lock, quando o navegador tem) ----------
  var trava = null;
  function manterTelaAcesa(ligar) {
    try {
      if (ligar) {
        if (!trava && global.navigator && global.navigator.wakeLock) {
          global.navigator.wakeLock.request("screen").then(function (t) { trava = t; t.addEventListener && t.addEventListener("release", function () { trava = null; }); }).catch(function () {});
        }
      } else if (trava) { trava.release(); trava = null; }
    } catch (e) {}
  }

  // ---------- estilos ----------
  var CARTAO = "background:var(--card);border:1px solid var(--card-border);border-radius:16px;padding:14px;";
  var BTN = "display:inline-flex;align-items:center;justify-content:center;gap:6px;height:44px;padding:0 16px;border-radius:22px;font-family:inherit;font-weight:700;font-size:0.9rem;cursor:pointer;";
  var BTN_LARANJA = BTN + "background:var(--laranja);color:#140C06;border:1px solid var(--laranja);";
  var BTN_CONTORNO = BTN + "background:transparent;color:var(--texto);border:1px solid var(--card-border);";
  var ICONE = {
    play: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
    playG: '<svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    tras: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 6h2v12H6zM9.5 12 18 18V6z"/></svg>',
    frente: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z"/></svg>',
    zerar: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4"/></svg>',
    fechar: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    lista: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
    lapis: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>'
  };

  function confirmar(alvo, titulo, texto, rotuloSim, aoSim, rotuloNao) {
    var fundo = document.createElement("div");
    fundo.setAttribute("role", "dialog");
    fundo.setAttribute("aria-modal", "true");
    fundo.style.cssText = "position:fixed;inset:0;z-index:10001;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;padding:20px;";
    fundo.innerHTML = '<div style="' + CARTAO + 'max-width:360px;width:100%;background:#1A1714;color:#fff;">' +
      '<strong style="font-size:1.05rem;">' + esc(titulo) + '</strong><p style="color:#ffffffcc;margin:8px 0 16px;">' + esc(texto) + '</p>' +
      '<div style="display:flex;gap:10px;justify-content:flex-end;"><button type="button" data-nao style="' + BTN_CONTORNO + 'color:#fff;">' + esc(rotuloNao || "Não") + '</button>' +
      '<button type="button" data-sim style="' + BTN + 'background:#EF4444;color:#fff;border:1px solid #EF4444;">' + esc(rotuloSim) + '</button></div></div>';
    fundo.querySelector("[data-nao]").addEventListener("click", function () { fundo.remove(); });
    fundo.querySelector("[data-sim]").addEventListener("click", function () { fundo.remove(); aoSim(); });
    (alvo || document.body).appendChild(fundo);
    fundo.querySelector("[data-nao]").focus();
  }

  // ---------- tela 1: lista (Meus timers + Modelos prontos) ----------
  function renderLista(alvo) {
    var lista = listarTimers();
    var h = '<h2 style="font-size:1.05rem;font-weight:800;margin:0 0 4px;">Timer de Aula</h2>' +
      '<p style="color:var(--texto-secundario);font-size:0.86rem;margin:0 0 12px;">Para aula em grupo: no tempo certo o timer toca um som e fala cada intervalo. Os timers ficam salvos neste navegador.</p>' +
      '<div style="margin-bottom:16px;"><button type="button" id="ta-novo" style="' + BTN_LARANJA + '">+ Novo timer</button></div>' +
      '<h3 style="font-size:0.8rem;letter-spacing:0.06em;text-transform:uppercase;color:var(--texto-secundario);margin:0 0 8px;">Meus timers</h3>';
    if (!lista.length) { h += '<p style="color:var(--texto-secundario);margin:0 0 16px;">Nenhum ainda. Toque num modelo abaixo para usar, ou em “Novo timer”.</p>'; }
    lista.forEach(function (t) {
      h += '<div style="' + CARTAO + 'margin-bottom:8px;" data-id="' + esc(t.id) + '">' +
        '<button type="button" data-acao="iniciar" aria-label="Iniciar ' + esc(t.nome) + '" style="all:unset;cursor:pointer;display:flex;align-items:center;gap:12px;width:100%;min-height:48px;">' +
        '<span style="width:12px;align-self:stretch;border-radius:6px;background:' + esc(t.cor) + ';"></span>' +
        '<span style="flex:1;min-width:0;"><strong style="display:block;overflow-wrap:anywhere;">' + esc(t.nome) + '</strong><span style="color:var(--texto-secundario);font-size:0.84rem;">' +
        (t.progressivo ? "Cronômetro livre" : esc(rotuloTempo(totalSegundos(t))) + " min no total") + '</span></span>' +
        '<span style="width:40px;height:40px;border-radius:20px;background:var(--laranja);color:#140C06;display:flex;align-items:center;justify-content:center;">' + ICONE.play + '</span></button>' +
        '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">' +
        '<button type="button" data-acao="editar" style="' + BTN_CONTORNO + '">Editar</button>' +
        '<button type="button" data-acao="duplicar" style="' + BTN_CONTORNO + '">Duplicar</button>' +
        '<button type="button" data-acao="apagar" style="' + BTN_CONTORNO + '">Apagar</button></div></div>';
    });
    h += '<h3 style="font-size:0.8rem;letter-spacing:0.06em;text-transform:uppercase;color:var(--texto-secundario);margin:18px 0 8px;">Modelos prontos</h3>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;">';
    MODELOS_PRONTOS.forEach(function (m) {
      var t = normalizarTimer(m.faz());
      h += '<div style="position:relative;height:168px;border-radius:16px;overflow:hidden;background:var(--card);border:1px solid var(--card-border);">' +
        '<span style="position:absolute;left:0;top:0;bottom:0;width:5px;background:' + esc(t.cor) + ';"></span>' +
        '<img src="' + BASE_ARTE + esc(m.arte) + '.webp" alt="" loading="lazy" style="position:absolute;right:-10px;bottom:-6px;width:118px;height:118px;object-fit:contain;pointer-events:none;">' +
        '<button type="button" data-modelo="' + esc(m.id) + '" data-acao="iniciar" aria-label="Iniciar ' + esc(t.nome) + '" style="all:unset;cursor:pointer;position:absolute;inset:0;padding:12px 12px 12px 16px;display:flex;flex-direction:column;">' +
        '<strong style="max-width:calc(100% - 40px);">' + esc(t.nome) + '</strong>' +
        '<span style="color:var(--texto-secundario);font-size:0.78rem;margin-top:2px;max-width:55%;">' + esc(m.resumo) + '</span><span style="flex:1;"></span>' +
        '<span style="display:flex;align-items:center;gap:6px;color:var(--laranja);font-weight:800;font-size:0.8rem;"><span style="width:30px;height:30px;border-radius:15px;background:var(--laranja);color:#140C06;display:flex;align-items:center;justify-content:center;">' + ICONE.play + '</span>' +
        (t.progressivo ? "livre" : esc(rotuloTempo(totalSegundos(t))) + " min") + '</span></button>' +
        '<button type="button" data-modelo="' + esc(m.id) + '" data-acao="copia" aria-label="Editar uma cópia de ' + esc(t.nome) + '" style="position:absolute;top:8px;right:8px;width:32px;height:32px;border-radius:16px;background:var(--fundo, #0B0908);color:var(--texto);border:1px solid var(--card-border);display:flex;align-items:center;justify-content:center;cursor:pointer;">' + ICONE.lapis + '</button></div>';
    });
    h += "</div>";
    alvo.innerHTML = h;
    var doModelo = function (id) { var m = MODELOS_PRONTOS.filter(function (x) { return x.id === id; })[0]; return normalizarTimer(Object.assign({}, m.faz(), { id: novoId() })); };
    alvo.querySelector("#ta-novo").addEventListener("click", function () {
      renderEditor(alvo, normalizarTimer(Object.assign({}, modeloTabata(), { nome: "Meu timer", id: novoId() })), true);
    });
    alvo.querySelectorAll("[data-modelo]").forEach(function (b) {
      b.addEventListener("click", function (e) {
        e.stopPropagation();
        var t = doModelo(b.getAttribute("data-modelo"));
        if (b.getAttribute("data-acao") === "copia") { renderEditor(alvo, t, true); } else { abrirRodando(t, function () { renderLista(alvo); }); }
      });
    });
    alvo.querySelectorAll("[data-id]").forEach(function (card) {
      var id = card.getAttribute("data-id");
      var t = lista.filter(function (x) { return x.id === id; })[0];
      card.querySelectorAll("[data-acao]").forEach(function (b) {
        b.addEventListener("click", function () {
          var a = b.getAttribute("data-acao");
          if (a === "iniciar") { abrirRodando(t, function () { renderLista(alvo); }); }
          else if (a === "editar") { renderEditor(alvo, t, false); }
          else if (a === "duplicar") { salvarTimer(duplicarTimer(t)); renderLista(alvo); }
          else if (a === "apagar") { confirmar(null, "Apagar este timer?", "“" + t.nome + "” será apagado.", "Apagar", function () { apagarTimer(t.id); renderLista(alvo); }); }
        });
      });
    });
  }

  // ---------- tela 2: editor (mesmos campos e limites do app) ----------
  function renderEditor(alvo, timer, novo) {
    var t = normalizarTimer(timer);
    var fmt = function (s) { return rotuloTempo(s); };
    function passoHtml(chave, rotulo, valor, formato) {
      return '<div style="display:flex;align-items:center;min-height:52px;gap:8px;"><span style="flex:1;">' + esc(rotulo) + '</span>' +
        '<button type="button" data-passo="' + chave + '" data-d="-1" aria-label="Diminuir ' + esc(rotulo) + '" style="width:44px;height:44px;border-radius:22px;border:1px solid var(--card-border);background:var(--card);color:var(--texto);font-size:1.3rem;cursor:pointer;">−</button>' +
        '<strong style="min-width:64px;text-align:center;">' + esc(formato ? formato(valor) : String(valor)) + '</strong>' +
        '<button type="button" data-passo="' + chave + '" data-d="1" aria-label="Aumentar ' + esc(rotulo) + '" style="width:44px;height:44px;border-radius:22px;border:1px solid var(--card-border);background:var(--card);color:var(--texto);font-size:1.3rem;cursor:pointer;">+</button></div>';
    }
    function coresHtml(chave, valor) {
      return '<div style="display:flex;flex-wrap:wrap;gap:10px;margin:6px 0;">' + CORES_TIMER.map(function (c) {
        return '<button type="button" data-cor="' + chave + '" data-v="' + c + '" aria-label="Cor ' + c + '" aria-pressed="' + (valor === c) + '" style="width:36px;height:36px;border-radius:18px;background:' + c + ';cursor:pointer;border:' + (valor === c ? "3px solid #fff" : "0") + ';"></button>';
      }).join("") + "</div>";
    }
    function chaveHtml(chave, rotulo, valor) {
      return '<label style="display:flex;align-items:center;min-height:48px;gap:10px;cursor:pointer;"><span style="flex:1;">' + esc(rotulo) + '</span>' +
        '<input type="checkbox" data-chave="' + chave + '"' + (valor ? " checked" : "") + ' style="width:22px;height:22px;accent-color:var(--laranja);"></label>';
    }
    var campo = "width:100%;box-sizing:border-box;height:44px;border-radius:10px;border:1px solid var(--card-border);background:var(--card);color:var(--texto);padding:0 12px;font:inherit;";
    var secao = function (txt) { return '<h3 style="font-size:0.8rem;letter-spacing:0.06em;text-transform:uppercase;color:var(--texto-secundario);margin:20px 0 6px;">' + esc(txt) + "</h3>"; };

    function desenhar() {
      var problema = problemaDoTimer(t);
      var h = '<button type="button" id="te-voltar" style="' + BTN_CONTORNO + 'margin-bottom:10px;">Voltar</button>' +
        '<h2 style="font-size:1.05rem;font-weight:800;margin:0 0 10px;">' + (novo ? "Novo timer" : "Editar timer") + "</h2>" +
        '<label style="display:block;font-size:0.82rem;color:var(--texto-secundario);margin-bottom:4px;">Nome</label>' +
        '<input id="te-nome" maxlength="' + LIMITES.nome + '" value="' + esc(t.nome) + '" style="' + campo + '">' +
        '<p style="font-size:0.82rem;color:var(--texto-secundario);margin:10px 0 0;">Cor</p>' + coresHtml("timer", t.cor);
      if (!t.progressivo) {
        h += '<p style="color:var(--texto-secundario);margin:8px 0 0;">Tempo total: <span id="te-total">' + esc(rotuloTempo(totalSegundos(t))) + "</span> min</p>" +
          secao("Antes de começar") + passoHtml("preparar", "Preparar", t.preparar, function (v) { return v ? v + " s" : "sem"; });
        t.series.forEach(function (s, i) {
          h += '<div style="' + CARTAO + 'margin-top:12px;"><div style="display:flex;align-items:center;"><strong style="flex:1;">Série ' + (i + 1) + '</strong>' +
            '<button type="button" data-del-serie="' + i + '" style="' + BTN_CONTORNO + 'height:36px;">Apagar série</button></div>' +
            '<label style="display:block;font-size:0.82rem;color:var(--texto-secundario);margin:8px 0 4px;">Nome da série</label>' +
            '<input data-nome-serie="' + i + '" maxlength="' + LIMITES.nome + '" value="' + esc(s.nome) + '" style="' + campo + '">' +
            passoHtml("rondas:" + i, "Rondas", s.rondas);
          s.intervalos.forEach(function (v, j) {
            h += '<div style="border-top:1px solid var(--card-border);padding-top:10px;margin-top:8px;"><div style="display:flex;align-items:center;gap:8px;">' +
              '<span style="width:14px;height:14px;border-radius:7px;background:' + esc(v.cor) + ';"></span><strong style="flex:1;">Intervalo ' + (j + 1) + '</strong>' +
              '<button type="button" data-del-int="' + i + ":" + j + '" aria-label="Apagar intervalo" style="' + BTN_CONTORNO + 'height:36px;">Apagar</button></div>' +
              '<label style="display:block;font-size:0.82rem;color:var(--texto-secundario);margin:8px 0 4px;">Nome</label>' +
              '<input data-nome-int="' + i + ":" + j + '" maxlength="' + LIMITES.nome + '" value="' + esc(v.nome) + '" style="' + campo + '">' +
              passoHtml("min:" + i + ":" + j, "Minutos", Math.floor(v.seg / 60), function (x) { return x + " min"; }) +
              passoHtml("seg:" + i + ":" + j, "Segundos", v.seg % 60, function (x) { return x + " s"; }) +
              coresHtml("int:" + i + ":" + j, v.cor) +
              '<p style="font-size:0.82rem;color:var(--texto-secundario);margin:4px 0 6px;">Som (toque para ouvir)</p><div style="display:flex;flex-wrap:wrap;gap:8px;">' +
              SONS_TIMER.map(function (so) {
                var on = v.som === so.id;
                return '<button type="button" data-som="' + i + ":" + j + '" data-v="' + so.id + '" aria-pressed="' + on + '" style="min-height:40px;padding:0 12px;border-radius:20px;cursor:pointer;font:inherit;font-size:0.84rem;color:var(--texto);' +
                  (on ? "border:2px solid var(--laranja);background:#2A1A10;font-weight:700;" : "border:2px solid var(--card-border);background:transparent;") + '">' + esc(so.nome) + "</button>";
              }).join("") + "</div></div>";
          });
          h += '<button type="button" data-add-int="' + i + '" style="' + BTN_CONTORNO + 'margin-top:12px;width:100%;">+ Adicionar intervalo</button></div>';
        });
        h += '<button type="button" id="te-add-serie" style="' + BTN_CONTORNO + 'margin-top:12px;width:100%;">+ Adicionar série</button>' +
          secao("Repetições e fim") + passoHtml("ciclos", "Ciclos (repete todas as séries)", t.ciclos) +
          passoHtml("relaxe", "Volta à calma (no fim)", t.relaxe, function (v) { return v ? rotuloTempo(v) + " min" : "sem"; });
      } else {
        h += '<p style="color:var(--texto-secundario);margin:8px 0 0;">Cronômetro livre: conta o tempo para cima, sem intervalos.</p>';
      }
      h += secao("Voz") + '<div style="display:flex;gap:8px;">' + VOZES_TIMER.map(function (vz) {
        var on = t.voz === vz.id;
        return '<button type="button" data-voz="' + vz.id + '" aria-pressed="' + on + '" style="flex:1;height:48px;border-radius:12px;cursor:pointer;font:inherit;font-weight:700;' +
          (on ? "background:var(--laranja);color:#000;border:1.5px solid var(--laranja);" : "background:transparent;color:var(--texto);border:1.5px solid var(--card-border);") + '">' + esc(vz.nome) + "</button>";
      }).join("") + '</div><p style="font-size:0.82rem;color:var(--texto-secundario);margin:6px 0 0;">Toque para ouvir. Nome de intervalo criado por você sai na voz do aparelho.</p>' +
        secao("Avisos de voz") +
        chaveHtml("contagem", "Contagem 3, 2, 1", t.avisos.contagem) +
        chaveHtml("faltam10", "“Faltam dez segundos”", t.avisos.faltam10) +
        chaveHtml("metade", "“Metade”", t.avisos.metade) +
        chaveHtml("nomeDoIntervalo", "Nome do intervalo", t.avisos.nomeDoIntervalo) +
        chaveHtml("tique", "Tique-taque a cada segundo", t.avisos.tique) +
        chaveHtml("vibracao", "Vibração a cada troca (celular)", t.avisos.vibracao) +
        chaveHtml("festa", "Festa no fim (ACABOOOU! com palmas e fogos)", t.festa) +
        secao("Volume") +
        passoHtml("vol:geral", "Geral", Math.round(t.volumes.geral * 100), function (v) { return v + "%"; }) +
        passoHtml("vol:voz", "Voz", Math.round(t.volumes.voz * 100), function (v) { return v + "%"; }) +
        passoHtml("vol:sons", "Sons", Math.round(t.volumes.sons * 100), function (v) { return v + "%"; }) +
        '<p id="te-problema" role="alert" style="color:#F87171;font-size:0.86rem;min-height:1.2em;margin:14px 0 6px;">' + esc(problema || "") + "</p>" +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;"><button type="button" id="te-iniciar" style="' + BTN_LARANJA + 'flex:1;min-width:160px;"' + (problema ? " disabled" : "") + '>Salvar e iniciar</button>' +
        '<button type="button" id="te-salvar" style="' + BTN_CONTORNO + 'flex:1;min-width:160px;"' + (problema ? " disabled" : "") + ">Salvar</button></div>";
      alvo.innerHTML = h;
      ligar();
    }
    var redesenhar = function () { var y = global.scrollY; desenhar(); global.scrollTo(0, y); };
    function ligar() {
      var q = function (s) { return alvo.querySelectorAll(s); };
      alvo.querySelector("#te-voltar").addEventListener("click", function () { renderLista(alvo); });
      alvo.querySelector("#te-nome").addEventListener("input", function (e) { t.nome = e.target.value; });
      q("[data-nome-serie]").forEach(function (el) { el.addEventListener("input", function () { t.series[+el.getAttribute("data-nome-serie")].nome = el.value; }); });
      q("[data-nome-int]").forEach(function (el) { el.addEventListener("input", function () { var p = el.getAttribute("data-nome-int").split(":"); t.series[+p[0]].intervalos[+p[1]].nome = el.value; }); });
      q("[data-passo]").forEach(function (b) {
        b.addEventListener("click", function () {
          var k = b.getAttribute("data-passo").split(":"), d = +b.getAttribute("data-d");
          var lim = function (v, min, max) { return Math.min(max, Math.max(min, v)); };
          if (k[0] === "preparar") { t.preparar = lim(t.preparar + d * 5, 0, LIMITES.preparar); }
          else if (k[0] === "rondas") { var s = t.series[+k[1]]; s.rondas = lim(s.rondas + d, 1, LIMITES.rondas); }
          else if (k[0] === "min") { var v = t.series[+k[1]].intervalos[+k[2]]; v.seg = Math.max(1, lim(Math.floor(v.seg / 60) + d, 0, 120) * 60 + (v.seg % 60)); }
          else if (k[0] === "seg") { var w = t.series[+k[1]].intervalos[+k[2]]; w.seg = Math.max(1, Math.floor(w.seg / 60) * 60 + lim((w.seg % 60) + d * 5, 0, 55)); }
          else if (k[0] === "ciclos") { t.ciclos = lim(t.ciclos + d, 1, LIMITES.ciclos); }
          else if (k[0] === "relaxe") { t.relaxe = lim(t.relaxe + d * 15, 0, LIMITES.relaxe); }
          else if (k[0] === "vol") { t.volumes[k[1]] = lim(Math.round(t.volumes[k[1]] * 100) + d * 10, 0, 100) / 100; }
          redesenhar();
        });
      });
      q("[data-cor]").forEach(function (b) {
        b.addEventListener("click", function () {
          var k = b.getAttribute("data-cor").split(":"), c = b.getAttribute("data-v");
          if (k[0] === "timer") { t.cor = c; } else { t.series[+k[1]].intervalos[+k[2]].cor = c; }
          redesenhar();
        });
      });
      q("[data-som]").forEach(function (b) {
        b.addEventListener("click", function () {
          var k = b.getAttribute("data-som").split(":"), id = b.getAttribute("data-v");
          t.series[+k[0]].intervalos[+k[1]].som = id;
          tocarSomDoTimer(id, t.volumes.geral * t.volumes.sons);
          redesenhar();
        });
      });
      q("[data-voz]").forEach(function (b) {
        b.addEventListener("click", function () { t.voz = b.getAttribute("data-voz"); falarNoTimer(NOME_ESFORCO, { voz: t.voz, volume: t.volumes.geral * t.volumes.voz }); redesenhar(); });
      });
      q("[data-chave]").forEach(function (el) {
        el.addEventListener("change", function () { var k = el.getAttribute("data-chave"); if (k === "festa") { t.festa = el.checked; } else { t.avisos[k] = el.checked; } });
      });
      q("[data-add-int]").forEach(function (b) {
        b.addEventListener("click", function () {
          var s = t.series[+b.getAttribute("data-add-int")];
          if (s.intervalos.length < LIMITES.intervalos) { s.intervalos.push({ nome: "Intervalo " + (s.intervalos.length + 1), seg: 30, cor: CORES_TIMER[s.intervalos.length % CORES_TIMER.length], som: "apito" }); }
          redesenhar();
        });
      });
      q("[data-del-int]").forEach(function (b) {
        b.addEventListener("click", function () {
          var k = b.getAttribute("data-del-int").split(":");
          t.series[+k[0]].intervalos.splice(+k[1], 1);
          t.series = t.series.filter(function (s) { return s.intervalos.length > 0; });
          redesenhar();
        });
      });
      q("[data-del-serie]").forEach(function (b) {
        b.addEventListener("click", function () {
          var i = +b.getAttribute("data-del-serie");
          confirmar(null, "Apagar a série?", t.series[i].nome + " e seus intervalos.", "Apagar", function () { t.series.splice(i, 1); redesenhar(); });
        });
      });
      var add = alvo.querySelector("#te-add-serie");
      if (add) {
        add.addEventListener("click", function () {
          if (t.series.length < LIMITES.series) { t.series.push({ nome: "Série " + (t.series.length + 1), rondas: 1, intervalos: [{ nome: NOME_ESFORCO, seg: 30, cor: "#EF4444", som: "apito" }] }); }
          redesenhar();
        });
      }
      var salvar = function (iniciar) {
        var problema = problemaDoTimer(t);
        if (problema) { alvo.querySelector("#te-problema").textContent = problema; return; }
        var n = normalizarTimer(t);
        var r = salvarTimer(n);
        if (!r.ok) { alvo.querySelector("#te-problema").textContent = "Não deu para salvar. Tente de novo."; return; }
        renderLista(alvo);
        if (iniciar) { abrirRodando(n, function () { renderLista(alvo); }); }
      };
      alvo.querySelector("#te-iniciar").addEventListener("click", function () { salvar(true); });
      alvo.querySelector("#te-salvar").addEventListener("click", function () { salvar(false); });
    }
    desenhar();
    global.scrollTo(0, Math.max(0, alvo.getBoundingClientRect().top + global.scrollY - 90));
  }

  // ---------- tela 3: timer rodando (tela cheia, cor do intervalo) ----------
  var aberto = null;
  function abrirRodando(timerBruto, aoFechar) {
    if (aberto) { aberto.fechar(); }
    var timer = normalizarTimer(timerBruto);
    var fase = "pronto"; // pronto | rodando | pausado | fim
    var verLista = false;
    var r = criarRelogio({
      timer: timer,
      aoAviso: function (ev) { executarAviso(ev, timer); },
      aoFim: function () { avisoDeFim(timer); fase = "fim"; manterTelaAcesa(false); desenhar(); }
    });
    var el = document.createElement("div");
    el.id = "timer-aula-rodando";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "Timer " + timer.nome);
    el.style.cssText = "position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;padding:12px 16px 14px;color:#fff;font-family:inherit;transition:background-color .25s;";
    document.body.appendChild(el);
    var anteriorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    var relogioId = null;
    function rodar(ligar) {
      if (relogioId) { clearInterval(relogioId); relogioId = null; }
      if (ligar) { relogioId = setInterval(function () { r.tick(); desenhar(); }, 100); }
    }
    function aoVisibilidade() {
      if (document.visibilityState === "hidden") { pararVoz(); }
      else { if (fase === "rodando") { manterTelaAcesa(true); } r.tick(); desenhar(); }
    }
    document.addEventListener("visibilitychange", aoVisibilidade);
    function fechar() {
      rodar(false); pararVoz(); manterTelaAcesa(false);
      document.removeEventListener("visibilitychange", aoVisibilidade);
      document.removeEventListener("keydown", teclas);
      document.body.style.overflow = anteriorOverflow;
      el.remove(); aberto = null;
      if (aoFechar) { aoFechar(); }
    }
    function comecar() { audio(); carregar(timer.voz === "feminina" ? "feminina" : "masculina"); r.iniciar(); fase = "rodando"; manterTelaAcesa(true); rodar(true); desenhar(); }
    function pausar() { r.pausar(); pararVoz(); fase = "pausado"; rodar(false); desenhar(); }
    function continuar() { r.retomar(); fase = "rodando"; rodar(true); desenhar(); }
    function saltar(d) { r.saltar(d); desenhar(); }
    function sair() {
      if (fase === "pronto" || fase === "fim") { fechar(); return; }
      pausar();
      confirmar(el, "Parar o timer?", "O tempo volta ao começo se você sair.", "Parar e sair", fechar, "Continuar");
    }
    function recomecar() { r.zerar(); fase = "pronto"; desenhar(); }
    function teclas(e) {
      if (e.key === "Escape") { sair(); }
      else if (e.key === " " && e.target === document.body) { e.preventDefault(); if (fase === "rodando") { pausar(); } else if (fase === "pausado") { continuar(); } else if (fase === "pronto") { comecar(); } }
    }
    document.addEventListener("keydown", teclas);

    var botao = function (acao, icone, rotulo, grande) {
      var s = grande ? 84 : 56;
      return '<button type="button" data-r="' + acao + '" aria-label="' + esc(rotulo) + '" style="width:' + s + "px;height:" + s + 'px;border-radius:50%;border:0;background:rgba(0,0,0,0.28);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;">' + icone + "</button>";
    };
    var ultimoHtml = "";
    function desenhar() {
      var d = r.decorridoMs();
      var prog = r.progressivo;
      var pos = prog ? null : posicaoNoTempo(r.seq, d);
      var passo = prog ? null : r.seq[Math.max(0, pos.idx)];
      var proximo = prog || !passo ? null : r.seq[pos.idx + 1];
      var fim = fase === "fim";
      var cor = prog ? timer.cor : fim ? "#4ADE80" : (passo ? passo.cor : timer.cor);
      var segundos = prog ? Math.floor(d / 1000) : fim ? 0 : Math.ceil(pos.restanteMs / 1000);
      var nomePasso = fase === "pronto" ? timer.nome : fim ? (timer.festa ? "ACABOOOU! PARABÉNS, FERA!" : "Acabou!") : prog ? timer.nome : passo.nome;
      var numero = fase === "pronto" ? rotuloTempo(r.totalMs / 1000) : prog ? rotuloTempo(segundos) : String(segundos);
      var unidade = fase === "pronto" ? "min" : prog ? "min" : "s";
      var info = [];
      if (!prog && passo && passo.tipo === "intervalo" && !fim) {
        info.push("Ronda " + passo.ronda + " de " + passo.rondasTotal);
        if (passo.serieTotal > 1) { info.push("Série " + passo.serie + " de " + passo.serieTotal); }
        if (passo.ciclosTotal > 1) { info.push("Ciclo " + passo.ciclo + " de " + passo.ciclosTotal); }
      }
      el.style.backgroundColor = cor;
      var h = '<div style="height:44px;display:flex;align-items:center;justify-content:space-between;">' +
        '<button type="button" data-r="sair" aria-label="Fechar o timer" style="width:44px;height:44px;border:0;background:transparent;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;">' + ICONE.fechar + "</button>" +
        '<strong style="flex:1;text-align:center;font-size:0.95rem;overflow-wrap:anywhere;">' + esc(timer.nome) + "</strong>" +
        (!prog && fase !== "pronto" ? '<button type="button" data-r="lista" aria-label="Ver a lista de intervalos" aria-pressed="' + verLista + '" style="width:44px;height:44px;border:0;background:transparent;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;">' + ICONE.lista + "</button>" : '<span style="width:44px;"></span>') +
        "</div>";
      if (verLista && !prog) {
        h += '<div style="flex:1;margin-top:8px;background:rgba(0,0,0,0.35);border-radius:16px;padding:12px;overflow:hidden;">';
        r.seq.slice(Math.max(0, pos.idx), Math.max(0, pos.idx) + 9).forEach(function (p, i) {
          h += '<div style="display:flex;align-items:center;height:40px;opacity:' + (i === 0 ? 1 : 0.85) + ';"><span style="width:14px;height:14px;border-radius:7px;background:' + esc(p.cor) + ';border:2px solid #fff;margin-right:10px;"></span>' +
            '<span style="flex:1;' + (i === 0 ? "font-weight:800;" : "") + '">' + esc(p.nome) + "</span><span>" + esc(rotuloTempo(p.seg)) + " min</span></div>";
        });
        h += '<p style="color:#ffffffcc;font-size:0.86rem;margin:4px 0 0;">Faltam ' + esc(rotuloTempo((r.totalMs - d) / 1000)) + " min no total</p></div>";
      } else {
        h += '<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:0;">' +
          '<div style="font-weight:800;font-size:clamp(22px,4.2vw,40px);text-align:center;line-height:1.15;overflow-wrap:anywhere;">' + esc(nomePasso) + "</div>" +
          '<div aria-live="off" style="font-weight:800;font-variant-numeric:tabular-nums;font-size:clamp(96px,min(30vw,42vh),300px);line-height:1;text-align:center;">' + esc(numero) +
          '<span style="font-size:0.18em;margin-left:0.15em;opacity:0.85;">' + unidade + "</span></div>" +
          (info.length ? '<div style="font-size:1.15rem;text-align:center;">' + esc(info.join(" · ")) + "</div>" : "") +
          (fase === "pronto" && !prog ? '<div style="color:#ffffffcc;">Tempo total da aula</div>' : "") +
          (proximo && !fim ? '<div style="align-self:stretch;max-width:560px;margin:8px auto 0;width:100%;box-sizing:border-box;background:rgba(0,0,0,0.3);border-radius:14px;padding:8px 14px;">' +
            '<div style="font-size:0.84rem;color:#ffffffcc;">A seguir</div><strong>' + esc(proximo.nome) + " · " + esc(rotuloTempo(proximo.seg)) + " min</strong></div>" : "") +
          "</div>";
      }
      h += '<div style="height:96px;display:flex;align-items:center;justify-content:center;gap:20px;">';
      if (fase === "pronto") {
        h += '<button type="button" data-r="comecar" style="flex:1;max-width:360px;height:64px;border-radius:32px;border:0;background:#141210;color:#fff;font:inherit;font-weight:800;font-size:1.15rem;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;">' + ICONE.play + "Começar</button>";
      } else if (fim) {
        h += '<button type="button" data-r="repetir" style="flex:1;max-width:360px;height:64px;border-radius:32px;border:0;background:#141210;color:#fff;font:inherit;font-weight:800;font-size:1.15rem;cursor:pointer;">Repetir</button>';
      } else {
        h += (prog ? botao("zerar", ICONE.zerar, "Zerar") : botao("voltar", ICONE.tras, "Voltar um intervalo")) +
          (fase === "rodando" ? botao("pausar", ICONE.pause, "Pausar", true) : botao("continuar", ICONE.playG, "Continuar", true)) +
          (prog ? '<span style="width:56px;"></span>' : botao("avancar", ICONE.frente, "Avançar um intervalo"));
      }
      h += '</div><div style="font-size:0.78rem;color:#ffffffb3;text-align:center;height:18px;">' + esc(TEXTO_TELA_LIGADA) + "</div>";
      if (fim && timer.festa) { h += festaHtml(); }
      if (h === ultimoHtml) { return; }
      var foco = document.activeElement && el.contains(document.activeElement) ? document.activeElement.getAttribute("data-r") : null;
      ultimoHtml = h;
      el.innerHTML = h;
      el.querySelectorAll("[data-r]").forEach(function (b) {
        b.addEventListener("click", function () {
          var a = b.getAttribute("data-r");
          if (a === "sair") { sair(); } else if (a === "lista") { verLista = !verLista; desenhar(); }
          else if (a === "comecar") { comecar(); } else if (a === "repetir") { recomecar(); }
          else if (a === "pausar") { pausar(); } else if (a === "continuar") { continuar(); }
          else if (a === "voltar") { saltar(-1); } else if (a === "avancar") { saltar(1); }
          else if (a === "zerar") { r.zerar(); fase = "pronto"; rodar(false); manterTelaAcesa(false); desenhar(); }
        });
      });
      var novoFoco = foco && el.querySelector('[data-r="' + foco + '"]');
      var alvoFoco = novoFoco || el.querySelector('[data-r="comecar"],[data-r="pausar"],[data-r="continuar"],[data-r="repetir"]');
      if (alvoFoco && !el.querySelector('[role="dialog"]')) { alvoFoco.focus({ preventScroll: true }); }
    }
    function festaHtml() {
      var cores = ["#FF6A1A", "#FFB836", "#38BDF8", "#F472B6", "#A78BFA", "#fff"];
      var h = '<style>@keyframes taCai{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(110vh) rotate(720deg)}}@media (prefers-reduced-motion: reduce){.ta-conf{display:none}}</style>';
      for (var i = 0; i < 60; i++) {
        h += '<span class="ta-conf" style="position:fixed;top:0;left:' + ((i * 37) % 100) + "vw;width:8px;height:14px;background:" + cores[i % cores.length] +
          ";pointer-events:none;animation:taCai " + (2.5 + (i % 7) * 0.4) + "s linear " + ((i % 10) * 0.25) + 's infinite;"></span>';
      }
      return h;
    }
    desenhar();
    aberto = { fechar: fechar, relogio: r };
    return aberto;
  }

  global.TimerAula = {
    renderLista: renderLista,
    abrir: abrirRodando,
    dominio: { normalizarTimer: normalizarTimer, sequenciaDoTimer: sequenciaDoTimer, agendaDeAvisos: agendaDeAvisos, totalSegundos: totalSegundos, MODELOS_PRONTOS: MODELOS_PRONTOS, partesGravadas: partesGravadas, criarRelogio: criarRelogio },
    _aberto: function () { return aberto; }
  };

})(window);
