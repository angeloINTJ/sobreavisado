/**
 * autenticador.mjs — um autenticador de passkey simulado, para os testes.
 *
 * Faz, no WebCrypto do Node, o que o celular e o navegador fazem numa
 * asserção (o `get` da WebAuthn): monta o authenticatorData (rpIdHash,
 * bandeiras, contador), o clientDataJSON e a assinatura ES256 sobre
 * `authenticatorData ‖ SHA-256(clientDataJSON)`, e a entrega em DER, como o
 * navegador. O resultado é a assinatura de passkey do formato 4: `{tipo,
 * credencial, autenticador, cliente, assinatura}`, tudo em base64url.
 *
 * O INSTRUMENTO NÃO HERDA O DEFEITO DO QUE MEDE
 * ---------------------------------------------
 * Nada aqui vem de app/js/dominio/assinatura.js: o DER é montado a partir da
 * r‖s por um codificador próprio, o SHA-256 é o do node:crypto e o base64url
 * é o do Buffer. Um defeito no módulo não se repete no autenticador, e o teste
 * que compara os dois acusa.
 *
 * Cada campo pode ser estragado por uma opção (as bandeiras, o contador, o
 * rpId, a origem, o tipo, o crossOrigin, o desafio, chaves a mais no cliente,
 * bytes a mais no autenticador), e `trocarByte` muda um byte depois de
 * assinado. As chaves de software (convite, serviço, recuperação) assinam o
 * desafio direto, em r‖s.
 */
import { createHash } from 'node:crypto';

/** O rpId e a origem do app publicado. */
export const RP_ID = 'angelointj.github.io';
export const ORIGEM = 'https://angelointj.github.io';

const ES256 = { name: 'ECDSA', namedCurve: 'P-256' };
const ASSINAR = { name: 'ECDSA', hash: 'SHA-256' };

/** @param {Uint8Array} bytes */
export function base64url(bytes) {
  return Buffer.from(bytes).toString('base64url');
}

/** @param {string} texto */
export function deBase64url(texto) {
  return new Uint8Array(Buffer.from(texto, 'base64url'));
}

/** O SHA-256 de bytes ou de um texto (UTF-8), pelo node:crypto. */
export function sha256(dados) {
  return new Uint8Array(createHash('sha256').update(dados).digest());
}

/** Junta pedaços de bytes. */
export function juntar(...pedacos) {
  const saida = new Uint8Array(pedacos.reduce((soma, pedaco) => soma + pedaco.length, 0));
  let posicao = 0;
  for (const pedaco of pedacos) {
    saida.set(pedaco, posicao);
    posicao += pedaco.length;
  }
  return saida;
}

/**
 * Um INTEGER do DER a partir de 32 bytes sem sinal: sem os zeros à esquerda,
 * com um zero na frente quando o primeiro byte tem o bit alto (senão seria
 * negativo).
 */
function inteiroDer(bytes) {
  let inicio = 0;
  while (inicio < bytes.length - 1 && bytes[inicio] === 0) inicio += 1;
  let corpo = Array.from(bytes.subarray(inicio));
  if (corpo[0] & 0x80) corpo = [0, ...corpo];
  return [0x02, corpo.length, ...corpo];
}

/**
 * A assinatura ECDSA em DER (o que o navegador entrega) a partir da r‖s de 64
 * bytes (o que o WebCrypto devolve).
 * @param {Uint8Array} bruta
 * @returns {Uint8Array}
 */
export function brutaParaDer(bruta) {
  const r = inteiroDer(bruta.subarray(0, 32));
  const s = inteiroDer(bruta.subarray(32, 64));
  return Uint8Array.from([0x30, r.length + s.length, ...r, ...s]);
}

/**
 * O authenticatorData de uma asserção: SHA-256(rpId) ‖ bandeiras ‖ contador
 * (4 bytes, big-endian) ‖ `extra`.
 * @param {object} [opcoes]
 * @returns {Uint8Array}
 */
export function montarAutenticador({
  rpId = RP_ID, up = true, uv = true, be = false, bs = false, at = false, ed = false, contador = 0, extra = [],
} = {}) {
  const dados = new Uint8Array(37 + extra.length);
  dados.set(sha256(rpId), 0);
  dados[32] = (up ? 0x01 : 0) | (uv ? 0x04 : 0) | (be ? 0x08 : 0) | (bs ? 0x10 : 0) | (at ? 0x40 : 0) | (ed ? 0x80 : 0);
  new DataView(dados.buffer).setUint32(33, contador);
  dados.set(extra, 37);
  return dados;
}

