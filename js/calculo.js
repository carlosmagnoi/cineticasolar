// Cinética Solar — cálculo único da simulação.
// Usado pelo simulador (js/site.js) e pela projeção de economia (js/projecao.js).
// Nenhum outro arquivo deve repetir estas fórmulas.
(function () {
  'use strict';

  // Premissas. As que vêm de regra pública estão indicadas; as demais são
  // referências do simulador e aparecem para o visitante na seção de projeção.
  var PREMISSAS = {
    tarifaReferencia: 0.95, // R$/kWh, usada só quando o consumo em kWh não é informado
    rendimento: 0.78,       // perdas do sistema (temperatura, cabos, inversor)
    placaKwp: 0.6,          // módulo de referência de 600 W
    hspPadrao: 5,           // horas de sol pleno quando o estado não é informado
    // Custo de disponibilidade (consumo mínimo faturado), REN ANEEL 1.000/2021, art. 291.
    disponibilidade: { mono: 30, bi: 50, tri: 100 },
    // Sem o tipo de ligação, usa o mínimo maior (trifásico): estimativa conservadora.
    ligacaoPadrao: 'tri',
    anos: 20,
    marcos: [5, 10, 15, 20]
  };

  // Média de horas de sol pleno por dia, por estado (referência do simulador).
  var HSP = { AC: 4.5, AL: 5.3, AP: 4.8, AM: 4.5, BA: 5.5, CE: 5.6, DF: 5.4, ES: 5.0, GO: 5.4, MA: 5.2, MT: 5.3, MS: 5.2, MG: 5.4,
    PA: 4.8, PB: 5.6, PR: 4.7, PE: 5.5, PI: 5.6, RJ: 5.0, RN: 5.7, RS: 4.6, RO: 4.7, RR: 4.9, SC: 4.5, SP: 4.9, SE: 5.3, TO: 5.4 };

  var NOMES_LIGACAO = { mono: 'Monofásica', bi: 'Bifásica', tri: 'Trifásica' };

  var positivo = function (v) { return typeof v === 'number' && isFinite(v) && v > 0; };

  /**
   * entrada: {
   *   conta (R$/mês, obrigatório), uf, cidade, ligacao ('mono'|'bi'|'tri'|''),
   *   consumo (kWh/mês, opcional), outras (R$/mês que continuam após a instalação, opcional),
   *   investimento (R$, opcional), reajuste (% ao ano, opcional), degradacao (% ao ano, opcional)
   * }
   * Retorna todos os números exibidos no simulador e na projeção, ou { erro }.
   */
  function calcular(entrada) {
    var e = entrada || {};
    var conta = Number(e.conta);
    if (!positivo(conta)) return { erro: 'conta' };

    var outras = positivo(e.outras) ? e.outras : 0;
    var energia = conta - outras; // parte da conta que depende do consumo
    if (!(energia > 0)) return { erro: 'outras' };

    // Tarifa: calculada pela própria conta quando o consumo é informado.
    var consumo, tarifa, tarifaDaConta = positivo(e.consumo);
    if (tarifaDaConta) { consumo = e.consumo; tarifa = energia / consumo; }
    else { tarifa = PREMISSAS.tarifaReferencia; consumo = energia / tarifa; }

    var ligacaoInformada = !!PREMISSAS.disponibilidade[e.ligacao];
    var ligacao = ligacaoInformada ? e.ligacao : PREMISSAS.ligacaoPadrao;
    var minimoKwh = PREMISSAS.disponibilidade[ligacao];

    var uf = HSP[e.uf] ? e.uf : '';
    var hsp = uf ? HSP[uf] : PREMISSAS.hspPadrao;

    // O sistema é dimensionado para gerar o consumo acima do mínimo faturado.
    var compensavel = Math.max(0, consumo - minimoKwh);
    var kwp = compensavel / (hsp * 30 * PREMISSAS.rendimento);
    var placas = kwp > 0 ? Math.max(1, Math.ceil(kwp / PREMISSAS.placaKwp)) : 0;

    var reajuste = positivo(e.reajuste) ? e.reajuste / 100 : 0;
    var degradacao = positivo(e.degradacao) ? e.degradacao / 100 : 0;

    // Ano a ano: tarifa reajustada, geração com degradação, consumo constante.
    var anos = [], acumulado = 0;
    for (var n = 1; n <= PREMISSAS.anos; n++) {
      var tarifaAno = tarifa * Math.pow(1 + reajuste, n - 1);
      var geracao = compensavel * Math.pow(1 - degradacao, n - 1);
      var contaSem = consumo * tarifaAno + outras;
      // A distribuidora sempre cobra o mínimo; a conta com energia solar nunca passa da conta atual.
      var contaCom = Math.min(contaSem, Math.max(consumo - geracao, minimoKwh) * tarifaAno + outras);
      var economiaMes = contaSem - contaCom;
      acumulado += economiaMes * 12;
      anos.push({ ano: n, contaSemAno: contaSem * 12, contaComAno: contaCom * 12, economiaAno: economiaMes * 12, acumulado: acumulado });
    }

    var marcos = {};
    PREMISSAS.marcos.forEach(function (m) { marcos[m] = anos[m - 1].acumulado; });

    // Retorno do investimento: só quando o visitante informa o valor (de um orçamento).
    var retorno = null;
    if (positivo(e.investimento)) {
      var inv = e.investimento, anoRetorno = null, antes = 0;
      for (var i = 0; i < anos.length; i++) {
        if (anos[i].acumulado >= inv) { anoRetorno = i + (inv - antes) / anos[i].economiaAno; break; }
        antes = anos[i].acumulado;
      }
      retorno = {
        investimento: inv,
        anos: anoRetorno, // null: não se paga dentro do horizonte
        saldo: [-inv].concat(anos.map(function (a) { return a.acumulado - inv; })),
        resultadoFinal: anos[anos.length - 1].acumulado - inv
      };
    }

    var primeiro = anos[0];
    return {
      entrada: { conta: conta, uf: uf, cidade: e.cidade || '', ligacao: ligacao, ligacaoInformada: ligacaoInformada },
      conta: conta,
      contaApos: primeiro.contaComAno / 12,
      economiaMes: primeiro.economiaAno / 12,
      economiaAno: primeiro.economiaAno,
      kwp: kwp,
      placas: placas,
      anos: anos,
      marcos: marcos,
      retorno: retorno,
      semEconomia: compensavel <= 0,
      premissas: {
        tarifa: tarifa, tarifaDaConta: tarifaDaConta, consumo: consumo,
        hsp: hsp, uf: uf, minimoKwh: minimoKwh, minimoReais: minimoKwh * tarifa,
        ligacao: NOMES_LIGACAO[ligacao], ligacaoInformada: ligacaoInformada,
        outras: outras, reajuste: reajuste, degradacao: degradacao,
        rendimento: PREMISSAS.rendimento, placaKwp: PREMISSAS.placaKwp
      }
    };
  }

  // Totais de um período (5, 10, 15 ou 20 anos) a partir do resultado de calcular().
  function resumoPeriodo(r, anos) {
    var n = Math.max(1, Math.min(PREMISSAS.anos, anos || PREMISSAS.anos)), sem = 0, com = 0;
    for (var i = 0; i < n; i++) { sem += r.anos[i].contaSemAno; com += r.anos[i].contaComAno; }
    return {
      anos: n, gastoSem: sem, gastoCom: com, economia: r.anos[n - 1].acumulado,
      saldo: r.retorno ? r.anos[n - 1].acumulado - r.retorno.investimento : null
    };
  }

  var brl = function (v) { return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }); };
  var numero = function (v, casas) { return v.toLocaleString('pt-BR', { maximumFractionDigits: casas == null ? 1 : casas }); };
  // "3 anos e 4 meses"
  var periodo = function (anosFrac) {
    var meses = Math.round(anosFrac * 12), a = Math.floor(meses / 12), m = meses % 12;
    var partes = [];
    if (a) partes.push(a + (a === 1 ? ' ano' : ' anos'));
    if (m) partes.push(m + (m === 1 ? ' mês' : ' meses'));
    return partes.join(' e ') || 'menos de 1 mês';
  };
  // Lê "1.234,56", "450" ou "R$ 450" como número.
  var lerNumero = function (t) {
    var s = String(t == null ? '' : t).replace(/[^\d,.]/g, '');
    if (s.indexOf(',') > -1) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return s ? Number(s) : NaN;
  };

  window.Cinetica = window.Cinetica || {};
  window.Cinetica.calcular = calcular;
  window.Cinetica.resumoPeriodo = resumoPeriodo;
  window.Cinetica.PREMISSAS = PREMISSAS;
  window.Cinetica.brl = brl;
  window.Cinetica.numero = numero;
  window.Cinetica.periodo = periodo;
  window.Cinetica.lerNumero = lerNumero;
})();
