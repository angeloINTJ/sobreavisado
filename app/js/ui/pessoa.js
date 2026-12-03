/**
 * pessoa.js — a pessoa na tela: o avatar (foto ou iniciais), o link do
 * WhatsApp e a foto que entra no cadastro.
 *
 * O AVATAR
 * --------
 * Círculo (raio-total), com a foto ou, sem ela, as iniciais em tinta-2 sobre
 * superficie-2. "Ninguém" é um círculo vazio de linha tracejada: o dia sem
 * escalado precisa ser visível no calendário, sem cor de alerta, porque nem
 * todo dia sem ninguém é um problema.
 *
 * A FOTO
 * ------
 * Nunca é guardada como veio: passa pelo canvas, recortada no quadrado do
 * centro e reduzida a 256 x 256 em JPEG. Isso tira o EXIF (local e aparelho
 * de quem fotografou) e deixa a escala leve, porque a foto viaja cifrada em
 * toda sincronia.
 *
 * O CONTATO
 * ---------
 * O WhatsApp não deixa outro app ler a foto de perfil. O mais perto é o
 * seletor de contatos do Chrome no Android, que traz nome, número e a foto
 * da agenda do celular, quando ela existe. Fora do Android ele não existe, e
 * o botão não aparece.
 */
import { LIMITE_DA_FOTO } from '../dominio/escala.js';
import { linkDoWhatsApp } from '../dominio/contatos.js';
import { iniciais } from '../dominio/textos.js';
import { h } from './dom.js';

/** Lado da foto guardada, em px. */
const LADO_DA_FOTO = 256;
const QUALIDADE = 0.82;

/**
 * O avatar de uma pessoa.
 * @param {{nome: string, foto: string|null}|null} pessoa null = ninguém
 * @param {24|32|40|64|96} [tamanho]
 * @returns {HTMLElement} decorativo (aria-hidden): quem o usa diz o nome em texto
 */
export function avatar(pessoa, tamanho = 40) {
  const classe = `avatar avatar-${tamanho}`;
  if (!pessoa) return h('span', { class: `${classe} avatar-ninguem`, 'aria-hidden': 'true' });
  if (pessoa.foto) {
    return h('span', { class: classe, 'aria-hidden': 'true' }, h('img', { src: pessoa.foto, alt: '', decoding: 'async' }));
  }
  return h('span', { class: `${classe} avatar-iniciais`, 'aria-hidden': 'true' }, iniciais(pessoa.nome));
}

/**
 * O link da conversa com a pessoa no WhatsApp, ou null sem número.
 * @param {{telefone: string}} pessoa
 * @returns {string|null}
 */
export function linkDaConversa(pessoa) {
  return pessoa?.telefone ? linkDoWhatsApp(pessoa.telefone) : null;
}

/**
 * Lê uma imagem (arquivo escolhido ou foto do contato) e devolve a foto
 * pronta para o cadastro.
 * @param {Blob} imagem
 * @returns {Promise<string>} data:image/jpeg;base64,...
 * @throws {Error} com uma frase que diz o que fazer
 */
export async function fotoDe(imagem) {
  let bitmap;
  try {
    // `from-image` aplica a rotação que o EXIF pedia antes de o EXIF sumir.
    bitmap = await createImageBitmap(imagem, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Não foi possível ler esta imagem. Escolha uma foto em JPEG ou PNG.');
  }
  const lado = Math.min(bitmap.width, bitmap.height);
  const tela = h('canvas', { width: String(LADO_DA_FOTO), height: String(LADO_DA_FOTO) });
  tela.getContext('2d').drawImage(
    bitmap, (bitmap.width - lado) / 2, (bitmap.height - lado) / 2, lado, lado, 0, 0, LADO_DA_FOTO, LADO_DA_FOTO,
  );
  bitmap.close?.();
  const foto = tela.toDataURL('image/jpeg', QUALIDADE);
  if (foto.length > LIMITE_DA_FOTO) throw new Error('A foto ficou grande demais. Escolha outra imagem.');
  return foto;
}

/**
 * Diz se o navegador tem o seletor de contatos (Chrome no Android).
 * @returns {boolean}
 */
export function podeEscolherContato() {
  return 'contacts' in navigator && 'ContactsManager' in window;
}

/**
 * Abre a agenda do celular para escolher um contato.
 * @returns {Promise<{nome: string, telefone: string, foto: Blob|null}|null>} null se a pessoa desistiu
 */
export async function escolherContato() {
  const disponiveis = await navigator.contacts.getProperties();
  const pedidos = ['name', 'tel', ...(disponiveis.includes('icon') ? ['icon'] : [])];
  let escolhidos;
  try {
    escolhidos = await navigator.contacts.select(pedidos, { multiple: false });
  } catch (erro) {
    if (erro?.name === 'AbortError' || erro?.name === 'InvalidStateError') return null;
    throw new Error('Não foi possível abrir a agenda do celular. Preencha o nome e o número à mão.');
  }
  const [contato] = escolhidos ?? [];
  if (!contato) return null;
  return { nome: contato.name?.[0] ?? '', telefone: contato.tel?.[0] ?? '', foto: contato.icon?.[0] ?? null };
}
