// Cinética Solar — comportamento do site (sem dependências).
// Menu do celular, cabeçalho, revelação ao rolar, parallax discreto,
// link ativo do menu, botão flutuante do WhatsApp e simulador.
(function () {
  'use strict';

  var WHATSAPP = '5562994940108';
  var semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');
  var telaGrande = window.matchMedia('(min-width: 1024px)');

  /* ---------- Menu do celular ---------- */
  var botao = document.querySelector('.topo__menu');
  var menu = document.getElementById('menu-celular');
  function fecharMenu() {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    botao.setAttribute('aria-expanded', 'false');
    botao.setAttribute('aria-label', 'Abrir menu');
    document.body.classList.remove('menu-aberto');
  }
  if (botao && menu) {
    botao.addEventListener('click', function () {
      var abrir = menu.hidden;
      menu.hidden = !abrir;
      botao.setAttribute('aria-expanded', String(abrir));
      botao.setAttribute('aria-label', abrir ? 'Fechar menu' : 'Abrir menu');
      document.body.classList.toggle('menu-aberto', abrir);
    });
    menu.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', fecharMenu); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !menu.hidden) { fecharMenu(); botao.focus(); }
    });
    window.matchMedia('(min-width: 960px)').addEventListener('change', function (m) { if (m.matches) fecharMenu(); });
  }

  /* ---------- Cabeçalho, parallax e WhatsApp flutuante (um único laço de rolagem) ---------- */
  var topo = document.querySelector('[data-topo]');
  var wpp = document.querySelector('[data-wpp]');
  var hero = document.getElementById('inicio');
  var contato = document.getElementById('contato');
  var simulador = document.querySelector('.simulador__caixa');
  function naTela(el) { if (!el) return false; var r = el.getBoundingClientRect(); return r.top < window.innerHeight * .85 && r.bottom > 0; }
  var camadas = Array.prototype.slice.call(document.querySelectorAll('[data-parallax]'));
  var pendente = false;

  function aoRolar() {
    pendente = false;
    var y = window.scrollY;
    if (topo) topo.classList.toggle('is-rolado', y > 8);

    if (wpp && hero) {
      var passouHero = hero.getBoundingClientRect().bottom < 80;
      // Some quando o contato ou o simulador estão na tela, para não cobrir botões e resultados.
      wpp.classList.toggle('is-visivel', passouHero && !naTela(contato) && !naTela(simulador));
    }

    if (camadas.length && hero) {
      var ativo = telaGrande.matches && !semMovimento.matches && y < hero.offsetHeight + 200;
      camadas.forEach(function (c) {
        c.style.transform = ativo ? 'translate3d(0,' + (y * Number(c.dataset.parallax)).toFixed(1) + 'px,0)' : '';
      });
    }
  }
  window.addEventListener('scroll', function () {
    if (!pendente) { pendente = true; requestAnimationFrame(aoRolar); }
  }, { passive: true });
  window.addEventListener('resize', aoRolar);
  aoRolar();

  /* ---------- Revelação ao rolar ---------- */
  var revelar = document.querySelectorAll('[data-reveal]');
  if (!('IntersectionObserver' in window) || semMovimento.matches) {
    revelar.forEach(function (el) { el.classList.add('is-visivel'); });
  } else {
    var obs = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-visivel'); obs.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    revelar.forEach(function (el) { obs.observe(el); });
  }

  /* ---------- Link ativo no menu ---------- */
  var links = document.querySelectorAll('.topo__nav a[href^="#"]');
  if (links.length && 'IntersectionObserver' in window) {
    var porId = {};
    links.forEach(function (a) { porId[a.getAttribute('href').slice(1)] = a; });
    var obsSecao = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove('is-ativo'); a.removeAttribute('aria-current'); });
        var a = porId[e.target.id];
        if (a) { a.classList.add('is-ativo'); a.setAttribute('aria-current', 'true'); }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main section[id]').forEach(function (s) { obsSecao.observe(s); });
  }

  /* ---------- Simulador (mesma fórmula da versão anterior) ---------- */
  var TARIFA = 0.95, PERDAS = 0.78, PLACA_KWP = 0.6, PARCELA = 0.85;
  var HSP = { AC: 4.5, AL: 5.3, AP: 4.8, AM: 4.5, BA: 5.5, CE: 5.6, DF: 5.4, ES: 5.0, GO: 5.4, MA: 5.2, MT: 5.3, MS: 5.2, MG: 5.4,
    PA: 4.8, PB: 5.6, PR: 4.7, PE: 5.5, PI: 5.6, RJ: 5.0, RN: 5.7, RS: 4.6, RO: 4.7, RR: 4.9, SC: 4.5, SP: 4.9, SE: 5.3, TO: 5.4 };
  var brl = function (v) { return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }); };
  var form = document.querySelector('#simulador form');
  if (!form) return;
  var erro = form.querySelector('.formulario__erro');

  function marcar(campo, invalido) {
    if (invalido) campo.setAttribute('aria-invalid', 'true'); else campo.removeAttribute('aria-invalid');
  }
  form.addEventListener('input', function (e) { marcar(e.target, false); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = new FormData(form);
    var conta = Number(String(f.get('conta') || '').replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.'));
    var uf = String(f.get('uf') || ''), cidade = String(f.get('cidade') || '').trim();

    var problemas = [];
    marcar(form.conta, !(conta > 0)); if (!(conta > 0)) problemas.push('o valor da conta');
    marcar(form.cidade, !cidade); if (!cidade) problemas.push('a cidade');
    marcar(form.uf, !uf); if (!uf) problemas.push('o estado');
    if (problemas.length) {
      erro.textContent = 'Informe ' + problemas.join(', ').replace(/, ([^,]*)$/, ' e $1') + '.';
      erro.hidden = false;
      form.querySelector('[aria-invalid="true"]').focus();
      return;
    }
    erro.hidden = true;

    var kwp = (conta / TARIFA) / ((HSP[uf] || 5) * 30 * PERDAS);
    var placas = Math.max(1, Math.ceil(kwp / PLACA_KWP)), eco = conta * PARCELA;
    var msg = 'Olá! Fiz a simulação no site: conta média de ' + brl(conta) + ', em ' + cidade + '/' + uf + '. Gostaria de um orçamento.';
    var link = WHATSAPP ? 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(msg) : '#contato';

    var div = document.getElementById('resultado') || document.createElement('div');
    div.id = 'resultado';
    div.className = 'resultado';
    div.setAttribute('aria-live', 'polite');
    div.innerHTML =
      '<dl class="resultado__grade">' +
      '<div class="resultado__item resultado__item--destaque"><dt>Economia estimada por mês</dt><dd>até ' + brl(eco) + '</dd></div>' +
      '<div class="resultado__item resultado__item--destaque"><dt>Por ano</dt><dd>até ' + brl(eco * 12) + '</dd></div>' +
      '<div class="resultado__item"><dt>Potência do sistema</dt><dd>' + kwp.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' kWp</dd></div>' +
      '<div class="resultado__item"><dt>Placas solares</dt><dd>cerca de ' + placas + '</dd></div></dl>' +
      '<p class="resultado__nota">Estimativa aproximada. O valor real depende de análise técnica do imóvel, da tarifa e das regras da distribuidora.</p>' +
      '<a href="' + link + '" target="_blank" rel="noopener noreferrer" class="btn btn--primario btn--largo">Solicitar orçamento</a>';
    form.parentNode.appendChild(div);
    div.classList.remove('is-novo'); void div.offsetWidth; div.classList.add('is-novo');
  });
})();
