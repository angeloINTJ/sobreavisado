/**
 * hora.js — alteração do horário de passagem com aprovação de todos do
 * revezamento (e override direto para o administrador).
 *
 * Enquanto uma proposta de horário está pendente, vale `ajustes.horaPassagem`
 * atual. Quando todas as pessoas em `ordemDoRodizio(documento)` aceitam a
 * proposta (ou quando o admin define diretamente), a hora passa a valer.
 *
 * Cada aceite guarda `horaPassagem` e `tProposta` (o carimbo `t` da proposta
 * aceita), para que um aceite de uma proposta antiga não conte numa proposta
 * nova que por acaso escolha o mesmo horário.
 */
import { ehHora } from './datas.js';
import { ajustesDe, ehId, ordemDoRodizio } from './escala.js';

function aceiteValido(documento, pessoa, proposta) {
  if (!proposta || !Object.hasOwn(documento.aceitesHora, pessoa)) return false;
  const aceite = documento.aceitesHora[pessoa];
  return aceite.horaPassagem === proposta.horaPassagem && aceite.tProposta === proposta.t;
}

/**
 * Resume o estado da proposta de horário de passagem.
 * @param {object} documento
 * @param {string|null} [eu]
 * @returns {{
 *   pendente: boolean,
 *   proposta: object|null,
 *   faltando: string[],
 *   aceitos: string[],
 *   euAceitei: boolean,
 *   pronta: boolean,
 * }}
 */
export function situacaoDaHora(documento, eu = null) {
  const proposta = documento.propostaHora;
  if (!proposta || proposta.estado !== 'pendente') {
    return { pendente: false, proposta: null, faltando: [], aceitos: [], euAceitei: false, pronta: false };
  }
  const rodizio = ordemDoRodizio(documento);
  const aceitos = rodizio.filter((id) => aceiteValido(documento, id, proposta));
  const faltando = rodizio.filter((id) => !aceiteValido(documento, id, proposta));
  const euAceitei = Boolean(eu && aceiteValido(documento, eu, proposta));
  return {
    pendente: true,
    proposta,
    faltando,
    aceitos,
    euAceitei,
    pronta: faltando.length === 0,
  };
}

/**
 * Cria uma nova proposta de alteração da hora de passagem, já contando o
 * aceite do autor.
 * @param {object} documento
 * @param {string} autor
 * @param {string} horaPassagem
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, motivo: string|null}}
 */
export function proporHoraPassagem(documento, autor, horaPassagem, carimbo) {
  const recusa = (motivo) => ({ documento, motivo });
  if (!ehHora(horaPassagem)) return recusa('Escolha um horário válido.');
  if (!ehId(autor) || !ordemDoRodizio(documento).includes(autor)) {
    return recusa('Escolha quem usa este aparelho no revezamento.');
  }
  const atual = ajustesDe(documento).horaPassagem;
  const pendente = documento.propostaHora?.estado === 'pendente' ? documento.propostaHora : null;
  if (atual === horaPassagem && !pendente) return { documento, motivo: null };
  if (pendente && pendente.horaPassagem === horaPassagem) return { documento, motivo: null };

  const propostaHora = {
    autor,
    horaPassagem,
    estado: 'pendente',
    t: carimbo.t,
    por: carimbo.por,
  };
  const aceitesHora = {
    ...documento.aceitesHora,
    [autor]: {
      horaPassagem,
      tProposta: carimbo.t,
      t: carimbo.t,
      por: carimbo.por,
    },
  };
  return { documento: { ...documento, propostaHora, aceitesHora }, motivo: null };
}

/**
 * Registra o aceite de uma pessoa para a proposta de horário pendente.
 * @param {object} documento
 * @param {string} pessoa
 * @param {{t: number, por: string}} carimbo
 * @returns {{documento: object, motivo: string|null}}
 */
export function aprovarHoraPassagem(documento, pessoa, carimbo) {
  const recusa = (motivo) => ({ documento, motivo });
  const proposta = documento.propostaHora;
  if (!proposta || proposta.estado !== 'pendente') {
    return recusa('Nenhuma mudança de horário pendente.');
  }
  if (!ehId(pessoa) || !ordemDoRodizio(documento).includes(pessoa)) {
    return recusa('Só quem está no revezamento pode aprovar.');
  }
  if (aceiteValido(documento, pessoa, proposta)) return { documento, motivo: null };

  const aceitesHora = {
    ...documento.aceitesHora,
    [pessoa]: {
      horaPassagem: proposta.horaPassagem,
      tProposta: proposta.t,
      t: carimbo.t,
      por: carimbo.por,
    },
  };
  return { documento: { ...documento, aceitesHora }, motivo: null };
}

/**
 * Descarta a proposta de horário pendente, se houver.
 * @param {object} documento
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 */
export function descartarPropostaHora(documento, carimbo) {
  const proposta = documento.propostaHora;
  if (!proposta || proposta.estado !== 'pendente') return documento;
  return {
    ...documento,
    propostaHora: { ...proposta, estado: 'descartada', t: carimbo.t, por: carimbo.por },
  };
}

/**
 * Efetiva a proposta de horário se todos do revezamento já aceitaram.
 * Caso contrário, devolve o mesmo documento.
 * @param {object} documento
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 */
export function efetivarHoraPassagem(documento, carimbo) {
  const situacao = situacaoDaHora(documento);
  if (!situacao.pendente || !situacao.pronta) return documento;
  const atual = ajustesDe(documento);
  return {
    ...documento,
    ajustes: {
      horaPassagem: situacao.proposta.horaPassagem,
      primeiroDia: atual.primeiroDia,
      t: carimbo.t,
      por: carimbo.por,
    },
    propostaHora: {
      ...situacao.proposta,
      estado: 'efetiva',
      t: carimbo.t,
      por: carimbo.por,
    },
  };
}

/**
 * Define o horário de passagem diretamente (uso exclusivo do modo admin),
 * descartando qualquer proposta de horário pendente.
 * @param {object} documento
 * @param {string} horaPassagem
 * @param {{t: number, por: string}} carimbo
 * @returns {object}
 */
export function definirHoraComoAdmin(documento, horaPassagem, carimbo) {
  if (!ehHora(horaPassagem)) throw new TypeError(`Hora inválida: ${horaPassagem}`);
  const atual = ajustesDe(documento);
  const pendente = documento.propostaHora?.estado === 'pendente' ? documento.propostaHora : null;
  if (atual.horaPassagem === horaPassagem && !pendente) return documento;

  return {
    ...documento,
    ajustes: {
      horaPassagem,
      primeiroDia: atual.primeiroDia,
      t: carimbo.t,
      por: carimbo.por,
    },
    propostaHora: pendente
      ? { ...pendente, estado: 'descartada', t: carimbo.t, por: carimbo.por }
      : documento.propostaHora,
  };
}
