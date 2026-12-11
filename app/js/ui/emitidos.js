/**
 * emitidos.js — o que a lista "Convites emitidos" (telas/conexao.js) escreve
 * em cada item. Só lê e calcula.
 *
 * A lista fica retraída: o item fechado mostra só a descrição que quem
 * convidou escreveu para lembrar a quem o mandou (formato 9, escala.js). Sem
 * descrição, ele mostra o título do convite e a data em que foi criado: só o
 * título deixaria iguais dois convites mandados à mesma pessoa, e a lista
 * serve justamente para distingui-los.
 *
 * A folha "Editar descrição" decide ao salvar (decisaoDaDescricao) olhando as
 * descrições de agora em todas as escalas do convite, e não só na da lista:
 * depois de uma falha no meio, a nova tentativa grava na equipe que ficou sem.
 *
 * O título do convite é o de quem usa o aparelho dele agora (formato 10,
 * dominio/identidades.js), lido da escala principal da licença, onde a pessoa
 * existe; sem ela neste aparelho, o do registro do convite.
 */
import { nomeDe } from '../dominio/escala.js';
import { dataHoraCurta } from '../dominio/textos.js';
import { semMarcaDaExtra } from './acesso.js';

/** O nome de quem usa o aparelho de um convite sem pessoa da escala. */
export const NINGUEM_EM_ESPECIAL = 'Ninguém em especial';

/**
 * O valor do "Ninguém em especial" num seletor de pessoas: o `*` não cabe num
 * id (escala.js, ehId), e por isso ele nunca é o de uma pessoa.
 */
export const VALOR_DO_NINGUEM = '*ninguem';

/**
 * O título de um convite emitido: "Super administrador"; quem usa o aparelho
 * dele agora, quando a escala principal da licença está neste aparelho
 * (`licenca`); senão, a pessoa ou o nome gravados no registro, sem a marca que
 * o registro de uma equipe extra leva.
 * @param {object} documento a escala da equipe da lista
 * @param {{superAdmin: boolean, pessoa: string|null, nome: string, ninguem?: boolean}} item
 * @param {{identidade: {pessoa: string|null, ninguem: boolean}|null, documento: object}|null} [licenca] a identidade de
 *   agora (identidadeDaLicenca) e a escala principal, onde a pessoa existe
 * @returns {string}
 */
export function tituloDoConvite(documento, item, licenca = null) {
  if (item.superAdmin) return 'Super administrador';
  const identidade = licenca?.identidade;
  if (identidade) {
    if (identidade.ninguem) return NINGUEM_EM_ESPECIAL;
    return identidade.pessoa ? nomeDe(licenca.documento, identidade.pessoa) : 'Convite aberto';
  }
  if (item.pessoa) return nomeDe(documento, item.pessoa);
  if (item.ninguem) return NINGUEM_EM_ESPECIAL;
  return semMarcaDaExtra(item.nome || 'Convite aberto');
}

/**
 * O valor do seletor de quem usa o aparelho do convite para uma identidade:
 * o id da pessoa, VALOR_DO_NINGUEM, ou '' para "Qualquer pessoa".
 * @param {{pessoa: string|null, ninguem: boolean}} identidade
 * @returns {string}
 */
export function escolhaDaIdentidade({ pessoa, ninguem }) {
  if (pessoa) return pessoa;
  return ninguem ? VALOR_DO_NINGUEM : '';
}

/**
 * A identidade de um valor do seletor (o contrário de escolhaDaIdentidade).
 * @param {string} valor
 * @returns {{pessoa: string|null, ninguem: boolean}}
 */
export function identidadeDaEscolha(valor) {
  if (valor === VALOR_DO_NINGUEM) return { pessoa: null, ninguem: true };
  return { pessoa: valor || null, ninguem: false };
}

/**
 * O texto do item fechado: a descrição; sem ela, o título e a data de criação.
 * @param {{descricao: string, titulo: string, criadoEm: number}} item
 * @returns {string}
 */
export function resumoDoConvite({ descricao, titulo, criadoEm }) {
  return descricao !== '' ? descricao : `${titulo} · ${dataHoraCurta(new Date(criadoEm))}`;
}

/**
 * O que a folha "Editar descrição" faz ao salvar:
 *   'igual'  todas as escalas do convite já têm o texto: nada a gravar;
 *   'mudou'  a descrição da equipe da lista mudou noutro aparelho desde que a
 *            folha abriu: salvar a desfaria sem ninguém ver, então não grava;
 *   'gravar' alguma escala ainda não tem o texto. As que já o têm não mudam,
 *            porque definirDescricao devolve o mesmo documento.
 * @param {object} situacao
 * @param {string} situacao.nova o texto da folha, limpo (descricaoLimpa)
 * @param {string} situacao.deAbertura a descrição da equipe da lista quando a folha abriu, ou a que a folha gravou nela
 * @param {string[]} situacao.agora as descrições de agora, a da equipe da lista primeiro
 * @returns {'igual'|'mudou'|'gravar'}
 */
export function decisaoDaDescricao({ nova, deAbertura, agora }) {
  if (agora.every((texto) => texto === nova)) return 'igual';
  if (agora[0] !== deAbertura) return 'mudou';
  return 'gravar';
}
