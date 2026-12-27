/* Painel do dono (admin.html). Só mostra dado real do banco: quando a leitura falha, diz que falhou.
   Telas pelo endereço: #inicio, #academias, #academias/ID, #personais, #exercicios, #numeros, #opinioes, #precos, #atendimento. */
(function () {
  'use strict';
  var h = AdminCasca.h, P = ParceirosStore, tela = document.getElementById('pn-tela'), DIA = 86400000;
  var vez = 0; // cada troca de tela soma 1: resposta que chega atrasada de outra tela é descartada

  // ---------- utilidades ----------
  function rpc(nome, params) {
    return AdminComum.obterCliente().rpc(nome, params || {}).then(function (r) { if (r.error) throw new Error(nome); return r.data; });
  }
  function ler(consulta) { return consulta.then(function (r) { if (r.error) throw new Error('leitura'); return r.data || []; }); }
  function tabela(nome) { return AdminComum.obterCliente().from(nome); }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  function data(v) { if (!v) return ''; var s = String(v); return s.length === 10 ? s.split('-').reverse().join('/') : new Date(v).toLocaleDateString('pt-BR'); }
  function dataHora(v) { return new Date(v).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function reais(v) { return v === null || v === undefined ? 'sem valor' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function num(v, casas) { return Number(v).toLocaleString('pt-BR', { maximumFractionDigits: casas || 0 }); }
  function plural(n, um, varios) { return num(n) + ' ' + (n === 1 ? um : varios); }
  function botao(texto, aoClicar, cls) { return h('button', { type: 'button', class: 'pn-btn ' + (cls || ''), onclick: aoClicar }, texto); }
  function campo(rotulo, entrada) { return h('label', { class: 'pn-campo' }, rotulo, entrada); }
  function opcoes(pares, valor) { var s = h('select', {}, pares.map(function (p) { return h('option', { value: p[0] }, p[1]); })); s.value = valor === undefined || valor === null ? '' : valor; return s; }
  function cabeca(titulo, texto, acao) { return h('div', { class: 'pn-cabeca' }, h('div', {}, h('h1', {}, titulo), texto && h('p', {}, texto)), acao); }
  function quadro(titulo, nota) { return h('section', { class: 'pn-quadro' }, titulo && h('h2', {}, titulo), nota && h('p', { class: 'pn-nota' }, nota), [].slice.call(arguments, 2)); }
  function aviso(cls, texto) { return h('p', { class: 'pn-aviso ' + cls, role: 'status' }, texto); }
  function falhou() { return h('p', { class: 'pn-vazio' }, 'Não deu para carregar agora. Recarregue a página.'); }
  function dados(pares) {
    return h('dl', { class: 'pn-dados' }, pares.filter(function (p) { return p[1]; }).map(function (p) { return [h('dt', {}, p[0]), h('dd', {}, p[1])]; }));
  }
  function abas(lista, atual, aoTrocar) {
    return h('div', { class: 'pn-abas' }, lista.map(function (a) {
      return h('button', { type: 'button', 'aria-pressed': String(a[0] === atual), onclick: function () { aoTrocar(a[0]); } }, a[1]);
    }));
  }
  function mostrar() { tela.textContent = ''; tela.append.apply(tela, [].slice.call(arguments).filter(Boolean)); }
  // Formulário curto que abre embaixo dos botões. enviar() devolve uma promessa.
  function formulario(titulo, campos, rotuloBotao, enviar, perigo) {
    var erro = h('p', { class: 'pn-erro', role: 'alert' }), ok = h('button', { type: 'submit', class: 'pn-btn ' + (perigo ? 'perigo' : 'pri') }, rotuloBotao);
    var f = h('form', { class: 'pn-form' }, h('h2', {}, titulo), h('div', { class: 'pn-grade' }, campos), h('div', { class: 'pn-acoes' }, ok, botao('Cancelar', function () { f.remove(); })), erro);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); erro.textContent = ''; ok.disabled = true;
      Promise.resolve().then(enviar).catch(function (e) { erro.textContent = e.message; ok.disabled = false; });
    });
    return f;
  }
  function valorDigitado(entrada, vazioPode) {
    var t = entrada.value.trim().replace(/\s|R\$/g, '');
    if (!t && vazioPode) return null;
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    if (!/^\d+(\.\d{1,2})?$/.test(t)) throw new Error('Escreva o valor assim: 49,90');
    return Number(t);
  }

  // ---------- parceiros: academias e personais ----------
  var TIPOS = {
    academia: { rota: 'academias', titulo: 'Academias', um: 'Academia', tabela: 'academias', nome: 'nome', ativo: 'ativa', criado: 'criada_em', vazio: 'Nenhuma academia aqui.',
      colunas: 'id, nome, cidade, uf, ativa, desativado_em, criada_em, limite_vagas, faixa_comercial_id, cnpj, endereco, responsavel_nome, responsavel_cref, telefone, apresentacao, aceite_termo_parceiro_versao, aceite_termo_parceiro_em' },
    personal: { rota: 'personais', titulo: 'Personais', um: 'Personal', tabela: 'personais', nome: 'nome_exibicao', ativo: 'ativo', criado: 'criado_em', vazio: 'Nenhum personal aqui.',
      colunas: 'id, nome_exibicao, cref, cidade, bairro, telefone, instagram, formacao, especializacao, experiencias, apresentacao, recebe_contato, limite_alunos, ativo, desativado_em, criado_em, faixa_comercial_id, aceite_termo_parceiro_versao, aceite_termo_parceiro_em' }
  };
  var SITUACAO = { aguardando: ['Aguardando aprovação', 'atencao'], ativo: ['Em uso', 'bom'], suspenso: ['Suspenso', 'ruim'], recusado: ['Recusado', ''] };
  var ACAO = { aprovado: 'Aprovação', recusado: 'Recusa', suspenso: 'Suspensão', reativado: 'Reativação', faixa_definida: 'Plano definido' };
  function selo(tipo, s) { var r = SITUACAO[s][0]; return h('span', { class: 'pn-selo ' + SITUACAO[s][1] }, tipo === 'academia' ? r.replace(/^(Suspens|Recusad)o$/, '$1a') : r); }

  // No banco, recusar só grava o histórico; por isso a situação sai da última decisão registrada.
  function carregarParceiros(tipo) {
    var t = TIPOS[tipo], chave = tipo + '_id';
    return Promise.all([
      ler(tabela(t.tabela).select(t.colunas)),
      ler(tabela('parceiro_acoes_admin').select(chave + ', acao, criado_em').in('acao', ['aprovado', 'recusado', 'suspenso', 'reativado']).order('criado_em', { ascending: false }))
    ]).then(function (r) {
      var ultima = {};
      r[1].forEach(function (a) { if (a[chave] && !ultima[a[chave]]) ultima[a[chave]] = a.acao; });
      return r[0].map(function (p) {
        var u = ultima[p.id];
        p.nomeTela = p[t.nome]; p.desde = p[t.criado];
        p.situacao = p[t.ativo] ? 'ativo' : u === 'recusado' ? 'recusado' : u === 'suspenso' || p.desativado_em ? 'suspenso' : 'aguardando';
        return p;
      }).sort(function (a, b) { return (b.situacao === 'aguardando') - (a.situacao === 'aguardando') || a.nomeTela.localeCompare(b.nomeTela, 'pt-BR'); });
    });
  }
  function lugar(p) { return [p.bairro, p.cidade, p.uf].filter(Boolean).join(', '); }

  function telaParceiros(tipo, minha) {
    var t = TIPOS[tipo], filtro = 'todos', busca = h('input', { type: 'search', placeholder: 'Buscar por nome ou cidade', 'aria-label': 'Buscar por nome ou cidade' });
    var corpo = h('div', {}, h('p', { class: 'pn-vazio' }, 'Carregando...'));
    mostrar(cabeca(t.titulo, tipo === 'academia' ? 'Aprove, acompanhe e suspenda academias. Personais ficam em outra tela.' : 'Aprove, acompanhe e suspenda personais. Academias ficam em outra tela.'), corpo);
    carregarParceiros(tipo).then(function (lista) {
      if (minha !== vez) return;
      function quantos(s) { return lista.filter(function (p) { return p.situacao === s; }).length; }
      var alto = h('div'), linhas = h('section', { class: 'pn-quadro' });
      function desenhar() {
        var q = semAcento(busca.value), vis = lista.filter(function (p) { return (filtro === 'todos' || p.situacao === filtro) && semAcento(p.nomeTela + ' ' + lugar(p)).indexOf(q) >= 0; });
        var o = tipo === 'academia' ? 'as (' : 'os (';
        alto.textContent = '';
        alto.append(abas([['todos', 'Tod' + o + lista.length + ')'], ['aguardando', 'Aguardando (' + quantos('aguardando') + ')'], ['ativo', 'Em uso (' + quantos('ativo') + ')'], ['suspenso', 'Suspens' + o + quantos('suspenso') + ')'], ['recusado', 'Recusad' + o + quantos('recusado') + ')']], filtro, function (f) { filtro = f; desenhar(); }));
        linhas.textContent = '';
        if (!vis.length) linhas.append(h('p', { class: 'pn-vazio' }, t.vazio));
        else linhas.append(h('div', { class: 'pn-cab pn-colunado', 'aria-hidden': 'true' }, h('span', {}, 'Nome'), h('span', {}, 'Cidade'), h('span', {}, 'Cadastro'), h('span', {}, 'Situação')));
        vis.forEach(function (p) {
          linhas.append(h('a', { class: 'pn-linha pn-colunado', href: '#' + t.rota + '/' + p.id }, h('strong', {}, p.nomeTela), h('span', {}, lugar(p) || 'Sem cidade'), h('span', {}, 'desde ' + data(p.desde)), selo(tipo, p.situacao)));
        });
      }
      busca.addEventListener('input', desenhar); desenhar();
      corpo.textContent = ''; corpo.append(alto, h('div', { class: 'pn-filtros' }, busca), linhas);
    }).catch(function () { if (minha === vez) { corpo.textContent = ''; corpo.append(falhou()); } });
  }

  function telaParceiro(tipo, id, minha, recado) {
    var t = TIPOS[tipo], volta = h('a', { class: 'pn-voltar', href: '#' + t.rota }, '‹ ' + t.titulo);
    if (!recado) mostrar(volta, h('p', { class: 'pn-vazio' }, 'Carregando...'));
    Promise.all([carregarParceiros(tipo), P.perfilParceiro(tipo, id), P.listarFaixas(), P.historicoCobranca(tipo, id), P.historicoAcoesAdmin(tipo, id), P.statusCobranca(tipo, id)]).then(function (r) {
      if (minha !== vez) return;
      var p = r[0].find(function (x) { return x.id === id; }), perfil = r[1], faixas = r[2], cobrancas = r[3], acoes = r[4], cobranca = r[5];
      if (!p) throw new Error();
      function recarregar(texto) { telaParceiro(tipo, id, minha, texto); atualizarContas(); }
      function pedirMotivo(titulo, explica, rotulo, obrigatorio, fazer, texto, onde) {
        var m = h('textarea', { rows: 2, maxlength: 500, required: obrigatorio });
        onde.querySelectorAll('.pn-form').forEach(function (f) { f.remove(); });
        onde.append(formulario(titulo, [campo(explica, m)], rotulo, function () { return fazer(tipo, id, m.value).then(function () { recarregar(texto); }); }, true)); m.focus();
      }
      var acao = h('section', { class: 'pn-quadro' }), linhaBts = h('div', { class: 'pn-acoes' });
      function direto(fazer, texto) { return function () { var b = this; b.disabled = true; fazer(tipo, id).then(function () { recarregar(texto); }).catch(function (e) { b.disabled = false; acao.append(h('p', { class: 'pn-erro', role: 'alert' }, e.message)); }); }; }
      var recusar = botao('Recusar', function () { pedirMotivo('Recusar cadastro', 'Motivo (fica no histórico)', 'Confirmar recusa', true, P.recusarParceiro, 'Cadastro recusado.', acao); }, 'perigo');
      if (p.situacao === 'aguardando') { acao.append(h('h2', {}, 'Decidir o cadastro'), h('p', { class: 'pn-nota' }, 'Confira os dados abaixo antes. Aprovado, o acesso é liberado na hora.')); linhaBts.append(botao('Aprovar', direto(P.aprovarParceiro, 'Cadastro aprovado.'), 'pri'), recusar); }
      if (p.situacao === 'recusado') { acao.append(h('h2', {}, 'Cadastro recusado'), h('p', { class: 'pn-nota' }, 'Sem acesso. Se mudou de ideia, aprove.')); linhaBts.append(botao('Aprovar', direto(P.aprovarParceiro, 'Cadastro aprovado.'), 'pri')); }
      if (p.situacao === 'suspenso') { acao.append(h('h2', {}, 'Acesso suspenso'), h('p', { class: 'pn-nota' }, p.desativado_em ? 'Desde ' + data(p.desativado_em) + '.' : 'Sem acesso.')); linhaBts.append(botao('Reativar', direto(P.reativarParceiro, 'Acesso reativado.'), 'pri')); }
      if (p.situacao === 'ativo') { acao.append(h('h2', {}, 'Acesso'), h('p', { class: 'pn-nota' }, 'Suspender tira o acesso de parceiro. Dá para reativar depois.')); linhaBts.append(botao('Suspender', function () { pedirMotivo('Suspender acesso', 'Motivo (fica no histórico)', 'Confirmar suspensão', true, P.suspenderParceiro, 'Acesso suspenso.', acao); }, 'perigo')); }
      acao.append(linhaBts);

      var cadastro = quadro('Cadastro', null, dados(tipo === 'academia'
        ? [['CNPJ', p.cnpj], ['Endereço', p.endereco], ['Cidade', lugar(p)], ['Telefone', p.telefone], ['Responsável', p.responsavel_nome], ['CREF do responsável', p.responsavel_cref], ['Apresentação', p.apresentacao], ['Cadastro em', data(p.desde)], ['Termo do Parceiro', p.aceite_termo_parceiro_em ? 'Aceito em ' + data(p.aceite_termo_parceiro_em) : 'Ainda não aceito']]
        : [['CREF', p.cref], ['Cidade', lugar(p)], ['Telefone', p.telefone], ['Instagram', p.instagram], ['Formação', p.formacao], ['Especialização', p.especializacao], ['Experiência', p.experiencias], ['Apresentação', p.apresentacao], ['Contato pelo app', p.recebe_contato ? 'Ligado' : 'Desligado'], ['Cadastro em', data(p.desde)], ['Termo do Parceiro', p.aceite_termo_parceiro_em ? 'Aceito em ' + data(p.aceite_termo_parceiro_em) : 'Ainda não aceito']]));
      if (!(tipo === 'academia' ? p.cnpj && p.telefone : p.cref && p.telefone)) cadastro.append(h('p', { class: 'pn-nota', style: 'margin-top:12px' }, 'O que não aparece aqui não foi preenchido.'));

      var plano = quadro('Plano e alunos', null, dados([['Alunos ativos', num(perfil.alunosAtivos)], ['Limite de alunos', perfil.limiteAlunos ? num(perfil.limiteAlunos) : 'Sem limite definido'], ['Plano', perfil.faixaNome || 'Nenhum escolhido'], ['Mensalidade', perfil.faixaNome ? reais(perfil.precoMensal) : null]]));
      plano.append(h('div', { class: 'pn-acoes' }, botao('Trocar plano', function () {
        if (plano.querySelector('.pn-form')) return;
        var s = opcoes([['', 'Escolha']].concat(faixas.filter(function (f) { return !f.publico || f.publico === tipo; }).map(function (f) { return [f.id, f.rotulo]; })), p.faixa_comercial_id);
        plano.append(formulario('Trocar plano', [campo('Novo plano', s)], 'Salvar plano', function () { if (!s.value) throw new Error('Escolha um plano.'); return P.definirFaixaParceiro(tipo, id, s.value).then(function () { recarregar('Plano salvo.'); }); }));
      })));

      var dinheiro = quadro('Cobrança', 'Registro manual, para o seu controle. Nada é cobrado sozinho.', dados([['Situação', cobranca.rotulo.charAt(0).toUpperCase() + cobranca.rotulo.slice(1)], ['Último vencimento', data(cobranca.ultimoVencimento)], ['Último pagamento', data(cobranca.ultimoPagamentoEm)]]));
      function abrirDinheiro(paga) {
        dinheiro.querySelectorAll('.pn-form').forEach(function (f) { f.remove(); });
        var v = h('input', { inputmode: 'decimal', placeholder: '49,90', required: true }), q = paga ? opcoes([['pix', 'Pix'], ['transferencia', 'Transferência'], ['outro', 'Outro']], 'pix') : h('input', { type: 'date', required: true }), o = h('input', { maxlength: 300 });
        dinheiro.insertBefore(formulario(paga ? 'Registrar pagamento recebido' : 'Registrar cobrança', [campo('Valor em reais', v), campo(paga ? 'Como pagou' : 'Vencimento', q), campo('Observação (opcional)', o)], paga ? 'Salvar pagamento' : 'Salvar cobrança', function () {
          return (paga ? P.registrarPagamento : P.registrarCobranca)(tipo, id, valorDigitado(v), q.value, o.value).then(function () { recarregar(paga ? 'Pagamento registrado.' : 'Cobrança registrada.'); });
        }), dinheiro.querySelector('.pn-extrato')); v.focus();
      }
      dinheiro.append(h('div', { class: 'pn-acoes' }, botao('Registrar cobrança', function () { abrirDinheiro(false); }), botao('Registrar pagamento', function () { abrirDinheiro(true); })),
        h('div', { class: 'pn-extrato' }, cobrancas.length > 0 && h('table', { class: 'pn-tabela', style: 'margin-top:14px' }, h('tr', {}, h('th', {}, 'Lançamento'), h('th', {}, 'Valor')), cobrancas.map(function (c) {
          return h('tr', {}, h('td', {}, { cobranca: 'Cobrança', pagamento: 'Pagamento', ajuste: 'Ajuste' }[c.tipoEvento] + ' · ' + data(c.criadoEm) + (c.vencimento ? ' · vence ' + data(c.vencimento) : '') + (c.observacao ? ' · ' + c.observacao : '')), h('td', {}, reais(c.valor)));
        }))));

      var historico = quadro('Histórico de decisões', null, acoes.length ? h('table', { class: 'pn-tabela' }, acoes.map(function (a) {
        var f = a.acao === 'faixa_definida' && faixas.find(function (x) { return x.id === a.motivo; });
        return h('tr', {}, h('td', {}, ACAO[a.acao] + (f ? ': ' + f.rotulo : a.motivo ? ': ' + a.motivo : '')), h('td', { style: 'font-weight:400' }, data(a.criadoEm)));
      })) : h('p', { class: 'pn-vazio' }, 'Nenhuma decisão registrada.'));

      mostrar(volta, h('div', { class: 'pn-cabeca' }, h('h1', {}, p.nomeTela), selo(tipo, p.situacao)), recado && aviso('ok', recado), acao, h('div', { class: 'pn-duas' }, cadastro, plano), h('div', { class: 'pn-duas' }, dinheiro, historico));
      if (recado) window.scrollTo(0, 0);
    }).catch(function () { if (minha === vez) mostrar(volta, recado && aviso('ok', recado), falhou()); });
  }

  // ---------- exercícios e aparelhos ----------
  var SITUACAO_PEDIDO = { em_analise: ['Responder', 'atencao'], aprovada: ['Aprovado', 'bom'], implantada: ['Já está no app', ''], recusada: ['Recusado', ''] };
  function nomeAparelho(s) {
    var n = semAcento(s), certo = { maquina: 'Máquina', 'barra olimpica': 'Barra olímpica', smith: 'Smith', 'barra w': 'Barra W' }[n];
    s = String(s || '').trim();
    return certo || s.charAt(0).toUpperCase() + s.slice(1);
  }
  var noApp = null;
  // Lista do site (a mesma do app). O aparelho de cada exercício vem do motor do site, para não existir uma segunda lista a manter.
  function carregarNoApp() {
    function pega(u, como) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r[como](); }); }
    if (!noApp) {
      noApp = Promise.all([pega('assets/data/catalogo-exercicios.json?v=20261227', 'json'), pega('assets/data/MAPA_ID_MOTOR_PARA_CATALOGO_190.json?v=20261227', 'json'), pega('assets/js/motor-fera-site.js?v=20261222', 'text')]).then(function (r) {
        function texto(x) { return JSON.parse('"' + x.replace(/\\x([0-9a-fA-F]{2})/g, '\\u00$1') + '"'); }
        var equip = {}, porId = {}, m, re = /\bsrc:"((?:[^"\\]|\\.)*)"(?:(?!\bsrc:")[\s\S])*?\bequip:"((?:[^"\\]|\\.)*)"/g;
        while ((m = re.exec(r[2]))) equip[texto(m[1])] = equip[texto(m[1])] || nomeAparelho(texto(m[2]));
        r[1].forEach(function (x) { porId[x.idCatalogoSite] = x.srcMotor; });
        return r[0].map(function (e) { return { id: e.id, src: porId[e.id], nome: e.nome, busca: e.busca || '', grupo: e.grupo, subgrupo: e.subgrupo, aparelho: equip[porId[e.id]] || '', capa: e.arquivo.indexOf('local/') === 0 ? 'assets/img/capas-43/' + e.arquivo.slice(6) : 'https://jgzbxouzqtwfjapnfooj.supabase.co/storage/v1/object/public/capas-43/' + e.arquivo }; });
      });
      noApp.catch(function () { noApp = null; });
    }
    return noApp;
  }
  function carregarPedidos() {
    return Promise.all([rpc('admin_listar_sugestoes_exercicio'), rpc('catalogo_listar_admin')]).then(function (r) { return { pedidos: r[0] || [], cadastros: r[1].exercicios }; });
  }

  function telaExercicios(aba, minha, filtroInicial) {
    aba = ['cadastros', 'no-app', 'aparelhos'].indexOf(aba) >= 0 ? aba : 'pedidos';
    var corpo = h('div', {}, h('p', { class: 'pn-vazio' }, 'Carregando...'));
    mostrar(cabeca('Exercícios e aparelhos', 'Prepare aqui o que vai entrar. Os alunos só veem depois da próxima atualização do app.', h('a', { class: 'pn-btn pri', href: 'admin-exercicios.html' }, 'Incluir exercício ou aparelho')),
      abas([['pedidos', 'Pedidos das academias'], ['cadastros', 'Novos cadastros'], ['no-app', 'Já no app'], ['aparelhos', 'Aparelhos']], aba, function (a) { location.hash = 'exercicios/' + a; }), corpo);
    function pronto() { corpo.textContent = ''; corpo.append.apply(corpo, [].slice.call(arguments).filter(Boolean)); }
    var ir = { pedidos: abaPedidos, cadastros: abaCadastros, 'no-app': abaNoApp, aparelhos: abaAparelhos }[aba];
    ir(pronto, filtroInicial).catch(function () { if (minha === vez) pronto(falhou()); });
  }

  function abaPedidos(pronto, _, recado) {
    var minha = vez;
    return carregarPedidos().then(function (r) {
      if (minha !== vez) return;
      var ordem = ['em_analise', 'aprovada', 'recusada', 'implantada'], caixa = h('div');
      if (recado) caixa.append(aviso(recado[0], recado[1]));
      caixa.append(h('p', { class: 'pn-nota', style: 'margin-bottom:14px' }, 'Prazo combinado com as academias: resposta em 24 horas e, se aprovado, no app e no site em até 7 dias.'));
      if (!r.pedidos.length) caixa.append(quadro(null, null, h('p', { class: 'pn-vazio' }, 'Nenhuma academia pediu exercício ainda.')));
      r.pedidos.slice().sort(function (a, b) { return ordem.indexOf(a.status) - ordem.indexOf(b.status); }).forEach(function (s) { // dentro de cada grupo, o mais antigo primeiro
        var aberto = s.status === 'em_analise' || s.status === 'aprovada', prazo = s.status === 'em_analise' ? s.analisar_ate : s.status === 'aprovada' ? s.incluir_ate : null, tarde = prazo && new Date(prazo) < new Date();
        var q = h('section', { class: 'pn-quadro' }, h('div', { class: 'pn-cabeca dentro' }, h('h2', {}, s.nome_exercicio), h('span', { class: 'pn-selo ' + (tarde ? 'ruim' : SITUACAO_PEDIDO[s.status][1]) }, tarde ? 'Atrasado' : SITUACAO_PEDIDO[s.status][0])),
          dados([['Quem pediu', s.quem], ['Aparelho', s.aparelho], ['Grupo muscular', s.grupo_muscular], ['Observação', s.observacao], ['Pedido em', dataHora(s.criado_em)], [s.status === 'em_analise' ? 'Responder até' : 'Colocar no app até', prazo && dataHora(prazo)], ['Sua resposta', s.resposta]]));
        if (s.foto) AdminComum.obterCliente().storage.from('sugestao-exercicio').createSignedUrl(s.foto, 3600).then(function (u) { if (!u.error) q.insertBefore(h('img', { class: 'pn-foto-pedido', src: u.data.signedUrl, alt: 'Foto enviada: ' + s.nome_exercicio }), q.children[1]); });
        if (aberto) {
          var cad = r.cadastros.find(function (e) { return e.sugestaoId === Number(s.id); }), bts = h('div', { class: 'pn-acoes' });
          var responder = function (status, titulo, rotulo, obrigatorio, certo) {
            return function () {
              q.querySelectorAll('.pn-form').forEach(function (f) { f.remove(); });
              var m = h('textarea', { rows: 2, maxlength: 500, required: obrigatorio });
              q.append(formulario(titulo, [campo('Resposta para a academia' + (obrigatorio ? '' : ' (opcional)'), m)], rotulo, function () {
                return rpc('admin_responder_sugestao_exercicio', { p_id: s.id, p_status: status, p_resposta: m.value }).then(function () { atualizarContas(); return abaPedidos(pronto, null, ['ok', certo]); }, function () { throw new Error('Não deu para salvar a resposta. Tente de novo.'); });
              }, obrigatorio)); m.focus();
            };
          };
          if (s.status === 'em_analise') bts.append(botao('Aprovar', responder('aprovada', 'Aprovar pedido', 'Confirmar aprovação', false, 'Pedido aprovado.'), 'pri'), botao('Recusar', responder('recusada', 'Recusar pedido', 'Confirmar recusa', true, 'Pedido recusado.'), 'perigo'));
          bts.append(h('a', { class: 'pn-btn', href: 'admin-exercicios.html?pedido=' + s.id }, !cad ? 'Enviar capa, vídeo e dados' : cad.prontoEm ? 'Pronto para entrar: ver cadastro' : 'Continuar cadastro'));
          if (s.status === 'aprovada') bts.append(botao('Já está no app e no site', responder('implantada', 'Avisar que já entrou', 'Confirmar', false, 'Pedido concluído.')));
          q.append(bts);
        }
        caixa.append(q);
      });
      pronto(caixa);
    });
  }

  function abaCadastros(pronto) {
    var minha = vez;
    return rpc('catalogo_listar_admin').then(function (r) {
      if (minha !== vez) return;
      var lista = r.exercicios.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
      pronto(quadro(null, null, lista.length ? lista.map(function (e) {
        var s = e.publicado ? ['Publicado', 'bom'] : e.prontoEm ? ['Pronto para entrar', 'bom'] : ['Rascunho', 'atencao'];
        return h('a', { class: 'pn-linha', href: 'admin-exercicios.html?src=' + encodeURIComponent(e.src) }, h('div', {}, h('strong', {}, e.nome), h('small', {}, [e.grupo, nomeAparelho(e.equip), e.sugestaoId && 'pedido de academia'].filter(Boolean).join(' · ') || 'Faltam os dados')), h('span', { class: 'pn-selo ' + s[1] }, s[0]));
      }) : h('p', { class: 'pn-vazio' }, 'Nenhum cadastro em andamento. Use "Incluir exercício ou aparelho" para começar.')));
    });
  }

  function abaNoApp(pronto, aparelho) {
    var minha = vez;
    return carregarNoApp().then(function (lista) {
      if (minha !== vez) return;
      function unicos(k) { return lista.map(function (e) { return e[k]; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); }).map(function (v) { return [v, v]; }); }
      var busca = h('input', { type: 'search', placeholder: 'Buscar por nome', 'aria-label': 'Buscar por nome' }), g = opcoes([['', 'Todos os grupos']].concat(unicos('grupo')), ''), a = opcoes([['', 'Todos os aparelhos']].concat(unicos('aparelho')), aparelho || ''), conta = h('p', { class: 'pn-nota', style: 'margin-bottom:12px', role: 'status' }), grade = h('div', { class: 'pn-exs' });
      g.setAttribute('aria-label', 'Grupo muscular'); a.setAttribute('aria-label', 'Aparelho');
      function desenhar() {
        var q = semAcento(busca.value), vis = lista.filter(function (e) { return semAcento(e.nome + ' ' + e.busca).indexOf(q) >= 0 && (!g.value || e.grupo === g.value) && (!a.value || e.aparelho === a.value); });
        conta.textContent = plural(vis.length, 'exercício', 'exercícios'); grade.textContent = '';
        vis.forEach(function (e) { grade.append(h('article', { class: 'pn-ex' }, h('img', { src: e.capa, alt: '', loading: 'lazy' }), h('div', {}, h('strong', {}, e.nome), h('small', {}, [e.grupo, e.aparelho].filter(Boolean).join(' · '))))); });
      }
      busca.addEventListener('input', desenhar); g.addEventListener('change', desenhar); a.addEventListener('change', desenhar); desenhar();
      pronto(h('div', { class: 'pn-filtros' }, busca, g, a), conta, grade);
    });
  }

  function abaAparelhos(pronto) {
    var minha = vez;
    return Promise.all([carregarNoApp(), rpc('catalogo_listar_admin')]).then(function (r) {
      if (minha !== vez) return;
      var conta = {}, novos = {};
      r[0].forEach(function (e) { if (e.aparelho) conta[e.aparelho] = (conta[e.aparelho] || 0) + 1; });
      r[1].exercicios.forEach(function (e) { var n = nomeAparelho(e.equip); if (n && !conta[n]) novos[n] = (novos[n] || 0) + 1; });
      pronto(quadro('Incluir aparelho novo', 'O aparelho entra no app junto com o primeiro exercício feito nele. Escreva o nome do aparelho e cadastre esse exercício.', h('a', { class: 'pn-btn pri', href: 'admin-exercicios.html?aparelho=novo' }, 'Incluir aparelho')),
        Object.keys(novos).length > 0 && quadro('Aparelhos novos em preparação', null, Object.keys(novos).sort().map(function (n) { return h('a', { class: 'pn-linha', href: '#exercicios/cadastros' }, h('div', {}, h('strong', {}, n), h('small', {}, plural(novos[n], 'exercício em cadastro', 'exercícios em cadastro')))); })),
        quadro('Já no app', null, Object.keys(conta).sort(function (a, b) { return conta[b] - conta[a]; }).map(function (n) { return h('a', { class: 'pn-linha', href: '#exercicios/no-app/' + encodeURIComponent(n) }, h('div', {}, h('strong', {}, n), h('small', {}, plural(conta[n], 'exercício', 'exercícios')))); })));
    });
  }

  // ---------- números ----------
  function iso(d) { return d.toISOString().slice(0, 10); }
  function periodo(dias) { var hoje = Date.now(); return { ini: iso(new Date(hoje - (dias - 1) * DIA)), fim: iso(new Date(hoje)) }; }
  function anterior(p) { var a = Date.parse(p.ini), n = (Date.parse(p.fim) - a) / DIA + 1; return { ini: iso(new Date(a - n * DIA)), fim: iso(new Date(a - DIA)) }; }
  function chama(nome, p, extra) { return rpc(nome, Object.assign({ p_inicio: p.ini, p_fim: p.fim }, extra)).catch(function () { return null; }); }
  function um(v) { return Array.isArray(v) ? v[0] || null : v; }
  function semanasDe(p) { return Math.max(1, ((Date.parse(p.fim) - Date.parse(p.ini)) / DIA + 1) / 7); }
  function metricas(p) {
    return Promise.all([chama('metricas_periodo', p), chama('usuarios_ativos_periodo', p), chama('retencao_cohort_periodo', p), chama('frequencia_escolhida_x_real_periodo', p), chama('meta_cardio_periodo', p), chama('anuncios_por_fonte_periodo', p), chama('medalhas_periodo', p), chama('tour_periodo', p), chama('funil_ativacao_periodo', p), chama('comparativo_tempo_treino', p), chama('usuarios_distintos_por_divisao_periodo', p)]).then(function (r) {
      var o = {}, m = um(r[0]), ret = um(r[2]), f = um(r[3]), c = um(r[4]), t = um(r[7]), fu = um(r[8]);
      if (m) { o.cadastros = m.cadastros_novos; o.treinos = m.treinos_concluidos; o.abandonados = m.treinos_abandonados; o.duracao = m.treinos_concluidos ? m.duracao_total_segundos / m.treinos_concluidos / 60 : undefined; o.cardio = m.minutos_cardio_total / semanasDe(p); o.segAnuncio = m.treinos_concluidos ? m.segundos_exposicao_anuncio_total / m.treinos_concluidos : undefined; }
      if (r[1] !== null) o.ativos = r[1];
      if (ret) { o.semana2 = ret.pct_retidos_semana2; o.mes2 = ret.pct_retidos_mes2; }
      if (f && f.usuarios_considerados) { o.freqEscolhida = f.media_frequencia_escolhida; o.freqReal = f.media_frequencia_real_semanal; }
      if (c) { o.cardioPessoas = c.usuarios_fizeram_cardio; o.cardioMeta = c.pct_bateram_meta; }
      if (r[5]) { o.google = o.casa = 0; r[5].forEach(function (x) { var n = semAcento(x.fonte); if (/admob|google/.test(n)) o.google += x.exibicoes; else if (/casa/.test(n)) o.casa += x.exibicoes; }); }
      if (r[6]) o.medalhas = r[6].reduce(function (s, x) { return s + x.total; }, 0);
      if (t) { o.tour = t.concluiram; o.tourPulado = t.pularam; }
      if (fu) { o.fCadastro = fu.cadastrados; o.fTour = fu.concluiram_tour; o.fTreino = fu.fizeram_primeiro_treino; o.fSemana2 = fu.treinaram_segunda_semana; }
      if (r[9] && r[9].length) {
        o.tEscolhido = r[9].reduce(function (s, x) { return s + Number(x.tempo_escolhido_min); }, 0) / r[9].length; o.tReal = r[9].reduce(function (s, x) { return s + Number(x.duracao_real_min); }, 0) / r[9].length;
        ['muito_abaixo', 'perto', 'acima'].forEach(function (k) { o['t_' + k] = r[9].filter(function (x) { return x.faixa === k; }).length; });
      }
      if (r[10]) { o.divisoes = {}; r[10].forEach(function (x) { o.divisoes[x.divisao] = x.total; }); }
      return o;
    });
  }
  function valor(v, u) { return v === null || v === undefined ? 'Sem dado' : num(v, u === 'x/sem' ? 1 : 0) + (u === '%' ? '%' : u === 'x/sem' ? ' por semana' : u ? ' ' + u : ''); }
  function variacao(a, b, u) {
    if (a === null || a === undefined || b === null || b === undefined) return '';
    if (u === '%') { var d = Math.round(a - b); return d === 0 ? 'igual' : (d > 0 ? '+' : '−') + Math.abs(d) + ' pontos'; }
    if (!b) return ''; var x = Math.round((a - b) / b * 100); return x === 0 ? 'igual' : (x > 0 ? '+' : '−') + num(Math.abs(x)) + '%';
  }
  var DIVISOES = { full_body: 'Full Body', upper_lower: 'Upper / Lower', legs_everyday: 'Legs Everyday', nao_informada: 'Não informada' };
  var GRUPOS = [
    ['Pessoas', 'Quem se cadastrou há menos de 2 meses ainda não teve tempo de voltar, e isso puxa a volta para baixo.', [['Cadastros novos', 'cadastros'], ['Pessoas que treinaram', 'ativos'], ['Voltaram na 2ª semana', 'semana2', '%'], ['Voltaram no 2º mês', 'mes2', '%']]],
    ['Primeiros passos de quem se cadastrou', null, [['Se cadastraram', 'fCadastro'], ['Viram a apresentação do app até o fim', 'fTour'], ['Fizeram o 1º treino', 'fTreino'], ['Treinaram na 2ª semana', 'fSemana2']]],
    ['Treinos', null, [['Treinos concluídos', 'treinos'], ['Largados no meio', 'abandonados'], ['Duração média', 'duracao', 'min'], ['Treinos planejados', 'freqEscolhida', 'x/sem'], ['Treinos feitos', 'freqReal', 'x/sem']]],
    ['Tempo escolhido e tempo real', null, [['Tempo médio escolhido', 'tEscolhido', 'min'], ['Tempo médio real', 'tReal', 'min'], ['Treinos bem mais curtos', 't_muito_abaixo'], ['Treinos perto do escolhido', 't_perto'], ['Treinos bem mais longos', 't_acima']]],
    ['Aeróbico', null, [['Pessoas que fizeram', 'cardioPessoas'], ['Minutos por semana, somando todos', 'cardio', 'min'], ['Bateram a meta semanal', 'cardioMeta', '%']]],
    ['Anúncios', null, [['Anúncios do Google exibidos', 'google'], ['Anúncios próprios exibidos', 'casa'], ['Tempo de anúncio por treino', 'segAnuncio', 's']]],
    ['Medalhas e apresentação do app', null, [['Medalhas ganhas', 'medalhas'], ['Apresentação vista até o fim', 'tour'], ['Apresentação pulada', 'tourPulado']]]
  ];
  var numPeriodo = '30', numDatas = null;
  function telaNumeros(minha) {
    var sel = opcoes([['1', 'Hoje'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['60', 'Últimos 2 meses'], ['90', 'Últimos 3 meses'], ['180', 'Últimos 6 meses'], ['365', 'Último ano'], ['datas', 'Escolher datas']], numPeriodo);
    if (!numDatas) numDatas = periodo(30);
    var de = h('input', { type: 'date', value: numDatas.ini }), ate = h('input', { type: 'date', value: numDatas.fim }), cDe = campo('De', de), cAte = campo('Até', ate), corpo = h('div');
    var csv = botao('Baixar planilha', null); csv.disabled = true;
    var pedido = 0, linhasCsv = [];
    csv.addEventListener('click', function () {
      var t = '\ufeff' + linhasCsv.map(function (l) { return l.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(';'); }).join('\r\n');
      var a = h('a', { href: URL.createObjectURL(new Blob([t], { type: 'text/csv;charset=utf-8' })), download: 'numeros-fera-fit.csv' }); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    function carregar() {
      numPeriodo = sel.value; cDe.hidden = cAte.hidden = numPeriodo !== 'datas';
      var p = numPeriodo === 'datas' ? { ini: de.value, fim: ate.value } : periodo(Number(numPeriodo)), n = ++pedido; csv.disabled = true; corpo.textContent = '';
      if (!p.ini || !p.fim || p.fim < p.ini) { corpo.append(aviso('erro', 'A data final não pode ser antes da inicial.')); return; }
      numDatas = p; var ant = anterior(p); corpo.append(h('p', { class: 'pn-vazio' }, 'Carregando...'));
      Promise.all([metricas(p), metricas(ant), chama('exercicios_mais_feitos_periodo', p, { p_limite: 10 }), chama('progressao_media_carga_periodo', p), rpc('distribuicao_pagamento_atual').catch(function () { return null; }), rpc('pct_consentimento_ads_personalizados', { p_data_corte: p.fim }).catch(function () { return null; }), semanas(), carregarNoApp().catch(function () { return []; })]).then(function (r) {
        if (minha !== vez || n !== pedido) return;
        var A = r[0], B = r[1], carga = um(r[3]), planos = r[4], ads = um(r[5]), rotulo = data(p.ini) + ' a ' + data(p.fim), rotAnt = data(ant.ini) + ' a ' + data(ant.fim);
        linhasCsv = [['Item', rotulo, rotAnt, 'Variação']];
        function linha(rot, a, b, u) { var v = variacao(a, b, u); linhasCsv.push([rot, valor(a, u), b === null ? '' : valor(b, u), v]); return h('tr', {}, h('td', {}, rot), h('td', {}, valor(a, u)), h('td', {}, b === null ? '' : valor(b, u)), h('td', {}, v)); }
        function tab(linhas) { return h('table', { class: 'pn-tabela' }, h('tr', {}, h('th', {}, ''), h('th', {}, 'Agora'), h('th', {}, 'Antes'), h('th', {}, 'Mudança')), linhas); }
        var blocos = GRUPOS.map(function (g) {
          var ls = g[2].map(function (l) { return linha(l[0], A[l[1]], B[l[1]] === undefined ? undefined : B[l[1]], l[2]); });
          if (g[0] === 'Treinos') { ls.push(linha('Evolução média da carga', carga && carga.pares_aluno_exercicio ? carga.progressao_media_pct : undefined, null, '%')); }
          if (g[0] === 'Anúncios') { ls.push(linha('Aceitaram anúncio personalizado', ads && ads.usuarios_com_registro ? ads.pct_aceitaram : undefined, null, '%')); }
          return quadro(g[0], g[1], tab(ls));
        });
        var div = A.divisoes && Object.keys(A.divisoes).sort(function (a, b) { return A.divisoes[b] - A.divisoes[a]; });
        blocos.push(quadro('Divisão de treino', 'Pessoas em cada divisão.', div && div.length ? tab(div.map(function (d) { return linha(DIVISOES[d] || d.toUpperCase(), A.divisoes[d], B.divisoes ? B.divisoes[d] || 0 : undefined); })) : h('p', { class: 'pn-vazio' }, 'Sem dado neste período.')));
        var mapa = {}; (planos || []).forEach(function (x) { mapa[x.situacao] = x.total; });
        blocos.push(quadro('Planos dos alunos hoje', 'Não muda com o período escolhido.', planos ? h('table', { class: 'pn-tabela' }, [['Grátis', 'gratis'], ['PRO', 'pro'], ['Pago pelo parceiro', 'patrocinado']].map(function (x) { linhasCsv.push([x[0] + ' (hoje)', num(mapa[x[1]] || 0), '', '']); return h('tr', {}, h('td', {}, x[0]), h('td', {}, num(mapa[x[1]] || 0))); })) : falhou()));
        var nomes = {}; r[7].forEach(function (e) { if (e.src) nomes[e.src] = e.nome; });
        var topo = r[2] && r[2].length ? r[2][0].total_series : 0;
        var top = quadro('Exercícios mais feitos', 'Total de séries no período.', topo ? r[2].map(function (x) { var nome = nomes[x.exercicio_src] || x.exercicio_src; linhasCsv.push(['Séries: ' + nome, x.total_series, '', '']); return h('div', { class: 'pn-barra-h' }, h('span', {}, nome), h('b', {}, num(x.total_series)), h('i', { style: 'width:' + x.total_series / topo * 100 + '%' })); }) : h('p', { class: 'pn-vazio' }, r[2] ? 'Nenhum treino neste período.' : 'Não deu para carregar agora.'));
        corpo.textContent = '';
        corpo.append(h('p', { class: 'pn-nota', style: 'margin-bottom:14px' }, rotulo + ', comparado com ' + rotAnt + '. As contas de teste entram nesta soma.'),
          h('div', { class: 'pn-cartoes' }, cartao('Cadastros novos', A.cadastros, B.cadastros), cartao('Pessoas que treinaram', A.ativos, B.ativos), cartao('Treinos concluídos', A.treinos, B.treinos), cartao('Duração média', A.duracao, B.duracao, 'min')),
          h('div', { class: 'pn-duas' }, r[6], top), h('div', { class: 'pn-duas' }, blocos));
        csv.disabled = false;
      });
    }
    [sel, de, ate].forEach(function (x) { x.addEventListener('change', carregar); });
    mostrar(cabeca('Números', null, csv), h('div', { class: 'pn-filtros', style: 'max-width:620px' }, campo('Período', sel), cDe, cAte), corpo); carregar();
  }
  function cartao(rotulo, a, b, u) {
    var v = variacao(a, b, u);
    return h('div', { class: 'pn-cartao' }, h('span', {}, rotulo), h('strong', { class: a === undefined || a === null ? 'sem' : null }, valor(a, u)), b !== undefined && b !== null && h('span', {}, 'antes: ' + valor(b, u) + (v ? ' (' + v + ')' : '')));
  }
  // Treinos por semana (segunda a domingo), sempre as últimas 8, qualquer que seja o período escolhido.
  function semanas() {
    var agora = new Date(), seg = Date.parse(iso(agora)) - ((agora.getUTCDay() + 6) % 7) * DIA, ini = [7, 6, 5, 4, 3, 2, 1, 0].map(function (n) { return seg - n * 7 * DIA; });
    return Promise.all(ini.map(function (d) { return chama('metricas_periodo', { ini: iso(new Date(d)), fim: iso(new Date(d + 6 * DIA)) }).then(um); })).then(function (r) {
      var ok = r.every(Boolean), maior = ok ? Math.max.apply(null, r.map(function (m) { return m.treinos_concluidos; })) : 0;
      return quadro('Treinos concluídos por semana', 'Últimas 8 semanas. A última ainda está em andamento.', ok ? h('div', { class: 'pn-colunas' }, r.map(function (m, i) { return h('div', { class: maior && m.treinos_concluidos === maior ? 'maior' : null }, num(m.treinos_concluidos), h('i', { style: 'height:' + (maior ? m.treinos_concluidos / maior * 115 : 0) + 'px' + (i === 7 ? ';opacity:.5' : '') }), h('small', {}, data(iso(new Date(ini[i]))).slice(0, 5))); })) : falhou());
    });
  }

  // ---------- opiniões ----------
  var TELAS = { EvolucaoTab: 'Evolução', Exercicio: 'Exercício', AulaLista: 'Lista do treino', AerobicoTimer: 'Aeróbico' };
  function telaOpinioes(minha) {
    var corpo = h('div', {}, h('p', { class: 'pn-vazio' }, 'Carregando...')), U = FeedbackUtil;
    mostrar(cabeca('Opiniões', 'O que os alunos responderam dentro do app.'), corpo);
    FeedbackStore.listarTodosSemFiltro().then(function (todos) {
      if (minha !== vez) return;
      var filtro = 'todas', versao = opcoes([['', 'Todas as versões']].concat(U.versoesDisponiveis(todos).map(function (v) { return [v, 'Versão ' + v]; })), ''), alto = h('div'), linhas = h('section', { class: 'pn-quadro' }), urgentes = U.itensUrgentes(todos);
      versao.setAttribute('aria-label', 'Versão do app');
      function rotulo(i) { return i.categoria ? U.ROTULOS_CATEGORIA[i.categoria] || i.categoria : i.reacao ? 'Treino: ' + (U.ROTULOS_REACAO[i.reacao] || i.reacao).toLowerCase() : 'Sem resposta marcada'; }
      function problema(i) { return U.CATEGORIAS_PROBLEMA.indexOf(i.categoria) >= 0 || i.reacao === 'problema'; }
      var F = { todas: function () { return true; }, problemas: problema, sugestao: function (i) { return i.categoria === 'sugestao'; }, duvida: function (i) { return i.categoria === 'duvida'; }, elogio: function (i) { return i.categoria === 'elogio'; }, treino: function (i) { return i.canal === 'pos_treino'; } };
      function desenhar() {
        var base = todos.filter(function (i) { return !versao.value || i.versaoApp === versao.value; }), vis = base.filter(F[filtro]);
        alto.textContent = ''; alto.append(abas([['todas', 'Todas'], ['problemas', 'Problemas'], ['sugestao', 'Sugestões'], ['duvida', 'Dúvidas'], ['elogio', 'Elogios'], ['treino', 'Depois do treino']].map(function (a) { return [a[0], a[1] + ' (' + base.filter(F[a[0]]).length + ')']; }), filtro, function (f) { filtro = f; desenhar(); }));
        linhas.textContent = ''; if (!vis.length) linhas.append(h('p', { class: 'pn-vazio' }, 'Nada aqui.'));
        vis.forEach(function (i) { linhas.append(h('div', { style: 'padding:12px 0;border-bottom:1px solid var(--ff-borda)' }, h('strong', {}, rotulo(i)), i.texto && h('p', { style: 'white-space:pre-line;overflow-wrap:anywhere;margin:4px 0' }, i.texto), h('p', { class: 'pn-nota' }, [dataHora(i.criadoEm), i.telaAtual && 'tela ' + (TELAS[i.telaAtual] || i.telaAtual), i.versaoApp && 'versão ' + i.versaoApp].filter(Boolean).join(' · ')))); });
      }
      versao.addEventListener('change', desenhar); desenhar(); corpo.textContent = '';
      if (urgentes.length) corpo.append(quadro('Precisa de atenção', null, urgentes.map(function (u) { return h('p', { style: 'margin-top:6px' }, u.item ? 'Problema logo depois do treino, em ' + dataHora(u.item.criadoEm) + '.' : u.quantidade + ' problemas na tela ' + (TELAS[u.tela] || u.tela) + ' em ' + data(u.dia) + '.'); })));
      corpo.append(alto, h('div', { class: 'pn-filtros', style: 'max-width:260px' }, versao), linhas);
    }).catch(function () { if (minha === vez) { corpo.textContent = ''; corpo.append(falhou()); } });
  }

  // ---------- planos e preços ----------
  function telaPrecos(minha, recado) {
    var corpo = h('div', {}, h('p', { class: 'pn-vazio' }, 'Carregando...'));
    mostrar(cabeca('Planos e preços', 'Os planos que você pode dar a cada academia e personal. Mudar o preço aqui não altera o site e não cobra ninguém.'), recado && aviso('ok', recado), corpo);
    P.listarFaixas().then(function (faixas) {
      if (minha !== vez) return; corpo.textContent = '';
      faixas.forEach(function (f) {
        var q = quadro((f.publico ? TIPOS[f.publico].um + ': ' : '') + f.rotulo, null, dados([['Mensalidade', f.precoMensal === 0 ? 'Grátis' : reais(f.precoMensal)], ['Anual (10 meses)', f.precoAnual ? reais(f.precoAnual) : null], ['Por aluno além do limite', reais(f.precoExcedentePorAluno)]]));
        q.append(h('div', { class: 'pn-acoes' }, botao('Mudar preço', function () {
          if (q.querySelector('.pn-form')) return;
          function br(v) { return v === null ? '' : Number(v).toFixed(2).replace('.', ','); }
          var m = h('input', { inputmode: 'decimal', placeholder: '49,90', value: br(f.precoMensal) }), e = h('input', { inputmode: 'decimal', placeholder: 'vazio = sem valor', value: br(f.precoExcedentePorAluno) });
          q.append(formulario('Mudar preço', [campo('Mensalidade em reais', m), campo('Por aluno além do limite', e)], 'Salvar preço', function () { return P.definirPrecoFaixa(f.id, valorDigitado(m, true), valorDigitado(e, true)).then(function () { telaPrecos(minha, 'Preço salvo.'); }); })); m.focus();
        })));
        corpo.append(q);
      });
    }).catch(function () { if (minha === vez) { corpo.textContent = ''; corpo.append(falhou()); } });
  }

  // ---------- atendimento ----------
  function telaAtendimento() {
    var nome = h('input', { maxlength: 120, 'aria-label': 'Nome ou e-mail do aluno', placeholder: 'Nome ou e-mail do aluno' }), lista = h('div', { role: 'status' });
    function buscar(recado) {
      var q = nome.value.trim(); lista.textContent = '';
      if (q.length < 3) { lista.append(h('p', { class: 'pn-vazio' }, 'Escreva pelo menos 3 letras.')); return; }
      rpc('admin_autorizacoes_em_papel', { p_busca: q }).then(function (r) {
        lista.textContent = ''; if (recado) lista.append(aviso('ok', recado));
        if (!r.length && !recado) lista.append(h('p', { class: 'pn-vazio' }, 'Nenhuma autorização em papel em vigor com esse nome ou e-mail.'));
        r.forEach(function (x) {
          var c = h('div', { style: 'padding:14px 0;border-top:1px solid var(--ff-borda)' }, h('strong', {}, x.nome), h('p', { class: 'pn-nota' }, x.academia + ' · assinou em ' + data(x.assinada_em)));
          c.append(h('div', { class: 'pn-acoes' }, botao('Cancelar autorização', function () {
            if (c.querySelector('.pn-form')) return;
            c.append(formulario('Apagar a saúde e as medidas de ' + x.nome + '?', [h('p', { class: 'pn-nota' }, 'É para sempre. Não tem como desfazer.')], 'Apagar e cancelar autorização', function () {
              return rpc('academia_cancelar_autorizacao_papel', { p_ficha_id: x.ficha_id }).then(function () { buscar('Autorização cancelada. Saúde e medidas apagadas.'); }, function () { throw new Error('Não deu para cancelar. Tente de novo.'); });
            }, true));
          }, 'perigo')));
          lista.append(c);
        });
      }).catch(function () { lista.textContent = ''; lista.append(h('p', { class: 'pn-vazio' }, 'Não deu para procurar agora. Tente de novo.')); });
    }
    mostrar(cabeca('Atendimento'),
      quadro('E-mail de contato', 'As mensagens de contato@ferafit.app.br ficam no Zoho Mail.', h('a', { class: 'pn-btn', href: 'https://mail.zoho.com/', target: '_blank', rel: 'noopener' }, 'Abrir o e-mail')),
      quadro('Cancelar autorização de saúde em papel', 'Para o aluno sem app que pediu por e-mail. Antes, confirme com ele a academia e a data em que assinou.',
        h('form', { class: 'pn-filtros', onsubmit: function (ev) { ev.preventDefault(); buscar(); } }, nome, h('button', { class: 'pn-btn', type: 'submit', style: 'flex:0 0 auto' }, 'Procurar')), lista));
  }

  // ---------- início ----------
  // Cobrança vencida: a conta é do banco (parceiro_status_cobranca), só para quem tem cobrança registrada.
  function vencidas() {
    return ler(tabela('parceiro_cobrancas').select('academia_id, personal_id').eq('tipo_evento', 'cobranca')).then(function (l) {
      var vistos = {};
      l.forEach(function (c) { var id = c.academia_id || c.personal_id; if (id) vistos[id] = c.academia_id ? 'academia' : 'personal'; });
      return Promise.all(Object.keys(vistos).map(function (id) { return P.statusCobranca(vistos[id], id).then(function (s) { return s.diasEmAtraso > 0 ? { tipo: vistos[id], id: id, texto: s.rotulo } : null; }); })).then(function (r) { return r.filter(Boolean); });
    });
  }
  function atualizarContas() {
    function erro() { return null; }
    return Promise.all([carregarParceiros('academia').catch(erro), carregarParceiros('personal').catch(erro), carregarPedidos().catch(erro), vencidas().catch(erro)]).then(function (r) {
      function esperando(l) { return l ? l.filter(function (p) { return p.situacao === 'aguardando'; }) : []; }
      var c = { academias: r[0], personais: r[1], aprovarAcademia: esperando(r[0]), aprovarPersonal: esperando(r[1]), pedidos: r[2] ? r[2].pedidos.filter(function (s) { return s.status === 'em_analise' || s.status === 'aprovada'; }) : [], vencidas: r[3] || [], falhou: r.some(function (x) { return x === null; }) };
      AdminCasca.contar('academias', c.aprovarAcademia.length); AdminCasca.contar('personais', c.aprovarPersonal.length); AdminCasca.contar('exercicios', c.pedidos.length);
      return c;
    });
  }
  function telaInicio(minha) {
    var fazer = quadro('Esperando você', null, h('p', { class: 'pn-vazio' }, 'Carregando...')), geral = h('div', { class: 'pn-cartoes' }), mes = h('div', { class: 'pn-cartoes' });
    mostrar(cabeca('Início', null, h('a', { class: 'pn-btn pri', href: 'admin-exercicios.html' }, 'Incluir exercício ou aparelho')), fazer,
      h('div', { class: 'pn-secao' }, h('h2', {}, 'Contas'), h('p', { class: 'pn-nota' }, 'Sem as contas de teste.')), geral,
      h('div', { class: 'pn-secao' }, h('h2', {}, 'Últimos 30 dias'), h('p', { class: 'pn-nota' }, 'As contas de teste entram nesta soma. "Antes" são os 30 dias anteriores.')), mes, h('a', { class: 'pn-btn', href: '#numeros' }, 'Ver todos os números'));
    atualizarContas().then(function (c) {
      if (minha !== vez) return;
      function linha(href, titulo, texto, cls, seloTxt) { return h('a', { class: 'pn-linha', href: href }, h('div', {}, h('strong', {}, titulo), h('small', {}, texto)), h('span', { class: 'pn-selo ' + cls }, seloTxt)); }
      var l = [];
      [['academia', c.aprovarAcademia], ['personal', c.aprovarPersonal]].forEach(function (x) { x[1].forEach(function (p) { l.push(linha('#' + TIPOS[x[0]].rota + '/' + p.id, p.nomeTela, TIPOS[x[0]].um + ' · cadastro em ' + data(p.desde), 'atencao', 'Aprovar')); }); });
      c.pedidos.forEach(function (s) { var prazo = s.status === 'em_analise' ? s.analisar_ate : s.incluir_ate, tarde = prazo && new Date(prazo) < new Date(); l.push(linha('#exercicios/pedidos', s.nome_exercicio, 'Pedido de ' + s.quem + ' · ' + (s.status === 'em_analise' ? 'responder até ' : 'colocar no app até ') + dataHora(prazo), tarde ? 'ruim' : 'atencao', tarde ? 'Atrasado' : s.status === 'em_analise' ? 'Responder' : 'Incluir')); });
      c.vencidas.forEach(function (v) { var p = ((v.tipo === 'academia' ? c.academias : c.personais) || []).find(function (x) { return x.id === v.id; }); l.push(linha('#' + TIPOS[v.tipo].rota + '/' + v.id, p ? p.nomeTela : TIPOS[v.tipo].um, 'Cobrança ' + v.texto.replace('vencido', 'vencida'), 'ruim', 'Vencida')); });
      fazer.lastChild.remove(); fazer.append.apply(fazer, l);
      if (c.falhou) fazer.append(h('p', { class: 'pn-vazio' }, 'Parte desta lista não carregou. Recarregue a página.')); else if (!l.length) fazer.append(h('p', { class: 'pn-vazio' }, 'Nada pendente: nenhum cadastro para aprovar, pedido de exercício ou cobrança vencida.'));
    });
    rpc('admin_visao_geral').then(um).catch(function () { return null; }).then(function (v) {
      v = v || {}; geral.append(cartao('Alunos', v.usuarios_aluno), cartao('Academias em uso', v.academias_ativas), cartao('Personais em uso', v.personais_ativos), cartao('Alunos ligados a um parceiro', v.vinculos_aceitos));
    });
    var p = periodo(30), a = anterior(p);
    Promise.all([chama('metricas_periodo', p), chama('metricas_periodo', a), chama('usuarios_ativos_periodo', p), chama('usuarios_ativos_periodo', a)]).then(function (r) {
      var A = um(r[0]) || {}, B = um(r[1]) || {};
      mes.append(cartao('Cadastros novos', A.cadastros_novos, B.cadastros_novos), cartao('Pessoas que treinaram', r[2], r[3]), cartao('Treinos concluídos', A.treinos_concluidos, B.treinos_concluidos));
    });
  }

  // ---------- troca de tela ----------
  function abrir() {
    var r = location.hash.slice(1).split('/').map(decodeURIComponent), minha = ++vez, id = r[0];
    if (['academias', 'personais', 'exercicios', 'numeros', 'opinioes', 'precos', 'atendimento'].indexOf(id) < 0) id = 'inicio';
    AdminCasca.marcar(id); window.scrollTo(0, 0);
    if (id === 'academias' || id === 'personais') { var tipo = id === 'academias' ? 'academia' : 'personal'; if (r[1]) telaParceiro(tipo, r[1], minha); else telaParceiros(tipo, minha); }
    else if (id === 'exercicios') telaExercicios(r[1], minha, r[2]);
    else ({ inicio: telaInicio, numeros: telaNumeros, opinioes: telaOpinioes, precos: telaPrecos, atendimento: telaAtendimento })[id](minha);
    if (id !== 'inicio') atualizarContas();
  }
  AdminCasca.iniciar('inicio', function () {
    ParceirosStoreSupabaseTestes_definirCliente(AdminComum.obterCliente()); FeedbackStoreSupabaseTestes_definirCliente(AdminComum.obterCliente()); // uma sessão só
    window.addEventListener('hashchange', abrir); abrir();
  });
})();
