/**
 * gesto.js — reconhecimento de deslize horizontal (swipe) e carrossel fluido
 * sem fim para trocar de semana na tela inicial e de mês no calendário.
 *
 * Em repouso o carrossel mantém apenas um painel no DOM (sem duplicar botões
 * nem quebrar acessibilidade). Ao arrastar horizontalmente, os painéis
 * vizinhos entram sob demanda acompanhando o dedo 1:1, reciclam sem fim se o
 * arraste passar de uma largura, e animam suavemente ao soltar.
 */

const DISTANCIA_MINIMA = 48;
const DISTANCIA_RAPIDA = 32;
const TEMPO_RAPIDO = 250;
const RAZAO_HORIZONTAL = 1.35;
const LIMIAR_MOVIMENTO = 10;
const LIMIAR_SUPRESSAO = 16;
const JANELA_TOUCH_APOS_POINTER = 500;
const DURACAO_TRANSICAO_MS = 240;
const FALLBACK_TRANSICAO_MS = 320;

/**
 * Decide se um deslocamento (dx, dy) no tempo dt (ms) configura deslize
 * horizontal. Devolve `'proximo'` (deslize para a esquerda), `'anterior'`
 * (deslize para a direita) ou `null`.
 *
 * @param {{dx: number, dy: number, dt: number, largura?: number}} gesto
 * @returns {'anterior'|'proximo'|null}
 */
export function decidirDeslize({ dx, dy, dt, largura }) {
  const limiarLento = largura ? Math.min(84, Math.max(DISTANCIA_MINIMA, Math.round(largura * 0.22))) : DISTANCIA_MINIMA;
  const limiar = dt <= TEMPO_RAPIDO ? DISTANCIA_RAPIDA : limiarLento;
  if (Math.abs(dx) < limiar || Math.abs(dx) <= Math.abs(dy) * RAZAO_HORIZONTAL) {
    return null;
  }
  return dx < 0 ? 'proximo' : 'anterior';
}

function prefereMovimentoReduzido() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function criarPainel(conteudo, inerte = false) {
  const painel = document.createElement('div');
  painel.className = 'carrossel-painel';
  if (inerte) {
    painel.inert = true;
    painel.setAttribute('aria-hidden', 'true');
  }
  if (conteudo) painel.append(conteudo);
  return painel;
}

function definirInerte(painel, inerte) {
  painel.inert = inerte;
  if (inerte) painel.setAttribute('aria-hidden', 'true');
  else painel.removeAttribute('aria-hidden');
}

/**
 * Cria um carrossel horizontal fluido, 1:1 com o ponteiro e sem fim.
 *
 * @param {object} opcoes
 * @param {HTMLElement} opcoes.painelAtual elemento inicial
 * @param {(deslocamentoRelativo: number) => HTMLElement} opcoes.criarVizinho
 * @param {(deslocamentoContinuo: number) => void} [opcoes.aoPassoContinuo]
 * @param {(passoTotal: number, conteudoPromovido: HTMLElement) => void} [opcoes.aoConfirmar]
 * @param {(estado: {fase: 'inicio'|'mover'|'reciclar'|'animar'|'fim', dx?: number, passo?: number, alvo?: string, passoTotal?: number}) => void} [opcoes.aoEspelhar]
 * @returns {{elemento: HTMLElement, irPara: (passo: number, painelAlvo?: HTMLElement) => void, espelhar: (estado: object) => void}}
 */
