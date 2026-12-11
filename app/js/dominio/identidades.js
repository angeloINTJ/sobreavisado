/**
 * identidades.js — quem usa o aparelho de cada convite (a licença), que quem
 * convida muda depois de emitido (decisão do dono do projeto, 2026-12-10).
 *
 * AS TRÊS IDENTIDADES
 * -------------------
 * O convite diz quem usa o aparelho que entra por ele:
 *   - uma pessoa da escala: o aparelho fica travado nela;
 *   - "Ninguém em especial" (`ninguem`): um usuário fora da escala, travado sem
 *     pessoa, que não passa a ninguém da escala nem das outras equipes;
 *   - "Qualquer pessoa": quem usa o aparelho escolhe o próprio nome nele.
 * Só o convite muda isso: um convite novo, ou a mudança na lista de convites
 * emitidos. O modo administrador não solta a trava (ui/permissoes.js).
 *
 * ONDE MORA
 * ---------
 * A identidade de agora de uma licença vem da escala principal dela, onde a
 * pessoa existe: o registro em `identidades[idDoConvite] = {pessoa, ninguem}`
 * (escala.js, formato 10), quando quem convidou a mudou; sem registro, a do
 * registro do convite, que a emissão e o uso gravam a partir do link (a pessoa,
 * ou o `ninguem`). O registro é edição, e não decisão, e a mesclagem fica com
 * o de carimbo maior (mesclagem.js). Ele mora fora de `convites`, onde o
 * estado vence o carimbo, e fora de `acessos`, para a mudança de pessoa num
 * aparelho e a de acesso noutro não disputarem um carimbo só.
 *
 * O QUE O APARELHO DO CONVIDADO FAZ
 * ---------------------------------
 * A cada rodada, em cada equipe da licença, ele aplica euQueVale
 * (equipes.js, ajustarIdentidades): a principal fica na pessoa; a extra, na
 * pessoa que corresponde a ela lá (dominio/vinculos.js). Sem essa pessoa (ela
 * saiu da escala, ou não está na outra equipe), o aparelho fica sem pessoa e
 * travado: a falha é fechada, e não deixa escolher outro nome.
 *
 * QUEM GARANTE
 * ------------
 * A trava é regra das telas, como o acesso e o aceite (docs/PLANO.md §9): quem
 * tem a chave da escala grava o arquivo inteiro, inclusive este registro.
 *
 * Domínio puro: nada aqui lê relógio, rede ou armazém.
 */
import { ehRegistroDeExtra } from './acessos.js';
import { ehId } from './escala.js';

/** O registro do convite no documento, ou null. */
function registroDoConvite(documento, conviteId) {
  return ehId(conviteId) && documento?.convites && Object.hasOwn(documento.convites, conviteId) ? documento.convites[conviteId] : null;
}

/**
 * A identidade registrada no documento para o convite, ou null sem registro.
 * @param {object} documento
 * @param {unknown} conviteId
 * @returns {{pessoa: string|null, ninguem: boolean}|null}
 */
export function identidadeRegistrada(documento, conviteId) {
  if (!ehId(conviteId) || !documento?.identidades || !Object.hasOwn(documento.identidades, conviteId)) return null;
  const { pessoa, ninguem } = documento.identidades[conviteId];
  return { pessoa, ninguem };
}

/**
 * Diz se o documento é a escala principal da licença: a que tem o registro do
 * convite sem a marca de extra (dominio/acessos.js). O Super administrador não
 * tem principal: ele não fica preso a ninguém.
 * @param {object} documento
 * @param {unknown} conviteId
 * @returns {boolean}
 */
export function ehPrincipalDaLicenca(documento, conviteId) {
  const convite = registroDoConvite(documento, conviteId);
  return Boolean(convite && !convite.superAdmin && !ehRegistroDeExtra(convite));
}

