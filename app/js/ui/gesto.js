/**
 * gesto.js — reconhecimento de deslize horizontal (swipe) para trocar de
 * semana na tela inicial e de mês no calendário.
 *
 * Trata Pointer Events (mouse, toque e caneta) com fallback de Touch Events,
 * evita disparo acidental durante rolagem vertical ou pinch-zoom, e suprime o
 * clique subsequente ao deslize para não abrir a folha do dia sem querer.
 */

const DISTANCIA_MINIMA = 48;
const DISTANCIA_RAPIDA = 32;
const TEMPO_RAPIDO = 250;
const RAZAO_HORIZONTAL = 1.35;
const LIMIAR_MOVIMENTO = 10;
const LIMIAR_SUPRESSAO = 16;
const JANELA_TOUCH_APOS_POINTER = 500;

/**
 * Decide se um deslocamento (dx, dy) no tempo dt (ms) configura deslize
 * horizontal. Devolve `'proximo'` (deslize para a esquerda), `'anterior'`
 * (deslize para a direita) ou `null`.
 *
 * @param {{dx: number, dy: number, dt: number}} gesto
 * @returns {'anterior'|'proximo'|null}
 */
export function decidirDeslize({ dx, dy, dt }) {
  const limiar = dt <= TEMPO_RAPIDO ? DISTANCIA_RAPIDA : DISTANCIA_MINIMA;
  if (Math.abs(dx) < limiar || Math.abs(dx) <= Math.abs(dy) * RAZAO_HORIZONTAL) {
    return null;
  }
  return dx < 0 ? 'proximo' : 'anterior';
}

function prefereMovimentoReduzido() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Anexa detecção de deslize horizontal a `elemento`, chamando `aoAnterior()`
 * ou `aoProximo()` ao reconhecer o gesto.
 *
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

  function iniciarRastreio(origem, { x0, y0, tipo, pointerId = null }) {
    const t0 = Date.now();
    let ativo = true;
    let travado = false;
    let ultimoDx = 0;
    let ultimoDy = 0;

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
      ultimoDx = dx;
      ultimoDy = dy;

      if (!travado) {
        if (Math.abs(dx) < LIMIAR_MOVIMENTO && Math.abs(dy) < LIMIAR_MOVIMENTO) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          limpar();
          return;
        }
        travado = true;
      }

      if (!prefereMovimentoReduzido()) {
        const deslocamento = Math.max(-28, Math.min(28, dx * 0.25));
        elemento.style.transform = `translateX(${deslocamento}px)`;
      }
    }

    function finalizar(x, y) {
      if (!ativo) return;
      const dx = x - x0;
      const dy = y - y0;
      const dt = Date.now() - t0;
      const foiHorizontal = travado && Math.abs(dx) >= LIMIAR_SUPRESSAO;
      limpar();

      const direcao = decidirDeslize({ dx, dy, dt });
      if (foiHorizontal || direcao) {
        suprimirProximoClique = true;
      }
      if (direcao) disparar(direcao);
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
      limpar();
    }

    function aoMoverTouch(evento) {
      if (evento.touches.length !== 1) {
        limpar();
        return;
      }
      const toque = evento.touches[0];
      processarMovimento(toque.clientX, toque.clientY);
    }

    function aoSoltarTouch(evento) {
      const toque = evento.changedTouches[0];
      if (!toque) {
        limpar();
        return;
      }
      finalizar(toque.clientX, toque.clientY);
    }

    function aoCancelarTouch() {
      limpar();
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

    return () => {
      if (ultimoDx || ultimoDy) elemento.style.transform = '';
      limpar();
    };
  }

  let cancelarAtivo = null;

  elemento.addEventListener('pointerdown', (evento) => {
    if (!evento.isPrimary) return;
    if (evento.pointerType === 'mouse' && evento.button !== 0) return;
    suprimirProximoClique = false;
    ultimoPointerDown = Date.now();
    cancelarAtivo?.();
    cancelarAtivo = iniciarRastreio('pointer', {
      x0: evento.clientX,
      y0: evento.clientY,
      tipo: 'pointer',
      pointerId: evento.pointerId,
    });
  });

  elemento.addEventListener('touchstart', (evento) => {
    if (Date.now() - ultimoPointerDown < JANELA_TOUCH_APOS_POINTER) return;
    suprimirProximoClique = false;
    if (evento.touches.length !== 1) {
      cancelarAtivo?.();
      cancelarAtivo = null;
      return;
    }
    const toque = evento.touches[0];
    cancelarAtivo?.();
    cancelarAtivo = iniciarRastreio('touch', {
      x0: toque.clientX,
      y0: toque.clientY,
      tipo: 'touch',
    });
  }, { passive: true });

  return elemento;
}
