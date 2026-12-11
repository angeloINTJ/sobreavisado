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
 *
 * QUEM USA ESTE APARELHO
 * ----------------------
 * Marcar ausência, montar e aceitar a proposta do mês são ações da própria
 * pessoa, e a pessoa é quem usa o aparelho (Ajustes; só neste aparelho).
 * Quem saiu do revezamento conta como ninguém. Sem saber quem é, a tela que
 * precisa pergunta ali mesmo, com o mesmo campo de Ajustes.
 *
 * O convite pode travar quem usa o aparelho (formato 10, dominio/identidades.js):
 * numa pessoa, ou sem pessoa da escala. Travado, nenhuma tela pergunta: a que
 * precisaria diz por que não há escolha (textoDaTrava), e a trava só muda pelo
 * convite, nunca pelo modo administrador.
 */
import { LIMITE_DA_FOTO, nomeDe, pessoasAtivas } from '../dominio/escala.js';
import { linkDoWhatsApp } from '../dominio/contatos.js';
import { iniciais } from '../dominio/textos.js';
import { avisar, campo } from './componentes.js';
import { h } from './dom.js';
import { NINGUEM_EM_ESPECIAL } from './emitidos.js';
import { podeEscolherUsuario, travaDeQuemUsa } from './permissoes.js';

/** Lado da foto guardada, em px. */
const LADO_DA_FOTO = 256;
const QUALIDADE = 0.82;

/**
 * O avatar de uma pessoa.
 * @param {{nome: string, foto: string|null}|null} pessoa null = ninguém
 * @param {24|32|40|64|96|128} [tamanho]
 * @returns {HTMLElement} decorativo (aria-hidden): quem o usa diz o nome em texto
 */
export function avatar(pessoa, tamanho = 40) {
  const classe = `avatar avatar-${tamanho}`;
  if (!pessoa) return h('span', { class: `${classe} avatar-ninguem`, 'aria-hidden': 'true' });
  if (pessoa.foto) {
    return h('span', { class: classe, 'aria-hidden': 'true' }, h('img', { src: pessoa.foto, alt: '', decoding: 'async', draggable: 'false' }));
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

/**
 * A pessoa que usa este aparelho (Ajustes), se ela ainda está no revezamento.
 * Quem saiu do revezamento conta como "ninguém": não marca ausência nem
 * aceita proposta.
 * @param {{documento: object, aparelho: {eu: string|null}}} estado
 * @returns {{id: string, nome: string, foto: string|null}|null}
 */
export function pessoaDoAparelho(estado) {
  const { eu } = estado.aparelho;
  return pessoasAtivas(estado.documento).find((pessoa) => pessoa.id === eu) ?? null;
}

/**
 * O seletor de "quem usa este aparelho", para a tela que precisa saber quem é
 * a pessoa e ainda não sabe (o mesmo campo de Ajustes). Escolher guarda a
 * escolha e redesenha a tela (estado.definirEu avisa as telas), com as ações
 * da pessoa no lugar do seletor.
 *
 * O redesenho tira o seletor do ar, e com ele o foco: sem um passo a mais ele
 * cairia no <body>. Vai para o que `foco` achar na tela nova, ou para o título.
 * @param {object} ctx o contexto do app
 * @param {{id: string, explicacao: string, foco?: () => (HTMLElement|null)}} opcoes
 *   `id` é o do campo; `explicacao`, a frase que diz por que a tela pergunta
 * @returns {HTMLElement}
 */
export function seletorDeQuemUsa(ctx, { id, explicacao, foco }) {
  if (!podeEscolherUsuario(ctx)) {
    // Travado sem pessoa: a tela diz por quê, em vez de pedir uma escolha que não pode haver.
    const trava = travaDeQuemUsa(ctx);
    return trava && trava !== 'pessoa' ? h('p', { class: 'corpo-texto' }, textoDaTrava(trava).porque) : null;
  }
  const { estado } = ctx;
  const escolha = h('select', {
    name: 'eu',
    onchange: async () => {
      if (!escolha.value) return;
      // A trava pode chegar com a folha aberta, que a sincronia não redesenha: só o convite muda quem usa o aparelho.
      if (!podeEscolherUsuario(ctx)) {
        avisar('O convite deste aparelho passou a travar quem o usa. Para mudar, peça a quem convidou você.');
        return;
      }
      await estado.definirEu(escolha.value);
      (foco?.() ?? document.querySelector('h1'))?.focus();
      avisar(`Este aparelho é de ${nomeDe(estado.documento, escolha.value)} agora. Para mudar, abra Ajustes.`);
    },
  },
  h('option', { value: '' }, 'Escolha uma pessoa'),
  pessoasAtivas(estado.documento).map((pessoa) => h('option', { value: pessoa.id }, pessoa.nome)));
  return h('div', { class: 'formulario' },
    h('p', { class: 'corpo-texto' }, explicacao),
    campo({ id, rotulo: 'Quem usa este aparelho', controle: escolha, ajuda: 'Só neste aparelho. Dá para mudar depois em Ajustes.' }));
}

/**
 * O que a tela diz de quem usa o aparelho travado pelo convite
 * (permissoes.js, travaDeQuemUsa): `quem`, o que ela mostra no lugar do
 * campo, e `porque`, por que ele não muda ali. Nenhuma frase fala do modo
 * administrador, que não solta a trava.
 * @param {null|'pessoa'|'ninguem'|'consulta'|'fora'} trava
 * @param {string} [nome] o de quem usa o aparelho, na trava numa pessoa
 * @returns {{quem: string, porque: string}|null} null sem trava
 */
export function textoDaTrava(trava, nome = '') {
  const pedir = 'Para mudar, peça a quem convidou você.';
  switch (trava) {
    case 'pessoa': return { quem: nome, porque: `Validado pelo convite pessoal. ${pedir}` };
    case 'ninguem': return { quem: NINGUEM_EM_ESPECIAL, porque: `O convite deste aparelho não o liga a ninguém da escala. ${pedir}` };
    case 'consulta': return { quem: 'Ninguém desta escala', porque: `Nesta equipe, o convite deste aparelho é só de consulta, sem pessoa da escala. ${pedir}` };
    case 'fora': return { quem: 'Ninguém desta escala', porque: `A pessoa do convite deste aparelho não está nesta escala. ${pedir}` };
    default: return null;
  }
}
