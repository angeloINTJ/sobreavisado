/**
 * assinatura.js — o núcleo que confere as assinaturas de passkey (ES256) e
 * de chave de software.
 *
 * A partir da 0.4.0, cada gravação vai assinada pela passkey do celular de
 * quem grava, e quem lê confere antes de acreditar. Este módulo faz a parte
 * que não depende de quem pode assinar o quê (que é de confianca.js): o
 * resumo de um registro, o desafio de uma ação e a conferência de uma
 * assinatura contra uma chave pública.
 *
 * O QUE SE ASSINA
 * ---------------
 * O desafio de uma ação é SHA-256 do texto
 *   "sobreavisado/assinatura/1\n" + escala + "\n" + tipo + "\n" + canonico(itens),
 * em que `itens` são os pares [chave, resumo] de todos os registros da ação,
 * em ordem de chave, e o resumo é base64url(SHA-256(canonico(núcleo))). A
 * escala, o tipo (o papel) e a chave amarram a assinatura ao seu lugar, e o
 * carimbo `t` está no núcleo: copiada para outro registro, outra escala ou
 * outro papel, ela não confere. A quebra de linha separa as partes, e por isso
 * a escala e o tipo não podem ter uma: "a\nb" e "c" dariam o mesmo texto que
 * "a" e "b\nc".
 *
 * A CONFERÊNCIA DE UMA PASSKEY
 * ----------------------------
 * A passkey assina `authenticatorData ‖ SHA-256(clientDataJSON)`, e o
 * navegador entrega a assinatura em DER. `conferirPasskey`:
 *   - lê o clientDataJSON como JSON, e nunca o compara com um modelo de
 *     bytes: o Chrome às vezes acrescenta chaves. Exige `type` igual a
 *     "webauthn.get", o `challenge` igual ao desafio esperado, a `origin`
 *     igual à do app e `crossOrigin` diferente de true;
 *   - no authenticatorData, exige SHA-256(rpId) e as bandeiras UP (presença) e
 *     UV (digital, rosto ou senha), e recusa BS sem BE, que nenhum
 *     autenticador correto produz. O contador é ignorado: as passkeys
 *     sincronizadas dão sempre 0;
 *   - passa a assinatura de DER para a r‖s de 64 bytes, recusando tag,
 *     tamanho ou sobra errados, inteiro negativo, não mínimo ou zero;
 *   - confere com ECDSA P-256 e SHA-256. Só ES256: não há outro algoritmo.
 *
 * A chave pública só é aceita como SPKI de P-256 de 91 bytes, com o ponto
 * descomprimido (o que `getPublicKey()` devolve). O WebCrypto do Node aceita
 * também o ponto comprimido, e outro motor pode recusá-lo: com a forma fixa,
 * todos os aparelhos chegam à mesma conclusão sobre a mesma assinatura, que é
 * do que a mesclagem depende.
 *
 * As chaves de software (a do convite, a de serviço e a de recuperação)
 * assinam o desafio direto, e a assinatura é a r‖s (`conferirChave`).
 *
 * O QUE ELE NÃO FAZ
 * -----------------
 * É domínio puro (AGENTS.md §2): usa só digest, importKey e verify do
 * WebCrypto, que são determinísticos e não leem relógio nem sorteiam. Assinar
 * e gerar chaves usam sorteio, e ficam em dados/passkey.js (R12).
 *
 * O que vem de fora (a assinatura e a chave guardadas no documento) nunca faz
 * a conferência lançar: o defeito vira um motivo (MOTIVOS). O que vem de quem
 * chama (o desafio esperado, o rpId e a origem) lança TypeError quando está
 * errado, porque aí o defeito é do código e não pode ficar calado.
 */
import { canonico } from './mesclagem.js';
import { deBase64Url, paraBase64Url } from './base64.js';

/** O começo do texto de todo desafio: o propósito e a versão do formato da assinatura. */
const PREFIXO_DO_DESAFIO = 'sobreavisado/assinatura/1\n';

/**
 * Os limites de tamanho dos campos de uma assinatura do formato 4, em
 * caracteres de base64url: o maior id de credencial da WebAuthn (1023 bytes)
 * cabe em 1366, e o DER de P-256 (até 72 bytes), em 96. `junto` é quantos
 * registros a mais uma assinatura cobre, e é de quem monta os itens do
 * desafio.
 */
