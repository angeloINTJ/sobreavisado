/**
 * hora.js — faixa de aprovação da hora de passagem e helpers de visualização
 * para equipes em modo somente leitura.
 */
import { ajustesDe, nomeDe } from '../dominio/escala.js';
import {
  aprovarHoraPassagem, definirHoraComoAdmin, descartarPropostaHora, efetivarHoraPassagem, situacaoDaHora,
} from '../dominio/hora.js';
import { listarNomes, primeiroNome } from '../dominio/textos.js';
import { avisar, botao, faixa } from './componentes.js';
import { h } from './dom.js';
import { modoAdmin } from './preferencias.js';

/** Verdadeiro se o aparelho pode editar a equipe ativa (admin sempre pode). */
export function podeEditarEquipe(ctx) {
  return Boolean(modoAdmin() || !ctx.equipes?.ehSomenteLeitura());
}

/** Faixa de aviso quando a equipe ativa está em modo somente leitura. */
export function faixaSomenteLeitura(ctx) {
  if (podeEditarEquipe(ctx)) return null;
  return faixa('Esta equipe está em modo só visualização neste aparelho.', 'neutro');
}

/**
 * Faixa da proposta pendente de alteração da hora de passagem, com botões para
 * aprovar, cancelar ou aplicar direto no modo administrador.
 * @param {object} ctx
 * @returns {Node|null}
 */
export function faixaDaHora(ctx) {
  const { estado } = ctx;
  const documento = estado.documento;
  const eu = estado.aparelho.eu;
  const situacao = situacaoDaHora(documento, eu);
  if (!situacao.pendente) return null;

  const { proposta, faltando } = situacao;
  const atual = ajustesDe(documento).horaPassagem;
  const autorNome = primeiroNome(nomeDe(documento, proposta.autor));
  const quemFalta = listarNomes(faltando.map((id) => primeiroNome(nomeDe(documento, id))));
  const resumo = `${autorNome} propôs mudar a passagem das ${atual} para as ${proposta.horaPassagem}.`;
  const pendencia = faltando.length > 0
    ? ` Falta ${quemFalta} aprovar.`
    : ' Todos já aprovaram.';

  const acoes = [];
  if (podeEditarEquipe(ctx)) {
    if (eu && faltando.includes(eu)) {
      acoes.push(botao({
        rotulo: 'Aprovar horário',
        peso: 'primario',
        aoClicar: async () => {
          await estado.editar((doc, carimbo) => {
            const { documento: comAceite } = aprovarHoraPassagem(doc, eu, carimbo);
            return efetivarHoraPassagem(comAceite, { t: carimbo.t + 1, por: carimbo.por });
          });
          avisar('Mudança de horário aprovada.');
        },
      }));
    }
    if (modoAdmin()) {
      acoes.push(botao({
        rotulo: 'Aplicar agora (admin)',
        peso: 'secundario',
        aoClicar: async () => {
          await estado.editar((doc, carimbo) => definirHoraComoAdmin(doc, proposta.horaPassagem, carimbo));
          avisar(`Hora de passagem alterada para ${proposta.horaPassagem}.`);
        },
      }));
      acoes.push(botao({
        rotulo: 'Descartar',
        peso: 'discreto',
        aoClicar: async () => {
          await estado.editar((doc, carimbo) => descartarPropostaHora(doc, carimbo));
          avisar('Proposta de horário descartada.');
        },
      }));
    } else if (eu === proposta.autor) {
      acoes.push(botao({
        rotulo: 'Cancelar mudança',
        peso: 'discreto',
        aoClicar: async () => {
          await estado.editar((doc, carimbo) => descartarPropostaHora(doc, carimbo));
          avisar('Proposta de horário cancelada.');
        },
      }));
    }
  }

  return faixa(h('div', { class: 'pilha-curta' },
    h('p', {}, `${resumo}${pendencia}`),
    acoes.length > 0 && h('div', { class: 'acoes' }, acoes),
  ), 'alerta');
}
