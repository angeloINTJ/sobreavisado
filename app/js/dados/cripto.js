/**
 * cripto.js — o envelope em que a escala sai do aparelho.
 *
 * AES-256-GCM pela WebCrypto (a mesma API no navegador e no Node), com:
 *   - uma chave aleatória de 32 bytes, criada uma vez para a escala e
 *     repartida pelo convite. Não há senha nem derivação: a chave já é
 *     aleatória, e não há o que adivinhar;
 *   - um iv novo de 12 bytes a cada cifragem;
 *   - o dado adicional "sobreavisado/escala/1", que amarra o envelope a este
 *     propósito e a esta versão do formato.
 *
 * O GCM autentica: uma chave errada, um byte trocado ou um envelope feito para
 * outra coisa não decifram, e `decifrar` lança ErroDeCifra. A sincronia
 * depende disso para nunca regravar o arquivo de todos a partir de algo que
 * não conseguiu ler (dados/sincronia.js).
 *
 * O envelope é JSON: { formato: 1, iv: base64, dados: base64 }. O app Android
 * do widget lê o mesmo envelope (android/, Cripto.java); mudar algo aqui é
 * mudar lá, e os vetores de tools/gen_vetores.mjs conferem os dois.
 */
import { deBase64, paraBase64 } from '../dominio/base64.js';

/** A versão do envelope. */
const FORMATO_DO_ENVELOPE = 1;

/** O dado adicional autenticado (AAD) de todo envelope da escala. */
export const DADO_ADICIONAL = 'sobreavisado/escala/1';

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** O erro de um envelope que não abre com a chave dada, ou que nem é envelope. */
export class ErroDeCifra extends Error {
  constructor(mensagem = 'Não foi possível abrir a escala com a chave deste aparelho. A chave pode ter sido trocada: peça um convite novo a quem cuida da escala.') {
    super(mensagem);
    this.name = 'ErroDeCifra';
  }
}

/**
 * Uma chave nova, de 32 bytes aleatórios.
 * @returns {Uint8Array}
 */
export function gerarChave() {
  return crypto.getRandomValues(new Uint8Array(32));
}

/**
 * Diz se um valor tem a forma de um envelope (não diz se ele abre).
 * @param {unknown} valor
 * @returns {boolean}
 */
export function ehEnvelope(valor) {
  return typeof valor === 'object' && valor !== null
    && valor.formato === FORMATO_DO_ENVELOPE
    && typeof valor.iv === 'string' && BASE64.test(valor.iv)
    && typeof valor.dados === 'string' && BASE64.test(valor.dados);
}

/** A chave da WebCrypto a partir dos 32 bytes. */
function importar(chave, uso) {
  if (!(chave instanceof Uint8Array) || chave.length !== 32) throw new ErroDeCifra('A chave da escala está incompleta neste aparelho. Abra o convite de novo.');
  return crypto.subtle.importKey('raw', chave, 'AES-GCM', false, [uso]);
}

/**
 * Cifra um objeto (como JSON) num envelope.
 * @param {Uint8Array} chave 32 bytes
 * @param {unknown} objeto
 * @returns {Promise<{formato: number, iv: string, dados: string}>}
 */
export async function cifrar(chave, objeto) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrado = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(DADO_ADICIONAL) },
    await importar(chave, 'encrypt'),
    new TextEncoder().encode(JSON.stringify(objeto)),
  );
  return { formato: FORMATO_DO_ENVELOPE, iv: paraBase64(iv), dados: paraBase64(new Uint8Array(cifrado)) };
}

/**
 * Abre um envelope.
 * @param {Uint8Array} chave 32 bytes
 * @param {unknown} envelope
 * @returns {Promise<unknown>} o objeto cifrado
 * @throws {ErroDeCifra} se não é envelope, se a chave não abre ou se o conteúdo foi alterado
 */
export async function decifrar(chave, envelope) {
  if (!ehEnvelope(envelope)) throw new ErroDeCifra('O arquivo da escala no GitHub não está no formato do app. Confira o caminho do arquivo em Ajustes.');
  let aberto;
  try {
    aberto = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: deBase64(envelope.iv), additionalData: new TextEncoder().encode(DADO_ADICIONAL) },
      await importar(chave, 'decrypt'),
      deBase64(envelope.dados),
    );
  } catch (erro) {
    if (erro instanceof ErroDeCifra) throw erro;
    throw new ErroDeCifra();
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(aberto));
  } catch {
    throw new ErroDeCifra('A escala abriu, mas o conteúdo não é legível. Avise quem cuida da escala.');
  }
}
