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
  // Fundos com foto (seção Soluções e tela de resultados): a foto se move mais devagar que o conteúdo (só em telas grandes).
  var fundos = Array.prototype.slice.call(document.querySelectorAll('[data-parallax-fundo]'));
  var VELOCIDADE_FUNDO = 0.12, FOLGA_FUNDO = 0.14; // folga = parte da imagem que sobra acima e abaixo (CSS: top -14%)
  var pendente = false;

  function aoRolar() {
    pendente = false;
    var y = window.scrollY;
    if (topo) topo.classList.toggle('is-rolado', y > 8);

    if (wpp && hero) {
      // Some quando o contato ou o simulador estão na tela, para não cobrir botões e resultados.
      wpp.classList.toggle('is-visivel', !naTela(contato) && !naTela(simulador));
    }

    if (camadas.length && hero) {
      var ativo = telaGrande.matches && !semMovimento.matches && y < hero.offsetHeight + 200;
      camadas.forEach(function (c) {
        c.style.transform = ativo ? 'translate3d(0,' + (y * Number(c.dataset.parallax)).toFixed(1) + 'px,0)' : '';
      });
    }

    if (fundos.length) {
      var mover = telaGrande.matches && !semMovimento.matches, vh = window.innerHeight;
      fundos.forEach(function (img) {
        if (!mover) { img.style.transform = ''; return; }
        var r = img.parentNode.parentNode.getBoundingClientRect();
        if (!r.height || r.bottom < -100 || r.top > vh + 100) return; // oculto ou fora da tela: não recalcula
        var limite = r.height * FOLGA_FUNDO;
        var desloc = (vh / 2 - (r.top + r.height / 2)) * VELOCIDADE_FUNDO;
        desloc = Math.max(-limite, Math.min(limite, desloc));
        img.style.transform = 'translate3d(0,' + desloc.toFixed(1) + 'px,0)';
      });
    }
  }
  // Captura a rolagem da página e também a de áreas com rolagem própria,
  // como a tela de resultados do simulador (que usa o mesmo fundo com parallax).
  document.addEventListener('scroll', function () {
    if (!pendente) { pendente = true; requestAnimationFrame(aoRolar); }
  }, { passive: true, capture: true });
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

  /* ---------- Sugestões de cidade enquanto digita ---------- */
  // Base: municípios do IBGE (dados/municipios.json), baixada só quando o campo recebe foco.
  (function () {
    var caixa = document.querySelector('[data-cidades]');
    if (!caixa) return;
    var campo = caixa.querySelector('input');
    var lista = caixa.querySelector('[role="listbox"]');
    var status = caixa.querySelector('[data-cidades-status]');
    var selectUf = campo.form && campo.form.querySelector('select[name="uf"]');
    var MAX = 8;
    var cidades = null, carregando = null, itens = [], ativo = -1;

    var semAcento = function (t) { return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); };

    function carregar() {
      if (cidades || carregando) return carregando;
      carregando = fetch(caixa.getAttribute('data-cidades'))
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (dados) {
          cidades = dados.map(function (c) { return { nome: c[0], uf: c[1], capital: c[2] === 1, chave: semAcento(c[0]) }; });
          if (document.activeElement === campo) atualizar();
        })
        .catch(function () { carregando = null; }); // sem a base, o campo continua funcionando como texto livre
      return carregando;
    }

    function buscar(termo) {
      var t = semAcento(termo);
      if (t.length < 2 || !cidades) return [];
      var uf = selectUf && selectUf.value;
      var achados = [];
      for (var i = 0; i < cidades.length; i++) {
        var c = cidades[i];
        if (uf && c.uf !== uf) continue;
        var pos = c.chave.indexOf(t);
        if (pos === -1) continue;
        // Ordem: nome exato, começa com o termo, palavra que começa com o termo, contém o termo.
        var nivel = c.chave === t ? 0 : pos === 0 ? 1 : c.chave.charAt(pos - 1) === ' ' ? 2 : 3;
        achados.push({ c: c, nivel: nivel, pos: pos });
      }
      achados.sort(function (a, b) {
        return a.nivel - b.nivel || (b.c.capital - a.c.capital) || a.c.nome.localeCompare(b.c.nome, 'pt-BR') || a.c.uf.localeCompare(b.c.uf);
      });
      return achados.slice(0, MAX);
    }

    function abrir(aberto) {
      lista.hidden = !aberto;
      campo.setAttribute('aria-expanded', String(aberto));
      if (!aberto) { ativo = -1; campo.removeAttribute('aria-activedescendant'); }
    }

    function marcarAtivo(i) {
      var opcoes = lista.querySelectorAll('[role="option"]');
      if (!opcoes.length) return;
      ativo = (i + opcoes.length) % opcoes.length;
      opcoes.forEach(function (o, j) { o.setAttribute('aria-selected', String(j === ativo)); });
      campo.setAttribute('aria-activedescendant', opcoes[ativo].id);
      opcoes[ativo].scrollIntoView({ block: 'nearest' });
    }

    function atualizar() {
      var termo = campo.value;
      if (semAcento(termo).length < 2) { abrir(false); status.textContent = ''; return; }
      if (!cidades) { carregar(); return; }
      itens = buscar(termo);
      lista.textContent = '';
      ativo = -1;
      if (!itens.length) {
        var vazio = document.createElement('li');
        vazio.className = 'sugestoes__vazio';
        vazio.setAttribute('role', 'presentation');
        vazio.textContent = 'Nenhuma cidade encontrada' + (selectUf && selectUf.value ? ' em ' + selectUf.value : '') + '.';
        lista.appendChild(vazio);
        status.textContent = 'Nenhuma cidade encontrada.';
        abrir(true);
        return;
      }
      var tam = semAcento(termo).length;
      itens.forEach(function (it, i) {
        var li = document.createElement('li');
        li.id = 'cidade-opcao-' + i;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        var nome = document.createElement('span');
        // destaca o trecho digitado (a posição vale também no nome com acento)
        nome.appendChild(document.createTextNode(it.c.nome.slice(0, it.pos)));
        var m = document.createElement('mark');
        m.textContent = it.c.nome.slice(it.pos, it.pos + tam);
        nome.appendChild(m);
        nome.appendChild(document.createTextNode(it.c.nome.slice(it.pos + tam)));
        var uf = document.createElement('small');
        uf.textContent = it.c.uf;
        li.appendChild(nome);
        li.appendChild(uf);
        li.addEventListener('mousedown', function (e) { e.preventDefault(); escolher(i); });
        lista.appendChild(li);
      });
      status.textContent = itens.length + (itens.length === 1 ? ' cidade sugerida.' : ' cidades sugeridas.') + ' Use as setas para escolher.';
      abrir(true);
    }

    function escolher(i) {
      var c = itens[i] && itens[i].c;
      if (!c) return;
      campo.value = c.nome;
      if (selectUf) { selectUf.value = c.uf; selectUf.removeAttribute('aria-invalid'); }
      campo.removeAttribute('aria-invalid');
      status.textContent = c.nome + ', ' + c.uf + ' selecionada.';
      abrir(false);
      campo.dispatchEvent(new Event('change', { bubbles: true })); // atualiza a projeção com o novo estado
    }

    campo.addEventListener('focus', carregar);
    campo.addEventListener('input', atualizar);
    if (selectUf) selectUf.addEventListener('change', function () { if (document.activeElement === campo) atualizar(); });
    campo.addEventListener('keydown', function (e) {
      var aberto = !lista.hidden && itens.length;
      if (e.key === 'ArrowDown') { e.preventDefault(); if (!aberto) atualizar(); else marcarAtivo(ativo + 1); }
      else if (e.key === 'ArrowUp' && aberto) { e.preventDefault(); marcarAtivo(ativo - 1); }
      else if (e.key === 'Enter' && aberto && ativo > -1) { e.preventDefault(); escolher(ativo); }
      else if (e.key === 'Escape' && !lista.hidden) { e.preventDefault(); abrir(false); }
      else if (e.key === 'Tab') { abrir(false); }
    });
    campo.addEventListener('blur', function () { abrir(false); });
  })();

  /* ---------- Simulador ---------- */
  // Fluxo: preencher -> "Simular minha economia" -> validar -> calcular -> abrir a tela de resultados
  // (js/projecao.js). Os cálculos ficam só em js/calculo.js (window.Cinetica.calcular).
  var C = window.Cinetica || {};
  C.semMovimento = semMovimento;
  var form = document.querySelector('#simulador form');
  if (!form || !C.calcular) return;
  var erro = form.querySelector('.formulario__erro');
  var CHAVE = 'cinetica:simulador';
  var CAMPOS = ['conta', 'cidade', 'uf', 'ligacao', 'periodo', 'consumo', 'outras', 'investimento', 'reajuste', 'degradacao'];

  function marcar(campo, invalido) {
    if (invalido) campo.setAttribute('aria-invalid', 'true'); else campo.removeAttribute('aria-invalid');
  }
  function mostrarErro(texto) { erro.textContent = texto; erro.hidden = !texto; }

  // Os campos do formulário são a única fonte dos dados da simulação.
  function lerEntrada() {
    var f = new FormData(form);
    var n = function (nome) { return C.lerNumero(f.get(nome)); };
    return {
      conta: n('conta'), uf: String(f.get('uf') || ''), cidade: String(f.get('cidade') || '').trim(),
      ligacao: String(f.get('ligacao') || ''), periodo: Number(f.get('periodo')) || 20,
      consumo: n('consumo'), outras: n('outras'), investimento: n('investimento'),
      reajuste: n('reajuste'), degradacao: n('degradacao')
    };
  }

  function linkWhatsApp(entrada, r) {
    var msg = 'Olá! Fiz a simulação no site: conta média de ' + C.brl(entrada.conta) +
      (entrada.cidade && entrada.uf ? ', em ' + entrada.cidade + '/' + entrada.uf : '') +
      ', economia estimada de ' + C.brl(r.economiaMes) + ' por mês. Gostaria de um orçamento.';
    return 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(msg);
  }

  // Guarda o que foi digitado só nesta aba, para manter os dados ao voltar ou recarregar.
  function salvar() {
    var dados = {};
    CAMPOS.forEach(function (nome) { if (form.elements[nome]) dados[nome] = form.elements[nome].value; });
    try { sessionStorage.setItem(CHAVE, JSON.stringify(dados)); } catch (e) { /* navegação privada: segue sem salvar */ }
  }
  function restaurar() {
    var dados;
    try { dados = JSON.parse(sessionStorage.getItem(CHAVE) || 'null'); } catch (e) { dados = null; }
    if (!dados) return false;
    CAMPOS.forEach(function (nome) { if (form.elements[nome] && dados[nome] != null) form.elements[nome].value = dados[nome]; });
    var opcionais = ['consumo', 'outras', 'investimento', 'reajuste', 'degradacao'].some(function (n) { return dados[n]; });
    if (opcionais) form.querySelector('.refinar').open = true;
    return true;
  }

  function validar(entrada) {
    var problemas = [];
    marcar(form.conta, !(entrada.conta > 0)); if (!(entrada.conta > 0)) problemas.push('o valor da conta');
    marcar(form.cidade, !entrada.cidade); if (!entrada.cidade) problemas.push('a cidade');
    marcar(form.uf, !entrada.uf); if (!entrada.uf) problemas.push('o estado');
    if (problemas.length) return 'Informe ' + problemas.join(', ').replace(/, ([^,]*)$/, ' e $1') + '.';
    return '';
  }

  // Valida, calcula e entrega o resultado para a tela de projeção. Retorna true se abriu.
  function simular(opcoes) {
    var entrada = lerEntrada();
    var problema = validar(entrada);
    if (problema) { mostrarErro(problema); return false; }
    var r = C.calcular(entrada);
    if (r.erro === 'outras') {
      marcar(form.outras, true);
      form.querySelector('.refinar').open = true;
      mostrarErro('A iluminação pública e as taxas não podem ser maiores que a conta.');
      return false;
    }
    mostrarErro('');
    salvar();
    document.dispatchEvent(new CustomEvent('cinetica:resultado', {
      detail: { entrada: entrada, resultado: r, link: linkWhatsApp(entrada, r), restaurado: !!(opcoes && opcoes.restaurado) }
    }));
    return true;
  }

  form.addEventListener('input', function (e) {
    marcar(e.target, false);
    if (!erro.hidden && !validar(lerEntrada())) mostrarErro('');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!simular()) { var invalido = form.querySelector('[aria-invalid="true"]'); if (invalido) invalido.focus(); }
  });

  // A tela de resultados pede para voltar ao formulário ("Refazer simulação"): os dados continuam preenchidos.
  document.addEventListener('cinetica:editar', function (e) {
    var alvo = (e.detail && e.detail.campo && form.elements[e.detail.campo]) || form.conta;
    var detalhes = alvo.closest('details');
    if (detalhes) detalhes.open = true;
    alvo.scrollIntoView({ behavior: 'auto', block: 'center' });
    alvo.focus({ preventScroll: true });
  });

  // Ao recarregar a página na tela de resultados, refaz a simulação com os dados salvos.
  // (espera o DOMContentLoaded para que js/projecao.js já esteja ouvindo)
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; // a volta ao formulário é feita acima
  var veioDoResultado = location.hash === '#resultado';
  var temDados = restaurar();
  if (veioDoResultado) {
    document.addEventListener('DOMContentLoaded', function () {
      if (!(temDados && simular({ restaurado: true }))) history.replaceState(null, '', location.pathname + location.search);
    });
  }
})();