export const LIMITES = Object.freeze({
  credencialMinima: 16,
  credencialMaxima: 1366,
  cliente: 2732,
  autenticador: 1366,
  assinatura: 96,
  junto: 64,
});

/**
 * Por que uma assinatura de passkey não vale, na ordem em que se confere:
 *   - malformada: não é um objeto com os campos em base64url, nos limites;
 *   - autenticador: o authenticatorData não se lê (curto, ou com sobra);
 *   - cliente: o clientDataJSON não é um objeto JSON com os campos certos;
 *   - tipo-do-cliente: o `type` não é "webauthn.get";
 *   - desafio: o `challenge` não é o desafio esperado;
 *   - origem: a `origin` não é a do app;
 *   - cross-origin: o `crossOrigin` é true;
 *   - rp-id: o rpIdHash não é o do rpId do app;
 *   - sem-up, sem-uv: falta a presença, ou a verificação do usuário;
 *   - bandeiras: BS (sincronizada) sem BE (pode sincronizar);
 *   - der: a assinatura não é um DER de ECDSA P-256;
 *   - chave: a chave não é uma SPKI de P-256 de 91 bytes;
 *   - assinatura: a assinatura não confere com a chave.
 */
export const MOTIVOS = Object.freeze([
  'malformada', 'autenticador', 'cliente', 'tipo-do-cliente', 'desafio', 'origem', 'cross-origin', 'rp-id', 'sem-up', 'sem-uv',
  'bandeiras', 'der', 'chave', 'assinatura',
]);

/** Os papéis das chaves de software. */
const PAPEIS_DE_CHAVE = new Set(['convite', 'servico', 'recuperacao']);

const BASE64URL = /^[A-Za-z0-9_-]+$/;
/** Um resumo: SHA-256 (32 bytes) em base64url, sem o "=". */
const RESUMO = /^[A-Za-z0-9_-]{43}$/;

/** A cabeça da SPKI de uma chave P-256 com o ponto descomprimido (0x04): 91 bytes ao todo. */
const CABECA_DA_SPKI = Uint8Array.of(
  0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
  0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00, 0x04,
);
const TAMANHO_DA_SPKI = 91;

const P256 = { name: 'ECDSA', namedCurve: 'P-256' };
const ES256 = { name: 'ECDSA', hash: 'SHA-256' };

/** As bandeiras do authenticatorData (WebAuthn §6.1). */
const UP = 0x01;
const UV = 0x04;
const BE = 0x08;
const BS = 0x10;
const AT = 0x40;
const ED = 0x80;

/** O erro de uma entrada que não se lê; `motivo` é um dos MOTIVOS, ou "itens" no desafio. */
export class ErroDeAssinatura extends Error {
  /**
   * @param {string} motivo
   * @param {string} mensagem
   */
  constructor(motivo, mensagem) {
    super(mensagem);
    this.name = 'ErroDeAssinatura';
    this.motivo = motivo;
  }
}

/** Os bytes de um ArrayBuffer ou de uma vista dele; null para o resto. */
function comoBytes(valor) {
  if (valor instanceof Uint8Array) return valor;
  if (valor instanceof ArrayBuffer) return new Uint8Array(valor);
  if (ArrayBuffer.isView(valor)) return new Uint8Array(valor.buffer, valor.byteOffset, valor.byteLength);
  return null;
}

/** Diz se dois pedaços de bytes são iguais. */
function iguais(a, b) {
  if (a.length !== b.length) return false;
  for (let indice = 0; indice < a.length; indice += 1) if (a[indice] !== b[indice]) return false;
  return true;
}

/** Os bytes de um texto em base64url sem "=", ou null; `maximo` em caracteres. */
function lerBase64Url(texto, maximo = Infinity) {
  if (typeof texto !== 'string' || texto.length > maximo || !BASE64URL.test(texto)) return null;
  try {
    return deBase64Url(texto);
  } catch {
    return null;
  }
}

/** O SHA-256 de uns bytes. */
async function sha256(bytes) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
}

/** Diz se um valor é um texto não vazio, sem quebra de linha. */
function textoDeUmaLinha(valor) {
  return typeof valor === 'string' && valor.length > 0 && !valor.includes('\n');
}

/**
 * O resumo de um valor: base64url(SHA-256(UTF-8(canonico(valor)))). Dois
 * objetos com o mesmo conteúdo têm o mesmo resumo, seja qual for a ordem das
 * chaves.
 * @param {unknown} valor
 * @returns {Promise<string>} 43 caracteres
 */