/**
 * A identidade de agora de uma licença (veja ONDE MORA), lida da escala
 * principal dela: a registrada; sem registro, a do convite emitido.
 * @param {object} documentoPrincipal
 * @param {unknown} conviteId
 * @returns {{pessoa: string|null, ninguem: boolean}|null} null para o convite que não está na escala e para o de Super
 *   administrador
 */
export function identidadeDaLicenca(documentoPrincipal, conviteId) {
  const convite = registroDoConvite(documentoPrincipal, conviteId);
  if (!convite || convite.superAdmin) return null;
  return identidadeRegistrada(documentoPrincipal, conviteId)
    ?? { pessoa: convite.pessoa ?? null, ninguem: convite.pessoa ? false : convite.ninguem === true };
}

/**
 * Grava quem usa o aparelho de um convite, na escala principal dele. A mesma
 * identidade de antes devolve o mesmo documento: um registro carimbado sem ter
 * mudado venceria, na mesclagem, a mudança de verdade feita em outro aparelho.
 * Comparar com a identidade de agora, e não só com o registro, evita gravar o
 * que o convite emitido já diz.
 * @param {object} documento
 * @param {string} conviteId
 * @param {{pessoa: string|null, ninguem: boolean}} identidade
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 * @throws {TypeError} se o id não é de convite, se a pessoa não é id nem null, se `ninguem` não é booleano, ou se vem
 *   uma pessoa com o ninguém
 */
export function definirIdentidade(documento, conviteId, { pessoa, ninguem } = {}, carimbo) {
  if (!ehId(conviteId)) throw new TypeError(`Id de convite inválido: ${String(conviteId)}`);
  if (pessoa !== null && !ehId(pessoa)) throw new TypeError(`Pessoa inválida: ${String(pessoa)}`);
  if (typeof ninguem !== 'boolean') throw new TypeError('O "ninguém em especial" é booleano.');
  if (pessoa !== null && ninguem) throw new TypeError('Uma pessoa e o "ninguém em especial" não valem juntos.');
  const agora = identidadeDaLicenca(documento, conviteId) ?? identidadeRegistrada(documento, conviteId);
  if (agora && agora.pessoa === pessoa && agora.ninguem === ninguem) return documento;
  return {
    ...documento,
    identidades: { ...documento.identidades, [conviteId]: { pessoa, ninguem, t: carimbo.t, por: carimbo.por } },
  };
}

/**
 * Quem usa o aparelho do convidado numa equipe da licença, e se ele fica
 * travado (veja O QUE O APARELHO DO CONVIDADO FAZ).
 * @param {object} situacao
 * @param {{pessoa: string|null, ninguem: boolean}|null} situacao.identidade a de agora (identidadeDaLicenca), ou null
 *   sem regra (o Super administrador, a licença que este aparelho não lê)
 * @param {boolean} situacao.principal se a equipe é a principal da licença
 * @param {boolean} [situacao.pessoaAtiva] na principal: se a pessoa da identidade está na escala
 * @param {string|null} [situacao.correspondente] na extra: a pessoa de lá que corresponde à da identidade
 * @param {boolean} [situacao.consulta] se a equipe é só de consulta neste aparelho
 * @param {{eu: string|null, travado: boolean}} situacao.atual quem usa o aparelho na equipe agora
 * @returns {{eu: string|null, travado: boolean}|null} null quando não há regra: fica como está
 */
export function euQueVale({ identidade, principal, pessoaAtiva = false, correspondente = null, consulta = false, atual }) {
  if (!identidade) return null;
  if (identidade.ninguem) return { eu: null, travado: true };
  if (identidade.pessoa !== null) {
    if (principal) return { eu: pessoaAtiva ? identidade.pessoa : null, travado: true };
    return { eu: correspondente ?? null, travado: true };
  }
  // Qualquer pessoa: destrava e mantém quem já está; na extra só de consulta, ninguém, como na entrada.
  if (!principal && consulta) return { eu: null, travado: true };
  return { eu: atual.eu, travado: false };
}
