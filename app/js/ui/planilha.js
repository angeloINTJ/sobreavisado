/**
 * planilha.js — o toque num dia da edição em lote do mês (telas/mes.js), no
 * modo administrador e na Escala livre. Só calcula: quem grava é a tela, numa
 * decisão, quando a pessoa toca em "Salvar alterações".
 *
 * O toque inverte o dia: o que já mostra a pessoa do pincel fica sem ninguém,
 * e qualquer outro fica com ela. Assim um dia se limpa sem trocar o pincel
 * para "Ninguém" (pedido do dono do projeto, 2026-12-10). Com o pincel em
 * "Ninguém", o toque esvazia o dia, e não há pessoa a devolver. A mudança que
 * devolve o dia à escala aceita sai da lista: não há o que gravar nele, e o
 * botão não conta uma alteração que não muda nada.
 */

/**
 * As mudanças da edição em lote depois de um toque num dia.
 * @param {Record<string, string|null>} mudancas as mudanças pintadas até aqui, por dia
 * @param {{chave: string, pessoa: string|null}} dia o dia tocado e a pessoa dele na escala aceita
 * @param {string|null} pincel a pessoa escolhida, ou null ("Ninguém")
 * @returns {Record<string, string|null>} as mudanças novas (outro objeto; o recebido não muda)
 */
export function tocarNaPlanilha(mudancas, dia, pincel) {
  const atual = Object.hasOwn(mudancas, dia.chave) ? mudancas[dia.chave] : dia.pessoa;
  const alvo = atual === pincel ? null : pincel;
  const novas = { ...mudancas };
  if (alvo === dia.pessoa) delete novas[dia.chave];
  else novas[dia.chave] = alvo;
  return novas;
}
