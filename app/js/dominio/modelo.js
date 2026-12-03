/**
 * modelo.js — a semana modelo: quem ela põe em cada dia. Quem a usa é a
 * proposta do mês (propostas.propostaDoModelo), que pula quem está ausente; a
 * escala aceita nunca é preenchida direto pelo modelo.
 *
 * O modelo é uma semana: para cada dia da semana, uma pessoa (ou ninguém).
 * Ele se repete de dois jeitos (docs/PLANO.md §3):
 *
 *   - igual: toda semana é a semana modelo;
 *   - girando: a cada semana, cada pessoa do modelo passa para a próxima da
 *     ordem do rodízio (A vira B, B vira C, C vira A). A semana da âncora usa
 *     o modelo como está; a semana k depois dela gira k posições, e antes
 *     dela gira para trás.
 *
 * Com seg A, ter B, qua C, qui A, sex B, sáb C, dom C girando, cada um fica
 * com o fim de semana a cada três semanas; o rodízio diário contínuo e o
 * semanal saem do mesmo mecanismo.
 *
 * A semana começa no `primeiroDia` (segunda, por padrão). Começando no
 * domingo, o sábado e o domingo do mesmo fim de semana caem em semanas
 * diferentes e, girando, ficam com pessoas diferentes; o teste registra isso.
 *
 * Quem não está na ordem (removido do revezamento) não é escalado: o dia fica
 * sem ninguém.
 */
import { diaDaSemana, diasEntre, inicioDaSemana } from './datas.js';

/**
 * Quem o modelo põe num dia.
 * @param {{semana: Array<string|null>, girar: boolean, ancora: string}} modelo
 *   `semana` indexada como Date.getDay(): 0 = domingo
 * @param {string[]} ordem os ids das pessoas ativas, na ordem do rodízio
 * @param {string} chave o dia
 * @param {0|1} [primeiroDia]
 * @returns {string|null}
 */
export function pessoaPeloModelo(modelo, ordem, chave, primeiroDia = 1) {
  const base = modelo.semana[diaDaSemana(chave)] ?? null;
  const posicao = base === null ? -1 : ordem.indexOf(base);
  if (posicao < 0) return null;
  if (!modelo.girar) return base;
  const semanas = diasEntre(inicioDaSemana(modelo.ancora, primeiroDia), inicioDaSemana(chave, primeiroDia)) / 7;
  const total = ordem.length;
  return ordem[(((posicao + semanas) % total) + total) % total];
}