/**
 * O clientDataJSON de uma asserção, em bytes. `extras` acrescenta chaves (o
 * Chrome às vezes acrescenta uma), `omitir` tira campos, e `texto` troca o
 * JSON inteiro por um texto qualquer.
 * @param {object} opcoes
 * @returns {Uint8Array}
 */
export function montarCliente({
  desafio, tipo = 'webauthn.get', origem = ORIGEM, crossOrigin = false, extras = {}, omitir = [], texto,
}) {
  if (texto !== undefined) return new TextEncoder().encode(texto);
  const campos = { type: tipo, challenge: typeof desafio === 'string' ? desafio : base64url(desafio), origin: origem, crossOrigin, ...extras };
  for (const campo of omitir) delete campos[campo];
  return new TextEncoder().encode(JSON.stringify(campos));
}

/**
 * Um autenticador com uma passkey ES256 nova.
 * @param {{idDaCredencial?: Uint8Array}} [opcoes]
 */
export async function criarAutenticador({ idDaCredencial } = {}) {
  const par = await crypto.subtle.generateKey(ES256, true, ['sign', 'verify']);
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', par.publicKey));
  const id = idDaCredencial ?? crypto.getRandomValues(new Uint8Array(16));
  return {
    credencial: base64url(id),
    /** A chave pública, SPKI em base64url (o que `getPublicKey()` daria). */
    chave: base64url(spki),
    spki,
    par,
    /**
     * Assina um desafio como o `get` do celular.
     * @param {Uint8Array|string} desafio os bytes do desafio, ou o texto que vai no `challenge` do cliente
     * @param {object} [opcoes]
     * @param {string} [opcoes.tipo] o papel da assinatura ('pedir', 'aceitar'…)
     * @param {object} [opcoes.autenticador] opções de `montarAutenticador`
     * @param {object} [opcoes.cliente] opções de `montarCliente`
     * @returns {Promise<{tipo: string, credencial: string, autenticador: string, cliente: string, assinatura: string}>}
     */
    async assinar(desafio, { tipo = 'pedir', autenticador = {}, cliente = {} } = {}) {
      const dadosDoAutenticador = montarAutenticador(autenticador);
      const dadosDoCliente = montarCliente({ desafio, ...cliente });
      const bruta = new Uint8Array(await crypto.subtle.sign(ASSINAR, par.privateKey, juntar(dadosDoAutenticador, sha256(dadosDoCliente))));
      return {
        tipo,
        credencial: base64url(id),
        autenticador: base64url(dadosDoAutenticador),
        cliente: base64url(dadosDoCliente),
        assinatura: base64url(brutaParaDer(bruta)),
      };
    },
  };
}

/**
 * Uma chave de software (convite, serviço ou recuperação), que assina o
 * desafio direto e entrega a r‖s.
 * @param {'convite'|'servico'|'recuperacao'} papel
 */
export async function criarChaveDeSoftware(papel = 'convite') {
  const par = await crypto.subtle.generateKey(ES256, true, ['sign', 'verify']);
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', par.publicKey));
  return {
    chave: base64url(spki),
    spki,
    par,
    /** @returns {Promise<{tipo: string, chave: string, assinatura: string}>} */
    async assinar(desafio, { tipo = 'registro' } = {}) {
      const bruta = new Uint8Array(await crypto.subtle.sign(ASSINAR, par.privateKey, desafio));
      return { tipo, chave: papel, assinatura: base64url(bruta) };
    },
  };
}

/**
 * A mesma assinatura com um byte de um campo trocado (XOR com `mascara`).
 * @param {object} ass
 * @param {'autenticador'|'cliente'|'assinatura'} campo
 * @param {number} indice
 * @param {number} [mascara]
 */
export function trocarByte(ass, campo, indice, mascara = 0x01) {
  const bytes = deBase64url(ass[campo]);
  bytes[indice] ^= mascara;
  return { ...ass, [campo]: base64url(bytes) };
}

/** A SPKI de P-256 com o ponto comprimido (59 bytes): a mesma chave, noutra forma. */
export function spkiComprimida(spki) {
  const cabeca = Uint8Array.from(Buffer.from('3039301306072a8648ce3d020106082a8648ce3d030107032200', 'hex'));
  const x = spki.subarray(27, 59);
  const y = spki.subarray(59, 91);
  return juntar(cabeca, Uint8Array.of(y[31] & 1 ? 3 : 2), x);
}
