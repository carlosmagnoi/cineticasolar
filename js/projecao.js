// Cinética Solar — tela de resultados (projeção de economia).
// Abre quando o simulador é enviado (evento "cinetica:resultado", disparado por js/site.js)
// e exibe o resultado de window.Cinetica.calcular (js/calculo.js). Não tem fórmulas próprias.
// O Chart.js (js/vendor) é baixado quando a pessoa começa a preencher o simulador.
(function () {
  'use strict';

  var tela = document.getElementById('projecao');
  var C = window.Cinetica;
  if (!tela || !C || !C.calcular) return;

  var CHART_JS = 'js/vendor/chart.umd.min.js?v=4.6.3';
  var HASH = '#resultado';
  var semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');
  var COR = {
    solar: '#B8F34A',                        // verde-lima: economia (destaque)
    solarArea: 'rgba(184, 243, 74, 0.12)',
    contexto: 'rgba(255, 255, 255, 0.38)',   // cinza de contexto
    comSolar: 'rgba(255, 255, 255, 0.66)',
    negativo: 'rgba(255, 255, 255, 0.55)',
    negativoArea: 'rgba(255, 255, 255, 0.07)',
    superficie: '#0B3F2E',
    grade: 'rgba(255, 255, 255, 0.08)',
    zero: 'rgba(255, 255, 255, 0.32)',
    texto: 'rgba(255, 255, 255, 0.72)',
    textoForte: '#FFFFFF'
  };

  var $ = function (sel) { return tela.querySelector(sel); };
  var campos = {};
  tela.querySelectorAll('[data-indicador]').forEach(function (el) { campos[el.getAttribute('data-indicador')] = el; });
  var el = {
    titulo: $('#titulo-projecao'), corpo: $('.tela-resultado__corpo'), dados: $('[data-dados-usados]'),
    aviso: $('[data-projecao-aviso]'), tabela: $('[data-projecao-tabela]'), premissas: $('[data-premissas]'),
    legGasto: $('[data-legenda-gasto]'), legEvolucao: $('[data-legenda-evolucao]'),
    retDados: $('[data-retorno-dados]'), retGrafico: $('[data-retorno-grafico]'), retVazio: $('[data-retorno-vazio]'),
    retInv: $('[data-retorno="investimento"]'), retAnos: $('[data-retorno="anos"]'),
    retFinal: $('[data-retorno="final"]'), retFinalRotulo: $('[data-retorno="final-rotulo"]')
  };
  var formPeriodo = document.querySelector('#simulador select[name="periodo"]');
  // Tudo o que fica atrás da tela de resultados deixa de receber foco e cliques enquanto ela está aberta.
  var fundo = [document.querySelector('[data-topo]'), document.getElementById('conteudo'),
    document.querySelector('.rodape'), document.querySelector('[data-wpp]')].filter(Boolean);

  var estado = { r: null, entrada: null, periodo: 20, aberta: false };
  var anterior = {}, animacoes = {}, graficos = null, chartPronto = null, focoAntes = null;

  var compacto = function (v) {
    return (v < 0 ? '−' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  };
  var pct = function (v) { return C.numero(v * 100) + '%'; };
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  /* ---------- Contagem animada ---------- */
  function contar(chave, ate, formatar) {
    var alvo = campos[chave], de = anterior[chave];
    anterior[chave] = ate;
    cancelAnimationFrame(animacoes[chave]);
    if (semMovimento.matches || de == null || de === ate) { alvo.textContent = formatar(ate); return; }
    var inicio = null, dur = 750;
    function passo(t) {
      if (inicio === null) inicio = t;
      var p = Math.min(1, (t - inicio) / dur), e = 1 - Math.pow(1 - p, 3);
      alvo.textContent = formatar(de + (ate - de) * e);
      if (p < 1) animacoes[chave] = requestAnimationFrame(passo);
    }
    animacoes[chave] = requestAnimationFrame(passo);
  }

  /* ---------- Conteúdo ---------- */
  function atualizarIndicadores() {
    var r = estado.r, p = estado.periodo;
    contar('acumulado', r.marcos[p], C.brl);
    campos['acumulado-texto'].textContent = 'em ' + p + ' anos' +
      (r.premissas.reajuste ? ', com reajuste de ' + pct(r.premissas.reajuste) + ' ao ano' : ', com a tarifa de hoje');
    contar('mes', r.economiaMes, C.brl);
    contar('ano', r.economiaAno, C.brl);
    contar('apos', r.contaApos, C.brl);
    campos['apos-texto'].textContent = 'hoje: ' + C.brl(r.conta) + ' por mês';
    if (r.kwp > 0) {
      contar('kwp', r.kwp, function (v) { return C.numero(v) + ' kWp'; });
      campos.placas.textContent = 'cerca de ' + r.placas + (r.placas === 1 ? ' placa' : ' placas') + ' (estimado)';
    } else {
      anterior.kwp = null; campos.kwp.textContent = 'Não indicada';
      campos.placas.textContent = 'consumo próximo do mínimo cobrado';
    }
  }

  function atualizarDados() {
    var r = estado.r, e = estado.entrada, pr = r.premissas;
    var estimado = ' <small>estimado</small>';
    var linhas = [
      ['Conta média', C.brl(r.conta) + ' por mês'],
      ['Local', esc(e.cidade) + '/' + esc(e.uf) + ' · ' + C.numero(pr.hsp) + ' h de sol por dia'],
      ['Tipo de ligação', pr.ligacaoInformada ? pr.ligacao : 'Não informado' + ' <small>considerado trifásico</small>'],
      ['Consumo', C.numero(pr.consumo, 0) + ' kWh por mês' + (pr.tarifaDaConta ? '' : estimado)],
      ['Valor do sistema', r.retorno ? C.brl(r.retorno.investimento) : 'Não informado'],
      ['Período', estado.periodo + ' anos']
    ];
    el.dados.innerHTML = linhas.map(function (l) { return '<div><dt>' + l[0] + '</dt><dd>' + l[1] + '</dd></div>'; }).join('');

    if (r.semEconomia) {
      el.aviso.textContent = 'Com essa conta, o consumo fica perto do mínimo que a distribuidora sempre cobra (' + pr.minimoKwh +
        ' kWh na ligação ' + pr.ligacao.toLowerCase() + '). A economia com energia solar seria pequena.';
      el.aviso.hidden = false;
    } else el.aviso.hidden = true;
  }

  function atualizarPremissas() {
    var pr = estado.r.premissas;
    var itens = [
      pr.tarifaDaConta
        ? 'Tarifa de R$ ' + C.numero(pr.tarifa, 2) + '/kWh, calculada pela sua conta e pelo consumo informado'
        : 'Tarifa de referência de R$ ' + C.numero(pr.tarifa, 2) + '/kWh (estimada). Informe o consumo em kWh para usar a tarifa da sua conta',
      'Consumo de ' + C.numero(pr.consumo, 0) + ' kWh por mês, constante ao longo dos anos',
      'Média de ' + C.numero(pr.hsp) + ' horas de sol pleno por dia' + (pr.uf ? ' em ' + pr.uf : '') + ' e rendimento do sistema de ' + pct(pr.rendimento),
      'Custo mínimo da distribuidora de ' + pr.minimoKwh + ' kWh (' + C.brl(pr.minimoReais) + ' por mês), ligação ' + pr.ligacao.toLowerCase() +
        (pr.ligacaoInformada ? '' : ', usada quando o tipo não é informado'),
      pr.outras ? 'Iluminação pública e outras taxas de ' + C.brl(pr.outras) + ' por mês, que continuam após a instalação' : 'Sem iluminação pública ou outras taxas informadas',
      pr.reajuste ? 'Reajuste da tarifa de ' + pct(pr.reajuste) + ' ao ano' : 'Tarifa constante, sem reajuste',
      pr.degradacao ? 'Perda de geração das placas de ' + pct(pr.degradacao) + ' ao ano' : 'Sem perda de geração das placas ao longo dos anos',
      'Placas de referência de ' + C.numero(pr.placaKwp * 1000, 0) + ' W'
    ];
    el.premissas.innerHTML = itens.map(function (t) { return '<li>' + t + '</li>'; }).join('');
  }

  function atualizarRetorno() {
    var ret = estado.r.retorno, p = estado.periodo;
    el.retDados.hidden = !ret; el.retGrafico.hidden = !ret; el.retVazio.hidden = !!ret;
    if (!ret) return;
    el.retInv.textContent = C.brl(ret.investimento);
    el.retAnos.textContent = ret.anos != null ? C.periodo(ret.anos) : 'acima de 20 anos';
    el.retFinalRotulo.textContent = 'Saldo em ' + p + ' anos';
    el.retFinal.textContent = C.brl(C.resumoPeriodo(estado.r, p).saldo);
  }

  function atualizarLegendas() {
    var p = estado.periodo;
    el.legGasto.textContent = 'Sem energia solar e com energia solar, somando ' + p + ' anos';
    el.legEvolucao.textContent = 'Soma da economia estimada, ano a ano, em ' + p + ' anos';
  }

  // Tabela com os mesmos números dos gráficos.
  function atualizarTabela() {
    var r = estado.r, ret = r.retorno, p = estado.periodo, total = C.resumoPeriodo(r, p);
    var linhas = r.anos.slice(0, p).map(function (a, i) {
      var marco = r.marcos[a.ano] != null ? ' class="is-marco"' : '';
      return '<tr' + marco + '><th scope="row">' + a.ano + 'º</th><td>' + C.brl(a.contaSemAno) + '</td><td>' + C.brl(a.contaComAno) +
        '</td><td>' + C.brl(a.economiaAno) + '</td><td>' + C.brl(a.acumulado) + '</td>' +
        (ret ? '<td>' + C.brl(ret.saldo[i + 1]) + '</td>' : '') + '</tr>';
    }).join('');
    el.tabela.innerHTML =
      '<table><caption>Resumo</caption><tbody>' +
      '<tr><th scope="row">Conta atual (mês)</th><td>' + C.brl(r.conta) + '</td></tr>' +
      '<tr><th scope="row">Conta estimada com energia solar (mês)</th><td>' + C.brl(r.contaApos) + '</td></tr>' +
      '<tr><th scope="row">Gasto sem energia solar em ' + p + ' anos</th><td>' + C.brl(total.gastoSem) + '</td></tr>' +
      '<tr><th scope="row">Gasto com energia solar em ' + p + ' anos</th><td>' + C.brl(total.gastoCom) + '</td></tr>' +
      C.PREMISSAS.marcos.map(function (m) { return '<tr><th scope="row">Economia acumulada em ' + m + ' anos</th><td>' + C.brl(r.marcos[m]) + '</td></tr>'; }).join('') +
      '</tbody></table>' +
      '<table class="tabela-anos"><caption>Projeção ano a ano (valores por ano)</caption><thead><tr><th scope="col">Ano</th>' +
      '<th scope="col">Sem energia solar</th><th scope="col">Com energia solar</th><th scope="col">Economia no ano</th>' +
      '<th scope="col">Economia acumulada</th>' + (ret ? '<th scope="col">Saldo após o investimento</th>' : '') +
      '</tr></thead><tbody>' + linhas + '</tbody></table>';
  }

  /* ---------- Gráficos ---------- */
  function carregarChart() {
    if (window.Chart) return Promise.resolve();
    if (chartPronto) return chartPronto;
    chartPronto = new Promise(function (ok, falha) {
      var s = document.createElement('script');
      s.src = CHART_JS; s.async = true; s.onload = ok;
      s.onerror = function () { chartPronto = null; falha(); };
      document.head.appendChild(s);
    });
    return chartPronto;
  }

  function texto(ctx, t, x, y, alinhar, cor, peso, base) {
    ctx.font = (peso || 700) + ' 13px Manrope, Inter, sans-serif';
    ctx.fillStyle = cor || COR.textoForte;
    ctx.textAlign = alinhar; ctx.textBaseline = base || 'middle';
    ctx.fillText(t, x, y);
  }
  var estreito = function (chart) { return chart.width < 420; };
  function rotuloAnos(chart, n, ultimo) { return estreito(chart) && n !== ultimo ? String(n) : n + (n === 1 ? ' ano' : ' anos'); }

  // Valor no fim de cada barra horizontal.
  var rotulosBarras = {
    id: 'rotulosBarras',
    afterDatasetsDraw: function (chart) {
      var ctx = chart.ctx; ctx.save();
      chart.getDatasetMeta(0).data.forEach(function (b, i) {
        var v = chart.data.datasets[0].data[i];
        texto(ctx, estreito(chart) ? compacto(v) : C.brl(v), b.x + 8, b.y, 'left');
      });
      ctx.restore();
    }
  };

  // Valor acima de cada coluna (período escolhido em destaque).
  var rotulosColunas = {
    id: 'rotulosColunas',
    afterDatasetsDraw: function (chart) {
      var ctx = chart.ctx; ctx.save();
      chart.getDatasetMeta(0).data.forEach(function (b, i) {
        var ativo = C.PREMISSAS.marcos[i] === estado.periodo;
        texto(ctx, compacto(chart.data.datasets[0].data[i]), b.x, b.y - 8, 'center', ativo ? COR.textoForte : COR.texto, ativo ? 800 : 600, 'bottom');
      });
      ctx.restore();
    }
  };

  // Valores nos marcos de 5, 10, 15 e 20 anos dentro do período.
  var rotulosMarcos = {
    id: 'rotulosMarcos',
    afterDatasetsDraw: function (chart) {
      var ctx = chart.ctx, meta = chart.getDatasetMeta(0), p = estado.periodo;
      ctx.save();
      C.PREMISSAS.marcos.forEach(function (m) {
        if (m > p) return;
        var pt = meta.data[m - 1]; if (!pt) return;
        var v = chart.data.datasets[0].data[m - 1], ativo = m === p;
        if (estreito(chart)) { if (ativo) texto(ctx, compacto(v), pt.x - 12, pt.y, 'right', COR.textoForte, 800); return; }
        texto(ctx, ativo ? C.brl(v) : compacto(v), ativo ? pt.x + 4 : pt.x, pt.y - 18, ativo ? 'right' : 'center', ativo ? COR.textoForte : COR.texto, ativo ? 800 : 600);
      });
      ctx.restore();
    }
  };

  var mira = {
    id: 'mira',
    afterDraw: function (chart) {
      var ativo = chart.tooltip && chart.tooltip.getActiveElements();
      if (!ativo || !ativo.length) return;
      var x = ativo[0].element.x, a = chart.chartArea, ctx = chart.ctx;
      ctx.save(); ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.stroke(); ctx.restore();
    }
  };

  var pontoRetorno = {
    id: 'pontoRetorno',
    afterDatasetsDraw: function (chart) {
      var ret = estado.r && estado.r.retorno;
      if (!ret || ret.anos == null || ret.anos > estado.periodo) return;
      var x = chart.scales.x.getPixelForValue(ret.anos), y = chart.scales.y.getPixelForValue(0), a = chart.chartArea, ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = 'rgba(184, 243, 74, 0.6)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, a.top + 12); ctx.lineTo(x, a.bottom); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fillStyle = COR.solar; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = COR.superficie; ctx.stroke();
      var t = 'Retorno em ' + C.periodo(ret.anos);
      ctx.font = '700 13px Manrope, Inter, sans-serif';
      var meia = ctx.measureText(t).width / 2;
      texto(ctx, t, Math.min(Math.max(x, a.left + meia), chart.width - meia - 2), a.top - 8, 'center');
      ctx.restore();
    }
  };

  function opcoesBase(tituloDica) {
    return {
      responsive: true, maintainAspectRatio: false,
      animation: semMovimento.matches ? false : { duration: 600, easing: 'easeOutCubic' },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#FFFFFF', titleColor: '#073B2A', bodyColor: '#172B25',
          titleFont: { family: 'Manrope', weight: '700' }, bodyFont: { family: 'Inter' },
          padding: 12, cornerRadius: 12, displayColors: false,
          callbacks: {
            title: tituloDica,
            label: function (c) { return c.dataset.label + ': ' + C.brl(c.chart.options.indexAxis === 'y' ? c.parsed.x : c.parsed.y); }
          }
        }
      }
    };
  }

  // Dados de cada gráfico, sempre derivados do resultado da simulação.
  function dadosGasto() { var t = C.resumoPeriodo(estado.r, estado.periodo); return [t.gastoSem, t.gastoCom, t.economia]; }
  function dadosEvolucao() { return estado.r.anos.slice(0, estado.periodo).map(function (a) { return a.acumulado; }); }
  function dadosPeriodos() { return C.PREMISSAS.marcos.map(function (m) { return estado.r.marcos[m]; }); }
  function coresPeriodos() { return C.PREMISSAS.marcos.map(function (m) { return m === estado.periodo ? COR.solar : COR.contexto; }); }
  function dadosSaldo() {
    var ret = estado.r.retorno;
    return ret ? ret.saldo.slice(0, estado.periodo + 1).map(function (v, i) { return { x: i, y: v }; }) : [];
  }
  function rotulosEvolucao() { return estado.r.anos.slice(0, estado.periodo).map(function (a) { return String(a.ano); }); }

  function criarGraficos() {
    var Chart = window.Chart;
    Chart.defaults.font.family = 'Inter, ui-sans-serif, system-ui, sans-serif';
    Chart.defaults.color = COR.texto;
    var fonteRotulo = function (c) { return { family: 'Manrope', weight: '700', size: c.chart.width < 360 ? 12 : 13, lineHeight: 1.25 }; };

    var gasto = opcoesBase(function (i) { return [].concat(i[0].label).join(' '); });
    gasto.indexAxis = 'y';
    gasto.layout = { padding: { right: 86 } };
    gasto.scales = {
      x: { display: false, beginAtZero: true },
      y: { grid: { display: false }, border: { color: COR.grade }, ticks: { color: COR.textoForte, font: fonteRotulo } }
    };

    var evolucao = opcoesBase(function (i) { return (i[0].dataIndex + 1) + 'º ano'; });
    evolucao.interaction = { mode: 'index', intersect: false };
    evolucao.layout = { padding: { top: 30, right: 8 } };
    evolucao.scales = {
      x: { grid: { display: false }, border: { color: COR.grade }, ticks: { autoSkip: false, maxRotation: 0,
        callback: function (v, i) { var n = i + 1, p = estado.periodo; var todos = p <= 5 || (p <= 10 && !estreito(this.chart)); return (todos || n % 5 === 0) ? rotuloAnos(this.chart, n, p) : ''; } } },
      y: { beginAtZero: true, grid: { color: COR.grade }, border: { display: false }, ticks: { maxTicksLimit: 5, callback: compacto } }
    };

    var periodos = opcoesBase(function (i) { return 'Em ' + i[0].label; });
    periodos.layout = { padding: { top: 26 } };
    periodos.scales = {
      x: { grid: { display: false }, border: { color: COR.grade }, ticks: { color: COR.textoForte, font: fonteRotulo } },
      y: { display: false, beginAtZero: true }
    };
    // Clicar numa coluna escolhe o período.
    periodos.onClick = function (ev, itens) { if (itens.length) escolherPeriodo(C.PREMISSAS.marcos[itens[0].index]); };
    periodos.onHover = function (ev, itens) { ev.native.target.style.cursor = itens.length ? 'pointer' : 'default'; };

    var saldo = opcoesBase(function (i) { return i[0].parsed.x ? i[0].parsed.x + 'º ano' : 'Na instalação'; });
    saldo.interaction = { mode: 'index', intersect: false };
    saldo.layout = { padding: { top: 30, right: 8 } };
    saldo.scales = {
      x: { type: 'linear', min: 0, max: estado.periodo, grid: { display: false }, border: { color: COR.grade },
        ticks: { stepSize: 5, maxRotation: 0, callback: function (v) { return v ? rotuloAnos(this.chart, v, estado.periodo) : 'Hoje'; } } },
      y: { grid: { color: function (c) { return c.tick.value === 0 ? COR.zero : COR.grade; } }, border: { display: false },
        ticks: { maxTicksLimit: 6, callback: compacto } }
    };

    graficos = {
      gasto: new Chart(document.getElementById('grafico-comparacao'), {
        type: 'bar',
        data: {
          labels: [['Sem energia', 'solar'], ['Com energia', 'solar'], 'Economia'],
          datasets: [{ label: 'Valor no período', data: dadosGasto(), backgroundColor: [COR.contexto, COR.comSolar, COR.solar],
            borderRadius: { topRight: 4, bottomRight: 4 }, borderSkipped: 'start', barThickness: 24 }]
        },
        options: gasto, plugins: [rotulosBarras]
      }),
      evolucao: new Chart(document.getElementById('grafico-acumulado'), {
        type: 'line',
        data: {
          labels: rotulosEvolucao(),
          datasets: [{
            label: 'Economia acumulada', data: dadosEvolucao(),
            borderColor: COR.solar, backgroundColor: COR.solarArea, fill: 'origin', borderWidth: 2, tension: 0, borderJoinStyle: 'round',
            pointRadius: function (c) { var n = c.dataIndex + 1; return n === estado.periodo ? 6 : estado.r.marcos[n] != null ? 4 : 0; },
            pointHoverRadius: 6, pointHitRadius: 14, pointBackgroundColor: COR.solar, pointBorderColor: COR.superficie, pointBorderWidth: 2
          }]
        },
        options: evolucao, plugins: [rotulosMarcos, mira]
      }),
      periodos: new Chart(document.getElementById('grafico-periodos'), {
        type: 'bar',
        data: {
          labels: C.PREMISSAS.marcos.map(function (m) { return m + ' anos'; }),
          datasets: [{ label: 'Economia acumulada', data: dadosPeriodos(), backgroundColor: coresPeriodos(),
            borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'start', maxBarThickness: 44 }]
        },
        options: periodos, plugins: [rotulosColunas]
      }),
      saldo: null
    };
    graficos.criarSaldo = function () {
      graficos.saldo = new Chart(document.getElementById('grafico-retorno'), {
        type: 'line',
        data: { datasets: [{
          label: 'Saldo estimado', data: dadosSaldo(), borderWidth: 2, tension: 0,
          pointRadius: 0, pointHoverRadius: 5, pointHitRadius: 12, pointBackgroundColor: COR.solar, pointBorderColor: COR.superficie, pointBorderWidth: 2,
          borderColor: COR.solar,
          segment: { borderColor: function (c) { return c.p1.parsed.y <= 0 ? COR.negativo : COR.solar; } },
          fill: { target: { value: 0 }, above: COR.solarArea, below: COR.negativoArea }
        }] },
        options: saldo, plugins: [pontoRetorno, mira]
      });
    };
    if (estado.r.retorno) graficos.criarSaldo();
  }

  function atualizarGraficos() {
    if (!graficos) return;
    graficos.gasto.data.datasets[0].data = dadosGasto();
    graficos.gasto.update();
    graficos.evolucao.data.labels = rotulosEvolucao();
    graficos.evolucao.data.datasets[0].data = dadosEvolucao();
    graficos.evolucao.update();
    graficos.periodos.data.datasets[0].data = dadosPeriodos();
    graficos.periodos.data.datasets[0].backgroundColor = coresPeriodos();
    graficos.periodos.update();
    if (estado.r.retorno) {
      if (!graficos.saldo) graficos.criarSaldo();
      else {
        graficos.saldo.options.scales.x.max = estado.periodo;
        graficos.saldo.data.datasets[0].data = dadosSaldo();
        graficos.saldo.update();
      }
    }
  }

  function prepararGraficos() {
    carregarChart().then(function () {
      if (!estado.aberta) return;
      tela.classList.remove('projecao--sem-graficos');
      if (graficos) atualizarGraficos(); else criarGraficos();
    }).catch(function () { tela.classList.add('projecao--sem-graficos'); }); // indicadores e tabela continuam
  }

  function atualizarTudo() {
    atualizarDados();
    atualizarLegendas();
    atualizarIndicadores();
    atualizarRetorno();
    atualizarPremissas();
    atualizarTabela();
    atualizarGraficos();
  }

  /* ---------- Período ---------- */
  function escolherPeriodo(p) {
    if (C.PREMISSAS.marcos.indexOf(p) === -1) p = 20;
    estado.periodo = p;
    tela.querySelectorAll('input[name="periodo-tela"]').forEach(function (r) { r.checked = Number(r.value) === p; });
    if (formPeriodo && formPeriodo.value !== String(p)) formPeriodo.value = String(p); // ao voltar, o formulário mantém a escolha
    if (estado.r) atualizarTudo();
  }
  tela.querySelectorAll('input[name="periodo-tela"]').forEach(function (radio) {
    radio.addEventListener('change', function () { escolherPeriodo(Number(radio.value)); });
  });

  /* ---------- Abrir e fechar a tela ---------- */
  function abrir(restaurado) {
    var jaAberta = estado.aberta;
    estado.aberta = true;
    if (!jaAberta) {
      focoAntes = document.activeElement;
      tela.hidden = false;
      document.documentElement.classList.add('tela-aberta');
      fundo.forEach(function (n) { n.inert = true; n.setAttribute('aria-hidden', 'true'); });
      tela.scrollTop = 0;
      void tela.offsetWidth; // aplica o estado inicial antes da transição
      tela.classList.add('is-aberta');
      if (restaurado) history.replaceState({ cinetica: 'resultado' }, '', HASH);
      else if (!history.state || history.state.cinetica !== 'resultado') history.pushState({ cinetica: 'resultado' }, '', HASH);
    }
    // os números contam a partir do zero a cada nova simulação
    anterior = { acumulado: 0, mes: 0, ano: 0, apos: 0, kwp: 0 };
    atualizarTudo();
    el.titulo.focus({ preventScroll: true });
    requestAnimationFrame(prepararGraficos);
    tela.dispatchEvent(new Event('scroll')); // posiciona o fundo com parallax (js/site.js) logo ao abrir
  }

  function fechar(campo) {
    if (!estado.aberta) return;
    estado.aberta = false;
    tela.classList.remove('is-aberta');
    document.documentElement.classList.remove('tela-aberta');
    fundo.forEach(function (n) { n.inert = false; n.removeAttribute('aria-hidden'); });
    var esconder = function () { if (!estado.aberta) tela.hidden = true; };
    if (semMovimento.matches) esconder(); else setTimeout(esconder, 350);
    // volta ao formulário com os dados preenchidos
    document.dispatchEvent(new CustomEvent('cinetica:editar', { detail: { campo: campo } }));
  }

  // "Refazer simulação" volta pelo histórico, para o botão voltar do navegador funcionar igual.
  var campoPedido = null;
  function refazer(campo) {
    if (history.state && history.state.cinetica === 'resultado') { campoPedido = campo; history.back(); }
    else { history.replaceState(null, '', location.pathname + location.search); fechar(campo); }
  }
  tela.querySelectorAll('[data-refazer]').forEach(function (b) {
    b.addEventListener('click', function () { refazer(b.getAttribute('data-refazer') || null); });
  });
  window.addEventListener('popstate', function (e) {
    var querResultado = e.state && e.state.cinetica === 'resultado';
    if (!querResultado && estado.aberta) { fechar(campoPedido); campoPedido = null; }
    else if (querResultado && !estado.aberta && estado.r) abrir(true);
  });
  tela.addEventListener('keydown', function (e) { if (e.key === 'Escape') refazer(null); });

  /* ---------- Entrada: simulação enviada ---------- */
  document.addEventListener('cinetica:resultado', function (e) {
    var d = e.detail;
    estado.r = d.resultado;
    estado.entrada = d.entrada;
    tela.querySelectorAll('[data-projecao-whatsapp]').forEach(function (a) { a.href = d.link; });
    escolherPeriodo(d.entrada.periodo);
    abrir(d.restaurado);
  });

  // Baixa o Chart.js quando a pessoa começa a preencher o simulador, para os gráficos abrirem sem espera.
  var form = document.querySelector('#simulador form');
  if (form) form.addEventListener('focusin', function pre() { form.removeEventListener('focusin', pre); carregarChart().catch(function () {}); });
})();
