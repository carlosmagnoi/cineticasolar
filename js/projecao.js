// Cinética Solar — projeção de economia.
// Não calcula nada por conta própria: exibe o resultado de window.Cinetica.calcular
// (js/calculo.js) com os dados que o visitante informa no simulador (js/site.js).
// O Chart.js (js/vendor) só é baixado quando a seção chega perto da tela.
(function () {
  'use strict';

  var secao = document.getElementById('projecao');
  var C = window.Cinetica;
  if (!secao || !C || !C.calcular) return;

  var EXEMPLO = { conta: 450 };
  var CHART_JS = 'js/vendor/chart.umd.min.js?v=4.6.3';
  var semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');
  var COR = {
    solar: '#B8F34A',                        // verde-lima: economia (destaque)
    solarArea: 'rgba(184, 243, 74, 0.12)',
    atual: 'rgba(255, 255, 255, 0.38)',      // contexto
    comSolar: 'rgba(255, 255, 255, 0.66)',
    negativo: 'rgba(255, 255, 255, 0.55)',
    negativoArea: 'rgba(255, 255, 255, 0.07)',
    superficie: '#0B3F2E',
    grade: 'rgba(255, 255, 255, 0.08)',
    zero: 'rgba(255, 255, 255, 0.32)',
    texto: 'rgba(255, 255, 255, 0.72)',
    textoForte: '#FFFFFF'
  };

  var $ = function (sel) { return secao.querySelector(sel); };
  var campos = {};
  secao.querySelectorAll('[data-indicador]').forEach(function (el) { campos[el.getAttribute('data-indicador')] = el; });
  var el = {
    selo: $('[data-projecao-selo]'), base: $('[data-projecao-base]'), baseTexto: $('[data-projecao-base-texto]'),
    editar: $('[data-projecao-editar]'), aviso: $('[data-projecao-aviso]'), tabela: $('[data-projecao-tabela]'),
    premissas: $('[data-premissas]'), whatsapp: $('.projecao__acao .btn'),
    retDados: $('[data-retorno-dados]'), retGrafico: $('[data-retorno-grafico]'), retVazio: $('[data-retorno-vazio]'),
    retInv: $('[data-retorno="investimento"]'), retAnos: $('[data-retorno="anos"]'), retFinal: $('[data-retorno="final"]')
  };

  var estado = { r: C.calcular(EXEMPLO), doVisitante: false, periodo: 20, link: null };
  var anterior = {}, animacoes = {};
  var graficos = null, chartPronto = null, visivel = false;

  var compacto = function (v) {
    return (v < 0 ? '−' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  };
  var kwpTexto = function (v) { return C.numero(v) + ' kWp'; };
  var pct = function (v) { return C.numero(v * 100) + '%'; };

  /* ---------- Contagem animada ---------- */
  function contar(chave, ate, formatar) {
    var alvo = campos[chave];
    var de = anterior[chave];
    anterior[chave] = ate;
    cancelAnimationFrame(animacoes[chave]);
    if (!visivel || semMovimento.matches || de == null || de === ate) { alvo.textContent = formatar(ate); return; }
    var inicio = null, dur = 650;
    function passo(t) {
      if (inicio === null) inicio = t;
      var p = Math.min(1, (t - inicio) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      alvo.textContent = formatar(de + (ate - de) * e);
      if (p < 1) animacoes[chave] = requestAnimationFrame(passo);
    }
    animacoes[chave] = requestAnimationFrame(passo);
  }

  function atualizarIndicadores() {
    var r = estado.r, p = estado.periodo;
    contar('acumulado', r.marcos[p], C.brl);
    campos['acumulado-texto'].textContent = 'em ' + p + ' anos' +
      (r.premissas.reajuste ? ', com reajuste de ' + pct(r.premissas.reajuste) + ' ao ano' : ', com a tarifa de hoje');
    contar('mes', r.economiaMes, C.brl);
    contar('ano', r.economiaAno, C.brl);
    contar('apos', r.contaApos, C.brl);
    campos['apos-texto'].textContent = 'hoje: ' + C.brl(r.conta) + ' por mês';
    contar('kwp', r.kwp, kwpTexto);
    campos.placas.textContent = r.placas ? 'cerca de ' + r.placas + (r.placas === 1 ? ' placa' : ' placas') : 'sem geração indicada';
  }

  /* ---------- Resumo dos dados usados ---------- */
  function atualizarBase() {
    var r = estado.r, e = r.entrada, pr = r.premissas;
    el.selo.textContent = estado.doVisitante ? 'Seus dados' : 'Exemplo';
    el.selo.classList.toggle('is-visitante', estado.doVisitante);
    el.base.textContent = 'Conta de ' + C.brl(r.conta) + ' por mês';
    var partes = [];
    if (e.cidade && e.uf) partes.push(e.cidade + '/' + e.uf); else if (e.uf) partes.push(e.uf);
    partes.push(pr.ligacaoInformada ? 'ligação ' + pr.ligacao.toLowerCase() : 'ligação não informada');
    if (pr.tarifaDaConta) partes.push('tarifa da sua conta');
    el.baseTexto.textContent = estado.doVisitante ? partes.join(' · ') : 'Preencha o simulador para ver a projeção com os seus dados.';
    el.editar.firstChild.nodeValue = estado.doVisitante ? 'Editar no simulador ' : 'Preencher o simulador ';

    if (r.semEconomia) {
      el.aviso.textContent = 'Com essa conta, o consumo fica perto do mínimo que a distribuidora sempre cobra (' + pr.minimoKwh +
        ' kWh na ligação ' + pr.ligacao.toLowerCase() + '). A economia com energia solar seria pequena.';
      el.aviso.hidden = false;
    } else el.aviso.hidden = true;

    if (el.whatsapp) el.whatsapp.href = estado.link || el.whatsapp.getAttribute('data-padrao') || el.whatsapp.href;
  }

  function atualizarPremissas() {
    var pr = estado.r.premissas;
    var itens = [
      pr.tarifaDaConta
        ? 'Tarifa de R$ ' + C.numero(pr.tarifa, 2) + '/kWh, calculada pela sua conta e pelo consumo informado'
        : 'Tarifa de referência de R$ ' + C.numero(pr.tarifa, 2) + '/kWh. Informe o consumo em kWh para usar a tarifa da sua conta',
      'Consumo de ' + C.numero(pr.consumo, 0) + ' kWh por mês, constante ao longo dos anos',
      (pr.uf ? 'Média de ' + C.numero(pr.hsp) + ' horas de sol pleno por dia em ' + pr.uf : 'Média de ' + C.numero(pr.hsp) + ' horas de sol pleno por dia (estado não informado)') +
        ' e rendimento do sistema de ' + pct(pr.rendimento),
      'Custo mínimo da distribuidora de ' + pr.minimoKwh + ' kWh (' + C.brl(pr.minimoReais) + ' por mês), ligação ' + pr.ligacao.toLowerCase() +
        (pr.ligacaoInformada ? '' : ', usada quando o tipo não é informado'),
      pr.outras ? 'Iluminação pública e outras taxas de ' + C.brl(pr.outras) + ' por mês, que continuam após a instalação' : 'Sem iluminação pública ou outras taxas informadas',
      pr.reajuste ? 'Reajuste da tarifa de ' + pct(pr.reajuste) + ' ao ano' : 'Tarifa constante, sem reajuste',
      pr.degradacao ? 'Perda de geração das placas de ' + pct(pr.degradacao) + ' ao ano' : 'Sem perda de geração das placas ao longo dos anos',
      'Placas de referência de ' + C.numero(pr.placaKwp * 1000, 0) + ' W'
    ];
    el.premissas.innerHTML = itens.map(function (t) { return '<li>' + t + '</li>'; }).join('');
  }

  /* ---------- Retorno do investimento ---------- */
  function atualizarRetorno() {
    var ret = estado.r.retorno;
    el.retDados.hidden = !ret; el.retGrafico.hidden = !ret; el.retVazio.hidden = !!ret;
    if (!ret) return;
    el.retInv.textContent = C.brl(ret.investimento);
    el.retAnos.textContent = ret.anos != null ? C.periodo(ret.anos) : 'acima de 20 anos';
    el.retFinal.textContent = C.brl(ret.resultadoFinal);
  }

  /* ---------- Tabela (mesmos números dos gráficos) ---------- */
  function atualizarTabela() {
    var r = estado.r, ret = r.retorno;
    var linhas = r.anos.map(function (a, i) {
      var marco = r.marcos[a.ano] != null ? ' class="is-marco"' : '';
      return '<tr' + marco + '><th scope="row">' + a.ano + 'º</th><td>' + C.brl(a.contaSemAno) + '</td><td>' + C.brl(a.contaComAno) +
        '</td><td>' + C.brl(a.economiaAno) + '</td><td>' + C.brl(a.acumulado) + '</td>' +
        (ret ? '<td>' + C.brl(ret.saldo[i + 1]) + '</td>' : '') + '</tr>';
    }).join('');
    el.tabela.innerHTML =
      '<table><caption>Comparativo mensal</caption><tbody>' +
      '<tr><th scope="row">Conta atual</th><td>' + C.brl(r.conta) + '</td></tr>' +
      '<tr><th scope="row">Conta estimada com energia solar</th><td>' + C.brl(r.contaApos) + '</td></tr>' +
      '<tr><th scope="row">Economia mensal estimada</th><td>' + C.brl(r.economiaMes) + '</td></tr></tbody></table>' +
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
      s.src = CHART_JS; s.async = true; s.onload = ok; s.onerror = falha;
      document.head.appendChild(s);
    });
    return chartPronto;
  }

  function texto(ctx, t, x, y, alinhar, cor, peso) {
    ctx.font = (peso || 700) + ' 13px Manrope, Inter, sans-serif';
    ctx.fillStyle = cor || COR.textoForte;
    ctx.textAlign = alinhar; ctx.textBaseline = 'middle';
    ctx.fillText(t, x, y);
  }

  // Valor no fim de cada barra.
  var rotulosBarras = {
    id: 'rotulosBarras',
    afterDatasetsDraw: function (chart) {
      var ctx = chart.ctx; ctx.save();
      chart.getDatasetMeta(0).data.forEach(function (barra, i) {
        texto(ctx, C.brl(chart.data.datasets[0].data[i]), barra.x + 8, barra.y, 'left');
      });
      ctx.restore();
    }
  };

  // Valores nos marcos de 5, 10, 15 e 20 anos; o período escolhido fica em destaque.
  var rotulosMarcos = {
    id: 'rotulosMarcos',
    afterDatasetsDraw: function (chart) {
      var ctx = chart.ctx, meta = chart.getDatasetMeta(0), estreito = chart.width < 420;
      ctx.save();
      C.PREMISSAS.marcos.forEach(function (m) {
        var p = meta.data[m - 1]; if (!p) return;
        var v = chart.data.datasets[0].data[m - 1], ativo = m === estado.periodo;
        if (estreito) { // tela estreita: só o período escolhido, à esquerda do ponto
          if (ativo) texto(ctx, compacto(v), p.x - 12, p.y, 'right', COR.textoForte, 800);
          return;
        }
        texto(ctx, ativo ? C.brl(v) : compacto(v), m === 20 ? p.x + 4 : p.x, p.y - 18, m === 20 ? 'right' : 'center', ativo ? COR.textoForte : COR.texto, ativo ? 800 : 600);
      });
      ctx.restore();
    }
  };

  // Linha vertical que acompanha o cursor.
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

  // Marca o ponto de retorno no gráfico de saldo.
  var pontoRetorno = {
    id: 'pontoRetorno',
    afterDatasetsDraw: function (chart) {
      var ret = estado.r.retorno;
      if (!ret || ret.anos == null) return;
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
      var cx = Math.min(Math.max(x, a.left + meia), chart.width - meia - 2); // mantém o texto dentro do gráfico
      texto(ctx, t, cx, a.top - 8, 'center');
      ctx.restore();
    }
  };

  function opcoesBase(tituloDica) {
    return {
      responsive: true, maintainAspectRatio: false,
      animation: semMovimento.matches ? false : { duration: 450, easing: 'easeOutCubic' },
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

  // Em telas estreitas, "anos" aparece só no último rótulo do eixo.
  function rotuloAnos(chart, n) { return chart.width < 420 && n !== 20 ? String(n) : n + ' anos'; }

  function dadosBarras(r) { return [r.conta, r.contaApos, r.economiaMes]; }
  function acumulados(r) { return r.anos.map(function (a) { return a.acumulado; }); }
  function pontosSaldo() {
    var ret = estado.r.retorno;
    return ret ? ret.saldo.map(function (v, i) { return { x: i, y: v }; }) : [];
  }
  function raioMarcos(c) {
    var ano = c.dataIndex + 1;
    return ano === estado.periodo ? 6 : estado.r.marcos[ano] != null ? 4 : 0;
  }

  function criarGraficos() {
    var Chart = window.Chart, r = estado.r;
    Chart.defaults.font.family = 'Inter, ui-sans-serif, system-ui, sans-serif';
    Chart.defaults.color = COR.texto;
    var fonteRotulo = function (c) { return { family: 'Manrope', weight: '700', size: c.chart.width < 360 ? 12 : 13, lineHeight: 1.25 }; };

    var barras = opcoesBase(function (i) { return [].concat(i[0].label).join(' '); });
    barras.indexAxis = 'y';
    barras.layout = { padding: { right: 78 } };
    barras.scales = {
      x: { display: false, beginAtZero: true, max: r.conta },
      y: { grid: { display: false }, border: { color: COR.grade }, ticks: { color: COR.textoForte, font: fonteRotulo } }
    };

    var linha = opcoesBase(function (i) { return (i[0].dataIndex + 1) + 'º ano'; });
    linha.interaction = { mode: 'index', intersect: false };
    linha.layout = { padding: { top: 30, right: 8 } };
    linha.scales = {
      x: { grid: { display: false }, border: { color: COR.grade },
        ticks: { autoSkip: false, maxRotation: 0, callback: function (v, i) { return (i + 1) % 5 === 0 ? rotuloAnos(this.chart, i + 1) : ''; } } },
      y: { beginAtZero: true, grid: { color: COR.grade }, border: { display: false }, ticks: { maxTicksLimit: 5, callback: compacto } }
    };

    var saldo = opcoesBase(function (i) { return i[0].parsed.x ? i[0].parsed.x + 'º ano' : 'Na instalação'; });
    saldo.interaction = { mode: 'index', intersect: false };
    saldo.layout = { padding: { top: 30, right: 8 } };
    saldo.scales = {
      x: { type: 'linear', min: 0, max: 20, grid: { display: false }, border: { color: COR.grade },
        ticks: { stepSize: 5, maxRotation: 0, callback: function (v) { return v ? rotuloAnos(this.chart, v) : 'Hoje'; } } },
      y: { grid: { color: function (c) { return c.tick.value === 0 ? COR.zero : COR.grade; } }, border: { display: false },
        ticks: { maxTicksLimit: 6, callback: compacto } }
    };

    graficos = {
      barras: new Chart(document.getElementById('grafico-comparacao'), {
        type: 'bar',
        data: {
          labels: ['Conta atual', ['Conta com', 'energia solar'], ['Economia', 'por mês']],
          datasets: [{
            label: 'Valor por mês', data: dadosBarras(r),
            backgroundColor: [COR.atual, COR.comSolar, COR.solar],
            borderRadius: { topRight: 4, bottomRight: 4 }, borderSkipped: 'start', barThickness: 24
          }]
        },
        options: barras, plugins: [rotulosBarras]
      }),
      linha: new Chart(document.getElementById('grafico-acumulado'), {
        type: 'line',
        data: {
          labels: r.anos.map(function (a) { return String(a.ano); }),
          datasets: [{
            label: 'Economia acumulada', data: acumulados(r),
            borderColor: COR.solar, backgroundColor: COR.solarArea, fill: 'origin',
            borderWidth: 2, tension: 0, borderJoinStyle: 'round',
            pointRadius: raioMarcos, pointHoverRadius: 6, pointHitRadius: 14,
            pointBackgroundColor: COR.solar, pointBorderColor: COR.superficie, pointBorderWidth: 2
          }]
        },
        options: linha, plugins: [rotulosMarcos, mira]
      }),
      saldo: null
    };
    graficos.criarSaldo = function () {
      graficos.saldo = new Chart(document.getElementById('grafico-retorno'), {
        type: 'line',
        data: { datasets: [{
          label: 'Saldo estimado', data: pontosSaldo(),
          borderWidth: 2, tension: 0, pointRadius: 0, pointHoverRadius: 5, pointHitRadius: 12,
          pointBackgroundColor: COR.solar, pointBorderColor: COR.superficie, pointBorderWidth: 2,
          borderColor: COR.solar,
          segment: { borderColor: function (c) { return c.p1.parsed.y <= 0 ? COR.negativo : COR.solar; } },
          fill: { target: { value: 0 }, above: COR.solarArea, below: COR.negativoArea }
        }] },
        options: saldo, plugins: [pontoRetorno, mira]
      });
    };
    if (r.retorno) graficos.criarSaldo();
  }

  function atualizarGraficos() {
    if (!graficos) return;
    var r = estado.r;
    graficos.barras.data.datasets[0].data = dadosBarras(r);
    graficos.barras.options.scales.x.max = r.conta;
    graficos.barras.update();
    graficos.linha.data.datasets[0].data = acumulados(r);
    graficos.linha.update();
    if (r.retorno) {
      if (!graficos.saldo) graficos.criarSaldo();
      else { graficos.saldo.data.datasets[0].data = pontosSaldo(); graficos.saldo.update(); }
    }
  }

  /* ---------- Atualização geral ---------- */
  function atualizar() {
    atualizarBase();
    atualizarIndicadores();
    atualizarRetorno();
    atualizarPremissas();
    atualizarTabela();
    atualizarGraficos();
  }

  // Cada alteração no simulador chega aqui já calculada (evento disparado por js/site.js).
  document.addEventListener('cinetica:simulacao', function (e) {
    var d = e.detail;
    if (d.resultado.erro === 'conta') { // conta apagada: volta ao exemplo
      estado.r = C.calcular(EXEMPLO); estado.doVisitante = false; estado.link = null;
    } else if (d.resultado.erro) {
      return; // dado inconsistente: mantém a última projeção válida (o simulador mostra o erro)
    } else {
      estado.r = d.resultado; estado.doVisitante = true; estado.link = d.link;
    }
    atualizar();
  });

  // Período da economia acumulada (5, 10, 15 ou 20 anos).
  secao.querySelectorAll('input[name="periodo"]').forEach(function (radio) {
    radio.addEventListener('change', function () {
      estado.periodo = Number(radio.value);
      atualizarIndicadores();
      if (graficos) graficos.linha.update();
    });
  });

  // "Informar valor do sistema": abre os campos opcionais do simulador e foca o campo.
  var informar = $('[data-retorno-informar]');
  if (informar) informar.addEventListener('click', function (ev) {
    var campo = document.querySelector('#simulador input[name="investimento"]');
    if (!campo) return;
    ev.preventDefault();
    var detalhes = campo.closest('details');
    if (detalhes) detalhes.open = true;
    campo.scrollIntoView({ behavior: semMovimento.matches ? 'auto' : 'smooth', block: 'center' });
    setTimeout(function () { campo.focus({ preventScroll: true }); }, semMovimento.matches ? 0 : 450);
  });

  if (el.whatsapp) el.whatsapp.setAttribute('data-padrao', el.whatsapp.href);
  atualizar();

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entradas, obs) {
      if (!entradas[0].isIntersecting) return;
      obs.disconnect();
      carregarChart().then(criarGraficos).catch(function () {
        secao.classList.add('projecao--sem-graficos'); // sem gráficos, indicadores e tabela continuam
      });
    }, { rootMargin: '600px 0px' }).observe(secao);

    // A contagem começa do zero quando os indicadores aparecem.
    new IntersectionObserver(function (entradas, obs) {
      if (!entradas[0].isIntersecting) return;
      obs.disconnect();
      visivel = true;
      ['acumulado', 'mes', 'ano', 'apos', 'kwp'].forEach(function (k) { anterior[k] = 0; });
      atualizarIndicadores();
    }, { threshold: 0.25 }).observe(secao.querySelector('.indicadores'));
  } else {
    visivel = true;
    carregarChart().then(criarGraficos);
  }
})();
