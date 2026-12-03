/**
 * base64.js — bytes para texto e de volta, nas duas variantes.
 *
 * A comum (+ / =) vai no envelope da escala e na API do GitHub. A de URL
 * (- _ sem =) vai no convite, que viaja dentro de um link: + e / mudariam de
 * sentido numa URL, e o = do fim é cortado por alguns apps de mensagem.
 *
 * btoa e atob existem no navegador e no Node (desde a versão 16); eles
 * trabalham com "texto binário", um caractere por byte, daí as conversões.
 */

/** Tamanho dos pedaços em que os bytes viram texto binário: evita estourar a pilha com arrays grandes. */
const PEDACO = 0x8000;

/**
 * @param {Uint8Array} bytes
 * @returns {string} base64 comum, com =
 */
export function paraBase64(bytes) {
  let binario = '';
  for (let inicio = 0; inicio < bytes.length; inicio += PEDACO) {
    binario += String.fromCharCode(...bytes.subarray(inicio, inicio + PEDACO));
  }
  return btoa(binario);
}

/**
 * @param {string} texto base64 comum (espaços e quebras de linha são ignorados)
 * @returns {Uint8Array}
 * @throws {Error} se o texto não for base64
 */
export function deBase64(texto) {
  const binario = atob(String(texto).replace(/\s+/g, ''));
  const bytes = new Uint8Array(binario.length);
  for (let indice = 0; indice < binario.length; indice += 1) bytes[indice] = binario.charCodeAt(indice);
  return bytes;
}

/**
 * @param {Uint8Array} bytes
 * @returns {string} base64 de URL, sem =
 */
export function paraBase64Url(bytes) {
  return paraBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * @param {string} texto base64 de URL
 * @returns {Uint8Array}
 * @throws {Error} se o texto não for base64 de URL
 */
export function deBase64Url(texto) {
  const limpo = String(texto).replace(/\s+/g, '');
  if (!/^[A-Za-z0-9_-]*$/.test(limpo)) throw new Error('não é base64 de URL');
  const comum = limpo.replace(/-/g, '+').replace(/_/g, '/');
  return deBase64(comum + '='.repeat((4 - (comum.length % 4)) % 4));
}

/**
 * Um texto (UTF-8) em base64 comum.
 * @param {string} texto
 * @returns {string}
 */
export function textoParaBase64(texto) {
  return paraBase64(new TextEncoder().encode(texto));
}

/**
 * Base64 comum de volta para texto (UTF-8).
 * @param {string} base64
 * @returns {string}
 */
export function base64ParaTexto(base64) {
  return new TextDecoder().decode(deBase64(base64));
}
