/**
 * Testes do que a tela diz de quem usa o aparelho travado pelo convite (app/js/ui/pessoa.js, textoDaTrava).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { textoDaTrava } from '../app/js/ui/pessoa.js';

// Controles negativos: uma trava sem texto (a tela mostraria o bloco vazio), o nome de outra pessoa na trava numa
// pessoa, ou uma frase que mande ligar o modo administrador, que não solta a trava.
test('pessoa: cada trava diz quem usa o aparelho e por que não muda ali', () => {
  assert.equal(textoDaTrava(null), null, 'sem trava, sem texto');
  assert.deepEqual(textoDaTrava('pessoa', 'Ana Lima'), {
    quem: 'Ana Lima', porque: 'Validado pelo convite pessoal. Para mudar, peça a quem convidou você.',
  });
  assert.equal(textoDaTrava('ninguem').quem, 'Ninguém em especial');
  assert.equal(textoDaTrava('consulta').quem, 'Ninguém desta escala');
  assert.equal(textoDaTrava('fora').quem, 'Ninguém desta escala');
  const frases = ['pessoa', 'ninguem', 'consulta', 'fora'].map((trava) => textoDaTrava(trava, 'Ana Lima').porque);
  assert.equal(new Set(frases).size, 4, 'cada trava tem a sua frase');
  for (const frase of frases) {
    assert.match(frase, /Para mudar, peça a quem convidou você\.$/);
    assert.doesNotMatch(frase, /administrador/i);
  }
});