export async function resumo(valor) {
  return paraBase64Url(await sha256(new TextEncoder().encode(canonico(valor))));
}

/**
 * O desafio de uma ação (o texto do começo do arquivo). Os itens podem vir em
 * qualquer ordem: entram no texto em ordem de chave.
 * @param {{escala: string, tipo: string, itens: Array<[string, string]>}} acao
 * @returns {Promise<Uint8Array>} 32 bytes
 * @throws {ErroDeAssinatura} com escala ou tipo vazios ou com quebra de linha, sem itens, com item malformado ou chave repetida
 */
export async function desafio({ escala, tipo, itens } = {}) {
  if (!textoDeUmaLinha(escala)) throw new ErroDeAssinatura('itens', 'A escala do desafio precisa ser um texto de uma linha só.');
  if (!textoDeUmaLinha(tipo)) throw new ErroDeAssinatura('itens', 'O tipo do desafio precisa ser um texto de uma linha só.');
  if (!Array.isArray(itens) || itens.length === 0) throw new ErroDeAssinatura('itens', 'O desafio precisa de pelo menos um registro.');
  for (const item of itens) {
    const certo = Array.isArray(item) && item.length === 2 && typeof item[0] === 'string' && item[0].length > 0
      && typeof item[1] === 'string' && RESUMO.test(item[1]);
    if (!certo) throw new ErroDeAssinatura('itens', 'Cada registro do desafio é um par [chave, resumo].');
  }
  const ordenados = itens.map(([chave, valor]) => [chave, valor]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (let indice = 1; indice < ordenados.length; indice += 1) {
    if (ordenados[indice][0] === ordenados[indice - 1][0]) throw new ErroDeAssinatura('itens', `O registro ${ordenados[indice][0]} aparece duas vezes no desafio.`);
  }
  return sha256(new TextEncoder().encode(`${PREFIXO_DO_DESAFIO}${escala}\n${tipo}\n${canonico(ordenados)}`));
}

/**
 * Lê o authenticatorData: SHA-256(rpId) (32 bytes), as bandeiras (1) e o
 * contador (4, big-endian). Os dados a mais só existem com AT (a credencial
 * nova, no `create`) ou ED (extensões); sem os dois, sobra é recusada.
 * @param {Uint8Array|ArrayBuffer} dados
 * @returns {{rpIdHash: Uint8Array, up: boolean, uv: boolean, be: boolean, bs: boolean, at: boolean, ed: boolean, contador: number}}
 * @throws {ErroDeAssinatura}
 */
export function lerAutenticador(dados) {
  const bytes = comoBytes(dados);
  if (!bytes || bytes.length < 37) throw new ErroDeAssinatura('autenticador', 'O authenticatorData tem menos de 37 bytes.');
  const bandeiras = bytes[32];
  if (!(bandeiras & (AT | ED)) && bytes.length !== 37) throw new ErroDeAssinatura('autenticador', 'O authenticatorData tem bytes a mais, sem AT nem ED.');
  return {
    rpIdHash: bytes.slice(0, 32),
    up: Boolean(bandeiras & UP),
    uv: Boolean(bandeiras & UV),
    be: Boolean(bandeiras & BE),
    bs: Boolean(bandeiras & BS),
    at: Boolean(bandeiras & AT),
    ed: Boolean(bandeiras & ED),
    contador: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(33),
  };
}

/**
 * Lê o clientDataJSON como JSON: um objeto em UTF-8 com `type`, `challenge`
 * e `origin` em texto e, se houver, `crossOrigin` booleano. Chaves a mais são
 * ignoradas.
 * @param {Uint8Array|ArrayBuffer} dados
 * @returns {{type: string, challenge: string, origin: string, crossOrigin: boolean}}
 * @throws {ErroDeAssinatura}
 */
export function lerCliente(dados) {
  const bytes = comoBytes(dados);
  if (!bytes) throw new ErroDeAssinatura('cliente', 'O clientDataJSON não são bytes.');
  let cliente;
  try {
    cliente = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new ErroDeAssinatura('cliente', 'O clientDataJSON não é um JSON em UTF-8.');
  }
  const certo = typeof cliente === 'object' && cliente !== null && !Array.isArray(cliente)
    && typeof cliente.type === 'string' && typeof cliente.challenge === 'string' && typeof cliente.origin === 'string'
    && (cliente.crossOrigin === undefined || typeof cliente.crossOrigin === 'boolean');
  if (!certo) throw new ErroDeAssinatura('cliente', 'O clientDataJSON não tem type, challenge e origin em texto.');
  return { type: cliente.type, challenge: cliente.challenge, origin: cliente.origin, crossOrigin: cliente.crossOrigin === true };
}

/**
 * Lê um INTEGER do DER de r ou s: mínimo, positivo, não zero e de até 32
 * bytes de valor (33 com o zero do sinal).
 * @returns {{valor: Uint8Array, fim: number}} o valor completado à esquerda até 32 bytes
 */
function lerInteiro(der, posicao) {
  if (posicao + 2 > der.length) throw new ErroDeAssinatura('der', 'O DER acaba antes de um inteiro.');
  if (der[posicao] !== 0x02) throw new ErroDeAssinatura('der', 'Um inteiro do DER tem a tag errada.');
  const tamanho = der[posicao + 1];
  const inicio = posicao + 2;
  const fim = inicio + tamanho;
  if (tamanho < 1 || tamanho > 33 || fim > der.length) throw new ErroDeAssinatura('der', 'Um inteiro do DER tem o tamanho errado.');
  const corpo = der.subarray(inicio, fim);
  if (corpo[0] & 0x80) throw new ErroDeAssinatura('der', 'Um inteiro do DER é negativo.');
  if (corpo[0] === 0 && corpo.length > 1 && !(corpo[1] & 0x80)) throw new ErroDeAssinatura('der', 'Um inteiro do DER tem um zero a mais.');
  const valor = corpo[0] === 0 ? corpo.subarray(1) : corpo;
  if (valor.length === 0) throw new ErroDeAssinatura('der', 'Um inteiro do DER é zero.');
  if (valor.length > 32) throw new ErroDeAssinatura('der', 'Um inteiro do DER passa de 32 bytes.');
  const completo = new Uint8Array(32);
  completo.set(valor, 32 - valor.length);
  return { valor: completo, fim };
}

/**
 * Passa a assinatura ECDSA P-256 de DER (o que o navegador entrega) para a
 * r‖s de 64 bytes (o que o WebCrypto confere): SEQUENCE { INTEGER r, INTEGER
 * s }, com o comprimento na forma curta e nada depois de s.
 * @param {Uint8Array|ArrayBuffer} dados
 * @returns {Uint8Array} 64 bytes
 * @throws {ErroDeAssinatura}
 */
export function derParaBruta(dados) {
  const der = comoBytes(dados);
  if (!der || der.length < 2) throw new ErroDeAssinatura('der', 'A assinatura não é um DER.');
  if (der[0] !== 0x30) throw new ErroDeAssinatura('der', 'A assinatura não começa por uma sequência.');
  if (der[1] & 0x80 || der[1] !== der.length - 2) throw new ErroDeAssinatura('der', 'A sequência do DER tem o tamanho errado.');
  const r = lerInteiro(der, 2);
  const s = lerInteiro(der, r.fim);
  if (s.fim !== der.length) throw new ErroDeAssinatura('der', 'O DER tem sobra depois de s.');
  const bruta = new Uint8Array(64);
  bruta.set(r.valor, 0);
  bruta.set(s.valor, 32);
  return bruta;
}

/**
 * A chave pública de uma SPKI de P-256 (base64url ou bytes), só na forma de
 * 91 bytes com o ponto descomprimido; null para qualquer outra coisa.
 * @returns {Promise<CryptoKey|null>}
 */
async function importarSpki(chave) {
  const bytes = typeof chave === 'string' ? lerBase64Url(chave) : comoBytes(chave);
  if (!bytes || bytes.length !== TAMANHO_DA_SPKI || !iguais(bytes.subarray(0, CABECA_DA_SPKI.length), CABECA_DA_SPKI)) return null;
  try {
    return await crypto.subtle.importKey('spki', bytes, P256, false, ['verify']);
  } catch {
    return null;
  }
}

/** Lança TypeError se o desafio esperado não é de 32 bytes: um defeito de quem chama. */
function exigirDesafio(esperado) {
  if (!(esperado instanceof Uint8Array) || esperado.length !== 32) throw new TypeError('O desafio esperado são os 32 bytes de `desafio()`.');
}

/**
 * Confere uma assinatura de passkey: `{tipo, credencial, autenticador,
 * cliente, assinatura (DER), junto?}`, tudo em base64url. `junto` é de quem
 * chama, que monta com ele os itens do desafio.
 * @param {object} opcoes
 * @param {unknown} opcoes.ass a assinatura, como veio no documento
 * @param {string|Uint8Array|ArrayBuffer} opcoes.chave a SPKI da passkey (base64url ou bytes)
 * @param {Uint8Array} opcoes.desafio o desafio esperado, de `desafio()`
 * @param {string} opcoes.rpId o rpId do app (raiz.rpId)
 * @param {string} opcoes.origem a origem do app (raiz.origem)
 * @returns {Promise<string|null>} null quando vale; senão, um dos MOTIVOS
 * @throws {TypeError} se o desafio, o rpId ou a origem de quem chama estão malformados
 */
export async function conferirPasskey({ ass, chave, desafio: esperado, rpId, origem } = {}) {
  exigirDesafio(esperado);
  if (typeof rpId !== 'string' || rpId === '') throw new TypeError('O rpId é o domínio do app.');
  if (typeof origem !== 'string' || origem === '') throw new TypeError('A origem é a do app, como https://angelointj.github.io.');

  if (typeof ass !== 'object' || ass === null || typeof ass.tipo !== 'string' || ass.tipo === '') return 'malformada';
  const credencial = lerBase64Url(ass.credencial, LIMITES.credencialMaxima);
  const dadosDoAutenticador = lerBase64Url(ass.autenticador, LIMITES.autenticador);
  const dadosDoCliente = lerBase64Url(ass.cliente, LIMITES.cliente);
  const der = lerBase64Url(ass.assinatura, LIMITES.assinatura);
  if (!credencial || ass.credencial.length < LIMITES.credencialMinima || !dadosDoAutenticador || !dadosDoCliente || !der) return 'malformada';

  let autenticador;
  let cliente;
  try {
    autenticador = lerAutenticador(dadosDoAutenticador);
    cliente = lerCliente(dadosDoCliente);
  } catch (erro) {
    if (erro instanceof ErroDeAssinatura) return erro.motivo;
    throw erro;
  }
  if (cliente.type !== 'webauthn.get') return 'tipo-do-cliente';
  if (cliente.challenge !== paraBase64Url(esperado)) return 'desafio';
  if (cliente.origin !== origem) return 'origem';
  if (cliente.crossOrigin) return 'cross-origin';
  if (!iguais(autenticador.rpIdHash, await sha256(new TextEncoder().encode(rpId)))) return 'rp-id';
  if (!autenticador.up) return 'sem-up';
  if (!autenticador.uv) return 'sem-uv';
  if (autenticador.bs && !autenticador.be) return 'bandeiras';

  let bruta;
  try {
    bruta = derParaBruta(der);
  } catch {
    return 'der';
  }
  const publica = await importarSpki(chave);
  if (!publica) return 'chave';
  const assinado = new Uint8Array(dadosDoAutenticador.length + 32);
  assinado.set(dadosDoAutenticador, 0);
  assinado.set(await sha256(dadosDoCliente), dadosDoAutenticador.length);
  return await crypto.subtle.verify(ES256, publica, bruta, assinado) ? null : 'assinatura';
}

/**
 * Confere uma assinatura de chave de software: `{tipo, chave: 'convite' |
 * 'servico' | 'recuperacao', assinatura}`, com a r‖s de 64 bytes em
 * base64url, feita sobre os bytes do desafio.
 * @param {object} opcoes
 * @param {unknown} opcoes.ass a assinatura, como veio no documento
 * @param {string|Uint8Array|ArrayBuffer} opcoes.chave a SPKI da chave (base64url ou bytes)
 * @param {Uint8Array} opcoes.desafio o desafio esperado, de `desafio()`
 * @returns {Promise<boolean>}
 * @throws {TypeError} se o desafio de quem chama está malformado
 */
export async function conferirChave({ ass, chave, desafio: esperado } = {}) {
  exigirDesafio(esperado);
  if (typeof ass !== 'object' || ass === null || typeof ass.tipo !== 'string' || ass.tipo === '' || !PAPEIS_DE_CHAVE.has(ass.chave)) return false;
  const bruta = lerBase64Url(ass.assinatura, 86);
  if (!bruta || bruta.length !== 64) return false;
  const publica = await importarSpki(chave);
  if (!publica) return false;
  return crypto.subtle.verify(ES256, publica, bruta, esperado);
}
