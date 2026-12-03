/**
 * modelo.js — a semana modelo que preenche a escala.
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
import { diaDaSemana, diasEntre, inicioDaSemana, somarDias } from './datas.js';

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

/**
 * O que o modelo mudaria num intervalo: só os dias em que a pessoa muda, em
 * ordem de data. É o que a tela mostra antes de aplicar.
 * @param {object} documento
 * @param {object} modelo
 * @param {string[]} ordem
 * @param {string} inicio primeiro dia, inclusive
 * @param {string} fim último dia, inclusive
 * @param {0|1} [primeiroDia]
 * @returns {Array<{chave: string, antes: string|null, depois: string|null}>}
 */
export function previaDoModelo(documento, modelo, ordem, inicio, fim, primeiroDia = 1) {
  const mudancas = [];
  for (let chave = inicio; chave <= fim; chave = somarDias(chave, 1)) {
    const antes = documento.dias[chave]?.p ?? null;
    const depois = pessoaPeloModelo(modelo, ordem, chave, primeiroDia);
    if (antes !== depois) mudancas.push({ chave, antes, depois });
  }
  return mudancas;
}

/**
 * Aplica o modelo num intervalo. Grava só os dias que mudam, com o carimbo; os
 * outros ficam como estavam, carimbo inclusive (a mesclagem depende disso).
 * @param {object} documento
 * @param {object} modelo
 * @param {string[]} ordem
 * @param {string} inicio
 * @param {string} fim
 * @param {{t: number, por: string}} carimbo
 * @param {0|1} [primeiroDia]
 * @returns {object} documento novo
 */
export function aplicarModelo(documento, modelo, ordem, inicio, fim, carimbo, primeiroDia = 1) {
  const dias = { ...documento.dias };
  for (const { chave, depois } of previaDoModelo(documento, modelo, ordem, inicio, fim, primeiroDia)) {
    dias[chave] = { p: depois, t: carimbo.t, por: carimbo.por };
  }
  return { ...documento, dias };
}
