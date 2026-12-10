/**
 * Testes das frases de app/js/ui/proposta.js, a proposta do mês na tela (os
 * testes do domínio dela são tests/propostas.test.mjs).
 *
 * O módulo é da tela: ui/feriado.js, que ele importa, assina o `hashchange`
 * da janela ao carregar. O Node não tem janela, e um EventTarget faz o papel
 * dela; por isso o módulo é importado depois, e não no topo. Cada arquivo de
 * teste roda num processo à parte, e a janela de mentira não vaza para os
 * outros.
 *
 * Cada teste traz, no comentário, o controle negativo: a mutação do código que
 * o faz falhar.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { documentoVazio, normalizarDocumento } from '../app/js/dominio/escala.js';

globalThis.window ??= new EventTarget();
const { frasesDasSubstituicoes } = await import('../app/js/ui/proposta.js');

const pessoa = (nome, ordem = 0, extra = {}) => ({ nome, telefone: '', foto: null, ordem, removida: false, t: 1, por: 'x', ...extra });

const documento = normalizarDocumento({
  ...documentoVazio(),
  pessoas: { ana: pessoa('Ana Lima'), bruno: pessoa('Bruno Reis', 1), velho: pessoa('Velho Souza', 2, { removida: true }) },
});

// Controle negativo: a chave de antes, que juntava todo motivo que não é ausência com a saída do revezamento (o dia de
// quem está de plantão na Predial viraria "Ana saiu do revezamento: Bruno fica com ..."), ou uma chave sem a equipe (os
// dias da Predial e os da Frota numa frase só).
test('proposta (tela): quem está de plantão em outra equipe sai do dia com a frase da outra equipe, no padrão das outras', () => {
  assert.deepEqual(frasesDasSubstituicoes(documento, [
    { dia: '2027-03-10', de: 'ana', para: 'bruno', motivo: 'outra-equipe', equipe: 'Predial' },
    { dia: '2027-03-11', de: 'ana', para: 'bruno', motivo: 'outra-equipe', equipe: 'Predial' },
    { dia: '2027-03-12', de: 'ana', para: null, motivo: 'outra-equipe', equipe: 'Predial' },
    { dia: '2027-03-13', de: 'ana', para: 'bruno', motivo: 'outra-equipe', equipe: 'Frota' },
    { dia: '2027-03-14', de: 'velho', para: 'bruno', motivo: 'fora-do-revezamento' },
  ]), [
    'Ana está de sobreaviso na equipe Predial: Bruno fica com qua, 10 a qui, 11 de mar.',
    'Ana está de sobreaviso na equipe Predial: sex, 12 de mar fica sem ninguém.',
    'Ana está de sobreaviso na equipe Frota: Bruno fica com sáb, 13 de mar.',
    'Velho saiu do revezamento: Bruno fica com dom, 14 de mar.',
  ]);
});
