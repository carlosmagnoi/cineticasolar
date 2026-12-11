// Cinética Solar — projeção de economia (simulação ilustrativa).
// Usa o mesmo cálculo do simulador (window.Cinetica.calcular, em js/site.js).
// O Chart.js (js/vendor) só é baixado quando a seção chega perto da tela.
(function () {
  'use strict';

  var secao = document.getElementById('projecao');
  if (!secao || !window.Cinetica) return;

  var C = window.Cinetica;
  var ANOS = 10;
  var CHART_JS = 'js/vendor/chart.umd.min.js?v=4.6.3';
  var COR = {
    solar: '#B8F34A',                      // verde-lima: energia solar (destaque)
    solarArea: 'rgba(184, 243, 74, 0.12)', // lavagem de ~10% sob a linha
    convencional: 'rgba(255, 255, 255, 0.38)', // cinza de contexto
    superficie: '#073B2A',
    grade: 'rgba(255, 255, 255, 0.08)',
    texto: 'rgba(255, 255, 255, 0.72)',
    textoForte: '#FFFFFF'
  };

  var faixa = document.getElementById('projecao-conta');
  var saida = document.getElementById('projecao-valor');
  var referencia = secao.querySelector('[data-projecao-referencia]');
  var tabela = secao.querySelector('[data-projecao-tabela]');
  var campos = {};
  secao.querySelectorAll('[data-indicador]').forEach(function (el) { campos[el.getAttribute('data-indicador')] = el; });

  var estado = { conta: Number(faixa.value), uf: '' };
  var anterior = {};
  var graficos = null, chartPronto = null, visivel = false;

  var compacto = function (v) {
    return 'R$ ' + v.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  };
  var kwpTexto = function (v) { return v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' kWp'; };

  function dados() {
    var r = C.calcular(estado.conta, estado.uf);
    var anual = r.conta * 12;
    var acumulado = [];
    for (var a = 1; a <= ANOS; a++) acumulado.push(Math.round(r.eco * 12 * a));
    return { r: r, anualConvencional: anual, anualSolar: anual - r.eco * 12, acumulado: acumulado };
  }

  /* ---------- Contagem animada dos indicadores ---------- */
  function contar(el, de, ate, formatar) {
    if (C.semMovimento.matches || de === ate) { el.textContent = formatar(ate); return; }
    var inicio = null, dur = 700;
    function passo(t) {
      if (inicio === null) inicio = t;
      var p = Math.min(1, (t - inicio) / dur);
      var e = 1 - Math.pow(1 - p, 3); // desacelera no fim
      el.textContent = formatar(de + (ate - de) * e);
      if (p < 1) requestAnimationFrame(passo);
    }
    requestAnimationFrame(passo);
  }

  function atualizarIndicadores(d, animar) {
    var alvo = { mes: d.r.eco, ano: d.r.eco * 12, dez: d.acumulado[ANOS - 1], kwp: d.r.kwp };
    var fmt = { mes: C.brl, ano: C.brl, dez: C.brl, kwp: kwpTexto };
    Object.keys(alvo).forEach(function (k) {
      var de = animar ? (anterior[k] != null ? anterior[k] : 0) : alvo[k];
      contar(campos[k], de, alvo[k], fmt[k]);
      anterior[k] = alvo[k];
    });
    campos.placas.textContent = 'cerca de ' + d.r.placas + (d.r.placas === 1 ? ' placa' : ' placas');
  }

  /* ---------- Tabela (mesmos valores dos gráficos) ---------- */
  function atualizarTabela(d) {
    var linhas = d.acumulado.map(function (v, i) {
      return '<tr><th scope="row">' + (i + 1) + (i ? ' anos' : ' ano') + '</th><td>' + C.brl(v) + '</td></tr>';
    }).join('');
    tabela.innerHTML =
      '<table><caption>Custo de energia em 1 ano</caption>' +
      '<thead><tr><th scope="col">Cenário</th><th scope="col">Valor por ano</th></tr></thead><tbody>' +
      '<tr><th scope="row">Conta convencional</th><td>' + C.brl(d.anualConvencional) + '</td></tr>' +
      '<tr><th scope="row">Com energia solar</th><td>' + C.brl(d.anualSolar) + '</td></tr></tbody></table>' +
      '<table><caption>Economia acumulada</caption>' +
      '<thead><tr><th scope="col">Período</th><th scope="col">Economia acumulada</th></tr></thead><tbody>' + linhas + '</tbody></table>';
  }

  /* ---------- Gráficos ---------- */
  function carregarChart() {
    if (window.Chart) return Promise.resolve();
    if (chartPronto) return chartPronto;
    chartPronto = new Promise(function (ok, falha) {
      var s = document.createElement('script');
      s.src = CHART_JS; s.async = true;
      s.onload = ok; s.onerror = falha;
      document.head.appendChild(s);
    });
    return chartPronto;
  }

  // Escreve o valor no fim de cada barra e no último ponto da linha (rótulos diretos e seletivos).
  var rotulosDiretos = {
    id: 'rotulosDiretos',
    afterDatasetsDraw: function (chart) {
      var ctx = chart.ctx;
      ctx.save();
      ctx.font = '700 13px Manrope, Inter, sans-serif';
      ctx.fillStyle = COR.textoForte;
      ctx.textBaseline = 'middle';
      var meta = chart.getDatasetMeta(0);
      if (chart.config.type === 'bar') {
        meta.data.forEach(function (barra, i) {
          var v = chart.data.datasets[0].data[i];
          var texto = C.brl(v), larg = ctx.measureText(texto).width;
          var x = barra.x + 8;
          if (x + larg > chart.chartArea.right + 70) { x = barra.x - larg - 8; ctx.fillStyle = COR.superficie; }
          ctx.textAlign = 'left';
          ctx.fillText(texto, x, barra.y);
          ctx.fillStyle = COR.textoForte;
        });
      } else {
        var ultimo = meta.data[meta.data.length - 1];
        if (ultimo) {
          var vu = chart.data.datasets[0].data[meta.data.length - 1];
          ctx.textAlign = 'right';
          ctx.fillText(C.brl(vu), ultimo.x - 10, ultimo.y - 16);
        }
      }
      ctx.restore();
    }
  };

  // Linha vertical que acompanha o cursor no gráfico de linha.
  var miraVertical = {
    id: 'miraVertical',
    afterDraw: function (chart) {
      var ativo = chart.tooltip && chart.tooltip.getActiveElements();
      if (!ativo || !ativo.length) return;
      var x = ativo[0].element.x, a = chart.chartArea, ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.stroke();
      ctx.restore();
    }
  };

  function opcoesBase() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: C.semMovimento.matches ? false : { duration: 700, easing: 'easeOutCubic' },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#FFFFFF', titleColor: '#073B2A', bodyColor: '#172B25',
          titleFont: { family: 'Manrope', weight: '700' }, bodyFont: { family: 'Inter' },
          padding: 12, cornerRadius: 12, displayColors: true, boxPadding: 4,
          callbacks: { label: function (c) { return ' ' + c.dataset.label + ': ' + C.brl(c.parsed[c.chart.config.type === 'bar' ? 'x' : 'y']); } }
        }
      }
    };
  }

  function criarGraficos(d) {
    var Chart = window.Chart;
    Chart.defaults.font.family = 'Inter, ui-sans-serif, system-ui, sans-serif';
    Chart.defaults.color = COR.texto;

    var barras = opcoesBase();
    barras.indexAxis = 'y';
    barras.layout = { padding: { right: 72 } };
    barras.scales = {
      // Barras com rótulo direto: eixo de valores oculto e escala ajustada ao maior valor.
      x: { display: false, beginAtZero: true, max: d.anualConvencional },
      y: { grid: { display: false }, border: { color: COR.grade },
        ticks: { color: COR.textoForte, font: function (c) { return { family: 'Manrope', weight: '700', size: c.chart.width < 360 ? 12 : 13, lineHeight: 1.25 }; } } }
    };

    var linha = opcoesBase();
    linha.interaction = { mode: 'index', intersect: false };
    linha.layout = { padding: { top: 28, right: 6 } };
    linha.scales = {
      x: { grid: { display: false }, border: { color: COR.grade }, ticks: { maxRotation: 0, autoSkipPadding: 12 } },
      y: { beginAtZero: true, grid: { color: COR.grade }, border: { display: false },
        ticks: { maxTicksLimit: 5, callback: function (v) { return compacto(v); } } }
    };

    graficos = {
      barras: new Chart(document.getElementById('grafico-comparacao'), {
        type: 'bar',
        data: {
          labels: ['Convencional', ['Com energia', 'solar']],
          datasets: [{
            label: 'Custo em 1 ano',
            data: [d.anualConvencional, d.anualSolar],
            backgroundColor: [COR.convencional, COR.solar],
            borderRadius: { topRight: 4, bottomRight: 4 }, borderSkipped: 'start',
            barThickness: 24, maxBarThickness: 24
          }]
        },
        options: barras,
        plugins: [rotulosDiretos]
      }),
      linha: new Chart(document.getElementById('grafico-acumulado'), {
        type: 'line',
        data: {
          labels: d.acumulado.map(function (_, i) { return (i + 1) + (i ? ' anos' : ' ano'); }),
          datasets: [{
            label: 'Economia acumulada',
            data: d.acumulado,
            borderColor: COR.solar, backgroundColor: COR.solarArea, fill: 'origin',
            borderWidth: 2, tension: 0, borderJoinStyle: 'round', borderCapStyle: 'round',
            pointRadius: function (c) { return c.dataIndex === d.acumulado.length - 1 ? 5 : 0; },
            pointHoverRadius: 5, pointHitRadius: 18,
            pointBackgroundColor: COR.solar, pointBorderColor: COR.superficie, pointBorderWidth: 2
          }]
        },
        options: linha,
        plugins: [rotulosDiretos, miraVertical]
      })
    };
  }

  function atualizarGraficos(d) {
    if (!graficos) return;
    graficos.barras.data.datasets[0].data = [d.anualConvencional, d.anualSolar];
    graficos.barras.options.scales.x.max = d.anualConvencional;
    graficos.barras.update();
    graficos.linha.data.datasets[0].data = d.acumulado;
    graficos.linha.update();
  }

  /* ---------- Atualização geral ---------- */
  function atualizar(animar) {
    var d = dados();
    saida.textContent = C.brl(estado.conta);
    faixa.setAttribute('aria-valuetext', C.brl(estado.conta) + ' por mês');
    referencia.textContent = estado.uf
      ? 'Referência: insolação média de ' + estado.uf + ', usada no simulador'
      : 'Referência: média de 5 horas de sol por dia';
    atualizarIndicadores(d, animar && visivel);
    atualizarTabela(d);
    atualizarGraficos(d);
  }

  var pendente = false;
  faixa.addEventListener('input', function () {
    estado.conta = Number(faixa.value);
    if (!pendente) { pendente = true; requestAnimationFrame(function () { pendente = false; atualizar(true); }); }
  });

  // Quando a pessoa simula, a projeção passa a usar a conta e o estado informados.
  document.addEventListener('cinetica:simulacao', function (e) {
    var r = e.detail;
    var conta = Math.round(r.conta / 50) * 50;
    if (conta > Number(faixa.max)) faixa.max = String(Math.ceil(conta / 1000) * 1000);
    faixa.value = String(Math.max(Number(faixa.min), conta));
    estado.conta = r.conta;
    estado.uf = r.uf;
    atualizar(true);
  });

  atualizar(false);

  // Contagem e gráficos começam quando a seção aparece; o Chart.js é baixado um pouco antes.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entradas, obs) {
      if (!entradas[0].isIntersecting) return;
      obs.disconnect();
      carregarChart().then(function () { criarGraficos(dados()); }).catch(function () {
        secao.classList.add('projecao--sem-graficos'); // sem gráficos, indicadores e tabela continuam
      });
    }, { rootMargin: '600px 0px' }).observe(secao);

    new IntersectionObserver(function (entradas, obs) {
      if (!entradas[0].isIntersecting) return;
      obs.disconnect();
      visivel = true;
      anterior = {};
      atualizarIndicadores(dados(), true);
    }, { threshold: 0.25 }).observe(secao.querySelector('.indicadores'));
  } else {
    visivel = true;
    carregarChart().then(function () { criarGraficos(dados()); });
  }
})();
