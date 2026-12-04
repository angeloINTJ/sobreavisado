/**
 * dom.js — a única forma de o app criar elementos.
 *
 * Não há innerHTML em lugar nenhum do app: todo texto vindo do usuário entra
 * como nó de texto, e por isso não existe o que escapar. A política de
 * segurança de conteúdo do index.html (script-src 'self') fecha a outra
 * metade.
 */

const SVG = 'http://www.w3.org/2000/svg';

/**
 * Acrescenta filhos a um elemento. Aceita nós, textos, números e listas
 * aninhadas; ignora null, undefined e false (para `condicao && elemento`).
 * @param {Element|DocumentFragment} pai
 * @param {unknown[]} filhos
 */
function acrescentar(pai, filhos) {
  for (const filho of filhos) {
    if (filho === null || filho === undefined || filho === false) continue;
    if (Array.isArray(filho)) acrescentar(pai, filho);
    else pai.append(filho instanceof Node ? filho : String(filho));
  }
}

/**
 * Cria um elemento HTML.
 *
 * @param {string} tag
 * @param {Record<string, any>} [props] atributos. Casos especiais:
 *   - `class`: texto;
 *   - `dataset`: objeto, vira data-* (valores ausentes ou false não viram atributo);
 *   - chaves `on...` com função: viram ouvintes de evento (`onclick`, `oninput`);
 *   - valor `true`: atributo presente e vazio; `false`, null ou undefined: ausente.
 * @param {...unknown} filhos nós, textos ou listas
 * @returns {HTMLElement}
 */
export function h(tag, props = {}, ...filhos) {
  const elemento = document.createElement(tag);
  for (const [nome, valor] of Object.entries(props ?? {})) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (nome === 'dataset') {
      // Como nos atributos: undefined, null e false ficam de fora, e true vira
      // atributo vazio. (Object.assign gravaria o texto "undefined".)
      for (const [chave, dado] of Object.entries(valor)) {
        if (dado !== undefined && dado !== null && dado !== false) elemento.dataset[chave] = dado === true ? '' : String(dado);
      }
    }
    else if (nome.startsWith('on') && typeof valor === 'function') elemento.addEventListener(nome.slice(2), valor);
    else if (nome === 'value') elemento.value = valor;
    else elemento.setAttribute(nome, valor === true ? '' : String(valor));
  }
  acrescentar(elemento, filhos);
  return elemento;
}

/**
 * Um ícone do sprite (assets/icones.svg). É decorativo por padrão: quem o usa
 * sozinho num botão dá o nome ao botão, com aria-label (ANGULO.md §6).
 * @param {string} nome o papel do ícone, como em tools/gen_sprite.mjs
 * @param {16|20|24} [tamanho] 20 em botões e campos, 24 em navegação e listas; 16 só no alfinete do dia fixo, no
 *   calendário (um desvio registrado em AGENTS.md)
 * @returns {SVGElement}
 */
export function icone(nome, tamanho = 20) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', { 16: 'ic ic-16', 24: 'ic ic-24' }[tamanho] ?? 'ic');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const uso = document.createElementNS(SVG, 'use');
  uso.setAttribute('href', `assets/icones.svg#i-${nome}`);
  svg.append(uso);
  return svg;
}

/**
 * Troca todo o conteúdo de um elemento.
 * @param {Element} elemento
 * @param {...unknown} filhos
 */
export function preencher(elemento, ...filhos) {
  elemento.replaceChildren();
  acrescentar(elemento, filhos);
}