export function criarCarrosselHorizontal({ indiceInicial = 0, painelAtual, criarVizinho, aoPassoContinuo, aoConfirmar, aoEspelhar }) {
  const carrossel = document.createElement('div');
  carrossel.className = 'carrossel deslizavel';
  const trilho = document.createElement('div');
  trilho.className = 'carrossel-trilho';
  let painelCentro = criarPainel(painelAtual, false);
  trilho.append(painelCentro);
  carrossel.append(trilho);

  let painelAnt = null;
  let painelProx = null;
  let deslocamentoBase = indiceInicial;
  let deslocamentoCont = 0;
  let ultimoPointerDown = 0;
  let suprimirProximoClique = false;
  let concluirAnimacao = null;
  let cancelarAtivo = null;

  carrossel.addEventListener('dragstart', (evento) => evento.preventDefault());

  carrossel.addEventListener('click', (evento) => {
    if (suprimirProximoClique) {
      suprimirProximoClique = false;
      evento.preventDefault();
      evento.stopPropagation();
    }
  }, true);

  function montarVizinhos(deslocamento = 0) {
    if (painelAnt && painelProx) return;
    painelAnt = criarPainel(criarVizinho(deslocamento - 1), true);
    painelProx = criarPainel(criarVizinho(deslocamento + 1), true);
    definirInerte(painelCentro, false);
    trilho.classList.add('ativo');
    trilho.replaceChildren(painelAnt, painelCentro, painelProx);
    trilho.style.transition = 'none';
    trilho.style.transform = 'translate3d(-100%, 0, 0)';
  }

  function reciclar(passo) {
    deslocamentoCont += passo;
    if (passo > 0) {
      painelAnt?.remove();
      painelAnt = painelCentro;
      definirInerte(painelAnt, true);
      painelCentro = painelProx;
      definirInerte(painelCentro, false);
      painelProx = criarPainel(criarVizinho(deslocamentoBase + deslocamentoCont + 1), true);
      trilho.append(painelProx);
    } else {
      painelProx?.remove();
      painelProx = painelCentro;
      definirInerte(painelProx, true);
      painelCentro = painelAnt;
      definirInerte(painelCentro, false);
      painelAnt = criarPainel(criarVizinho(deslocamentoBase + deslocamentoCont - 1), true);
      trilho.prepend(painelAnt);
    }
  }

  function promover(painelVencedor, passoTotal, { notificar = true } = {}) {
    painelCentro = painelVencedor;
    definirInerte(painelCentro, false);
    painelAnt = null;
    painelProx = null;
    trilho.classList.remove('ativo');
    trilho.style.transition = '';
    trilho.style.transform = '';
    trilho.replaceChildren(painelCentro);
    if (passoTotal !== 0) {
      deslocamentoBase += passoTotal;
      if (notificar) aoConfirmar?.(passoTotal, painelCentro.firstElementChild, deslocamentoBase);
    }
    deslocamentoCont = 0;
  }

  function animarPara(alvoTransform, aoTerminar) {
    if (prefereMovimentoReduzido()) {
      aoTerminar();
      return;
    }
    let finalizado = false;
    let temporizador = null;
    const encerrar = () => {
      if (finalizado) return;
      finalizado = true;
      clearTimeout(temporizador);
      trilho.removeEventListener('transitionend', aoFimDaTransicao);
      concluirAnimacao = null;
      aoTerminar();
    };
    const aoFimDaTransicao = (evento) => {
      if (evento.target !== trilho || evento.propertyName !== 'transform') return;
      encerrar();
    };
    concluirAnimacao = encerrar;
    void trilho.offsetWidth;
    trilho.style.transition = `transform ${DURACAO_TRANSICAO_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    trilho.style.transform = alvoTransform;
    trilho.addEventListener('transitionend', aoFimDaTransicao);
    temporizador = setTimeout(encerrar, FALLBACK_TRANSICAO_MS);
  }

  function finalizarAnimacaoPendente() {
    if (concluirAnimacao) concluirAnimacao();
  }

  function iniciarRastreio({ x0, y0, tipo, pointerId = null }) {
    finalizarAnimacaoPendente();
    const t0 = Date.now();
    let ativo = true;
    let travado = false;
    let xRef = x0;
    let larguraCache = 0;
    let rafId = null;
    let pendenteDx = 0;
    deslocamentoCont = 0;

    function limpar() {
      if (!ativo) return;
      ativo = false;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (tipo === 'pointer') {
        window.removeEventListener('pointermove', aoMoverPointer);
        window.removeEventListener('pointerup', aoSoltarPointer);
        window.removeEventListener('pointercancel', aoCancelarPointer);
      } else {
        window.removeEventListener('touchmove', aoMoverTouch);
        window.removeEventListener('touchend', aoSoltarTouch);
        window.removeEventListener('touchcancel', aoCancelarTouch);
      }
    }

    function aplicarTransform(dx) {
      trilho.style.transition = 'none';
      trilho.style.transform = `translate3d(calc(-100% + ${dx}px), 0, 0)`;
      aoEspelhar?.({ fase: 'mover', dx });
    }

    function agendarTransform(dx) {
      pendenteDx = dx;
      if (rafId !== null) return;
      aplicarTransform(dx);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (ativo && pendenteDx !== dx) aplicarTransform(pendenteDx);
      });
    }

    function processarMovimento(x, y) {
      if (!ativo) return;
      let dx = x - xRef;
      const dy = y - y0;

      if (!travado) {
        if (Math.abs(dx) < LIMIAR_MOVIMENTO && Math.abs(dy) < LIMIAR_MOVIMENTO) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          limpar();
          return;
        }
        travado = true;
        larguraCache = carrossel.clientWidth || 320;
        montarVizinhos(deslocamentoBase);
        aoEspelhar?.({ fase: 'inicio' });
      }

      while (dx <= -larguraCache) {
        reciclar(1);
        xRef -= larguraCache;
        dx += larguraCache;
        aoPassoContinuo?.(deslocamentoBase + deslocamentoCont);
        aoEspelhar?.({ fase: 'reciclar', passo: 1 });
      }
      while (dx >= larguraCache) {
        reciclar(-1);
        xRef += larguraCache;
        dx -= larguraCache;
        aoPassoContinuo?.(deslocamentoBase + deslocamentoCont);
        aoEspelhar?.({ fase: 'reciclar', passo: -1 });
      }

      agendarTransform(dx);
    }

    function cancelar() {
      if (!ativo) return;
      const haviaTravado = travado;
      const passosReciclados = deslocamentoCont;
      limpar();
      if (!haviaTravado) return;
      aoEspelhar?.({ fase: 'animar', alvo: 'translate3d(-100%, 0, 0)' });
      animarPara('translate3d(-100%, 0, 0)', () => {
        promover(painelCentro, passosReciclados);
        aoEspelhar?.({ fase: 'fim', passoFinal: 0, passoTotal: passosReciclados });
      });
    }

    function finalizar(x, y) {
      if (!ativo) return;
      const dx = x - xRef;
      const dy = y - y0;
      const dt = Date.now() - t0;
      const haviaTravado = travado;
      const largura = larguraCache || carrossel.clientWidth || 320;
      const foiHorizontal = haviaTravado && (Math.abs(dx) >= LIMIAR_SUPRESSAO || deslocamentoCont !== 0);
      limpar();

      if (!haviaTravado) return;
      const direcao = decidirDeslize({ dx, dy, dt, largura });
      if (foiHorizontal || direcao) suprimirProximoClique = true;

      if (!carrossel.isConnected || document.querySelector('dialog[open]')) {
        promover(painelCentro, 0, { notificar: false });
        aoEspelhar?.({ fase: 'fim', passoTotal: 0, notificar: false });
        return;
      }

      const passoFinal = direcao === 'proximo' ? 1 : direcao === 'anterior' ? -1 : 0;
      const alvo = passoFinal === 1 ? 'translate3d(-200%, 0, 0)'
        : passoFinal === -1 ? 'translate3d(0%, 0, 0)'
          : 'translate3d(-100%, 0, 0)';
      const vencedor = passoFinal === 1 ? painelProx : passoFinal === -1 ? painelAnt : painelCentro;
      const passoTotal = deslocamentoCont + passoFinal;

      aoEspelhar?.({ fase: 'animar', alvo });
      animarPara(alvo, () => {
        promover(vencedor, passoTotal);
        aoEspelhar?.({ fase: 'fim', passoFinal, passoTotal });
      });
    }

    function aoMoverPointer(evento) {
      if (evento.pointerId !== pointerId) return;
      processarMovimento(evento.clientX, evento.clientY);
    }

    function aoSoltarPointer(evento) {
      if (evento.pointerId !== pointerId) return;
      finalizar(evento.clientX, evento.clientY);
    }

    function aoCancelarPointer(evento) {
      if (evento.pointerId !== pointerId) return;
      cancelar();
    }

    function aoMoverTouch(evento) {
      if (evento.touches.length !== 1) {
        cancelar();
        return;
      }
      const toque = evento.touches[0];
      processarMovimento(toque.clientX, toque.clientY);
    }

    function aoSoltarTouch(evento) {
      const toque = evento.changedTouches[0];
      if (!toque) {
        cancelar();
        return;
      }
      finalizar(toque.clientX, toque.clientY);
    }

    function aoCancelarTouch() {
      cancelar();
    }

    if (tipo === 'pointer') {
      window.addEventListener('pointermove', aoMoverPointer);
      window.addEventListener('pointerup', aoSoltarPointer);
      window.addEventListener('pointercancel', aoCancelarPointer);
    } else {
      window.addEventListener('touchmove', aoMoverTouch, { passive: true });
      window.addEventListener('touchend', aoSoltarTouch);
      window.addEventListener('touchcancel', aoCancelarTouch);
    }

    return cancelar;
  }

  carrossel.addEventListener('pointerdown', (evento) => {
    if (!evento.isPrimary) return;
    if (evento.pointerType === 'mouse' && evento.button !== 0) return;
    suprimirProximoClique = false;
    ultimoPointerDown = Date.now();
    cancelarAtivo?.();
    cancelarAtivo = iniciarRastreio({
      x0: evento.clientX,
      y0: evento.clientY,
      tipo: 'pointer',
      pointerId: evento.pointerId,
    });
  });

  carrossel.addEventListener('touchstart', (evento) => {
    if (Date.now() - ultimoPointerDown < JANELA_TOUCH_APOS_POINTER) return;
    suprimirProximoClique = false;
    if (evento.touches.length !== 1) {
      cancelarAtivo?.();
      cancelarAtivo = null;
      return;
    }
    const toque = evento.touches[0];
    cancelarAtivo?.();
    cancelarAtivo = iniciarRastreio({
      x0: toque.clientX,
      y0: toque.clientY,
      tipo: 'touch',
    });
  }, { passive: true });

  function irPara(passo, painelAlvo = null, { notificar = true } = {}) {
    if (!passo || !carrossel.isConnected) return;
    finalizarAnimacaoPendente();
    const conteudoAlvo = painelAlvo ?? criarVizinho(deslocamentoBase + passo);
    const novoPainel = criarPainel(conteudoAlvo, true);
    definirInerte(painelCentro, false);

    if (passo > 0) {
      trilho.classList.add('ativo');
      trilho.replaceChildren(painelCentro, novoPainel);
      trilho.style.transition = 'none';
      trilho.style.transform = 'translate3d(0%, 0, 0)';
      animarPara('translate3d(-100%, 0, 0)', () => {
        promover(novoPainel, passo, { notificar });
      });
    } else {
      trilho.classList.add('ativo');
      trilho.replaceChildren(novoPainel, painelCentro);
      trilho.style.transition = 'none';
      trilho.style.transform = 'translate3d(-100%, 0, 0)';
      animarPara('translate3d(0%, 0, 0)', () => {
        promover(novoPainel, passo, { notificar });
      });
    }
  }

  function espelhar(estado) {
    if (!carrossel.isConnected) return;
    if (estado.fase === 'inicio') {
      finalizarAnimacaoPendente();
      deslocamentoCont = 0;
      montarVizinhos(deslocamentoBase);
    } else if (estado.fase === 'reciclar') {
      reciclar(estado.passo);
    } else if (estado.fase === 'mover') {
      trilho.style.transition = 'none';
      trilho.style.transform = `translate3d(calc(-100% + ${estado.dx}px), 0, 0)`;
    } else if (estado.fase === 'animar') {
      animarPara(estado.alvo, () => {});
    } else if (estado.fase === 'fim') {
      finalizarAnimacaoPendente();
      const passoFinal = estado.passoFinal ?? 0;
      const passoTotal = estado.passoTotal ?? 0;
      const vencedor = passoFinal > 0 && painelProx ? painelProx : passoFinal < 0 && painelAnt ? painelAnt : painelCentro;
      promover(vencedor, passoTotal, { notificar: false });
    }
  }

  return { elemento: carrossel, irPara, espelhar };
}

/**
 * Anexa detecção simples de deslize horizontal a `elemento`.
 * @param {HTMLElement} elemento
 * @param {{aoAnterior?: () => void, aoProximo?: () => void}} opcoes
 * @returns {HTMLElement}
 */
export function aoDeslizarHorizontal(elemento, { aoAnterior, aoProximo }) {
  elemento.classList.add('deslizavel');
  let ultimoPointerDown = 0;
  let suprimirProximoClique = false;

  elemento.addEventListener('dragstart', (evento) => evento.preventDefault());
  elemento.addEventListener('click', (evento) => {
    if (suprimirProximoClique) {
      suprimirProximoClique = false;
      evento.preventDefault();
      evento.stopPropagation();
    }
  }, true);

  function disparar(direcao) {
    if (!elemento.isConnected || document.querySelector('dialog[open]')) return;
    if (direcao === 'anterior') aoAnterior?.();
    else if (direcao === 'proximo') aoProximo?.();
  }

  function iniciarRastreio({ x0, y0, tipo, pointerId = null }) {
    const t0 = Date.now();
    let ativo = true;
    let travado = false;

    function limpar() {
      if (!ativo) return;
      ativo = false;
      elemento.style.transform = '';
      if (tipo === 'pointer') {
        window.removeEventListener('pointermove', aoMoverPointer);
        window.removeEventListener('pointerup', aoSoltarPointer);
        window.removeEventListener('pointercancel', aoCancelarPointer);
      } else {
        window.removeEventListener('touchmove', aoMoverTouch);
        window.removeEventListener('touchend', aoSoltarTouch);
        window.removeEventListener('touchcancel', aoCancelarTouch);
      }
    }

    function processarMovimento(x, y) {
      if (!ativo) return;
      const dx = x - x0;
      const dy = y - y0;
      if (!travado) {
        if (Math.abs(dx) < LIMIAR_MOVIMENTO && Math.abs(dy) < LIMIAR_MOVIMENTO) return;
        if (Math.abs(dy) > Math.abs(dx)) { limpar(); return; }
        travado = true;
      }
      if (!prefereMovimentoReduzido()) {
        elemento.style.transform = `translateX(${Math.max(-28, Math.min(28, dx * 0.25))}px)`;
      }
    }

    function finalizar(x, y) {
      if (!ativo) return;
      const dx = x - x0;
      const dy = y - y0;
      const dt = Date.now() - t0;
      const foiHorizontal = travado && Math.abs(dx) >= LIMIAR_SUPRESSAO;
      limpar();
      const direcao = decidirDeslize({ dx, dy, dt, largura: elemento.clientWidth || undefined });
      if (foiHorizontal || direcao) suprimirProximoClique = true;
      if (direcao) disparar(direcao);
    }

    const aoMoverPointer = (e) => { if (e.pointerId === pointerId) processarMovimento(e.clientX, e.clientY); };
    const aoSoltarPointer = (e) => { if (e.pointerId === pointerId) finalizar(e.clientX, e.clientY); };
    const aoCancelarPointer = (e) => { if (e.pointerId === pointerId) limpar(); };
    const aoMoverTouch = (e) => { if (e.touches.length !== 1) limpar(); else processarMovimento(e.touches[0].clientX, e.touches[0].clientY); };
    const aoSoltarTouch = (e) => { if (!e.changedTouches[0]) limpar(); else finalizar(e.changedTouches[0].clientX, e.changedTouches[0].clientY); };
    const aoCancelarTouch = () => limpar();

    if (tipo === 'pointer') {
      window.addEventListener('pointermove', aoMoverPointer);
      window.addEventListener('pointerup', aoSoltarPointer);
      window.addEventListener('pointercancel', aoCancelarPointer);
    } else {
      window.addEventListener('touchmove', aoMoverTouch, { passive: true });
      window.addEventListener('touchend', aoSoltarTouch);
      window.addEventListener('touchcancel', aoCancelarTouch);
    }
    return limpar;
  }

  let cancelarAtivo = null;
  elemento.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    suprimirProximoClique = false;
    ultimoPointerDown = Date.now();
    cancelarAtivo?.();
    cancelarAtivo = iniciarRastreio({ x0: e.clientX, y0: e.clientY, tipo: 'pointer', pointerId: e.pointerId });
  });
  elemento.addEventListener('touchstart', (e) => {
    if (Date.now() - ultimoPointerDown < JANELA_TOUCH_APOS_POINTER) return;
    suprimirProximoClique = false;
    if (e.touches.length !== 1) { cancelarAtivo?.(); cancelarAtivo = null; return; }
    cancelarAtivo?.();
    cancelarAtivo = iniciarRastreio({ x0: e.touches[0].clientX, y0: e.touches[0].clientY, tipo: 'touch' });
  }, { passive: true });

  return elemento;
}
