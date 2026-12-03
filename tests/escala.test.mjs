/**
 * Testes de app/js/dominio/escala.js: o formato do documento e a porta de
 * entrada dele. Todo documento que chega de fora (o GitHub, um convite) passa
 * por normalizarDocumento, que descarta o que não conhece e o que está fora
 * do formato, e recusa um formato mais novo que o do app, que ele não saberia
 * regravar sem perder campos.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AJUSTES_PADRAO, ErroDeFormato, FORMATO, ajustesDe, documentoVazio, leituraExigida, maiorCarimbo, nomeDe,
  normalizarDocumento, ordemDoRodizio, pessoasAtivas, validarPessoa,
} from '../app/js/dominio/escala.js';

const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';

function valido() {
  return {
    formato: 1,
    pessoas: {
      ana: { nome: 'Ana', telefone: '5511911110001', foto: FOTO, ordem: 1, removida: false, t: 3, por: 'cel-a' },
      bruno: { nome: 'Bruno', telefone: '', foto: null, ordem: 0, removida: false, t: 2, por: 'cel-a' },
      velho: { nome: 'Velho', telefone: '', foto: null, ordem: 2, removida: true, t: 9, por: 'cel-b' },
    },
    dias: {
      '2026-12-01': { p: 'ana', t: 4, por: 'cel-a' },
      '2026-12-02': { p: null, t: 5, por: 'cel-b' },
    },
    ajustes: { horaPassagem: '07:30', primeiroDia: 0, t: 6, por: 'cel-a' },
    modelo: { semana: [null, 'ana', 'bruno', 'ana', 'bruno', 'ana', null], girar: true, ancora: '2026-12-07', t: 7, por: 'cel-b' },
  };
}

test('escala: o documento vazio tem o formato atual e nada dentro', () => {
  assert.deepEqual(documentoVazio(), { formato: FORMATO, pessoas: {}, dias: {}, ajustes: null, modelo: null });
  assert.notEqual(documentoVazio().dias, documentoVazio().dias, 'cada chamada é um objeto novo');
});

test('escala: um documento válido atravessa a normalização igual', () => {
  assert.deepEqual(normalizarDocumento(valido()), valido());
});

test('escala: o que não é documento vira documento vazio', () => {
  for (const bruto of [null, undefined, 42, 'texto', [], { formato: 1 }]) {
    assert.deepEqual(normalizarDocumento(bruto), documentoVazio(), JSON.stringify(bruto));
  }
});

test('escala: formato mais novo que o do app é recusado, não reescrito', () => {
  assert.throws(() => normalizarDocumento({ ...valido(), formato: FORMATO + 1 }), ErroDeFormato);
});

test('escala: campos desconhecidos saem, em todos os níveis', () => {
  const bruto = valido();
  bruto.extra = 1;
  bruto.pessoas.ana.senha = 'x';
  bruto.dias['2026-12-01'].obs = 'y';
  bruto.ajustes.tema = 'escuro';
  bruto.modelo.cor = 'azul';
  assert.deepEqual(normalizarDocumento(bruto), valido());
});

test('escala: dias com chave inválida ou pessoa malformada saem', () => {
  const bruto = valido();
  bruto.dias['2026-02-30'] = { p: 'ana', t: 1, por: 'x' };
  bruto.dias['ontem'] = { p: 'ana', t: 1, por: 'x' };
  bruto.dias['2026-12-03'] = { p: 42, t: 1, por: 'x' };
  bruto.dias['2026-12-04'] = 'ana';
  assert.deepEqual(Object.keys(normalizarDocumento(bruto).dias), ['2026-12-01', '2026-12-02']);
});

test('escala: pessoas com id inválido saem; campos ruins ganham o padrão', () => {
  const bruto = valido();
  bruto.pessoas['com espaço'] = { nome: 'X', t: 1, por: 'x' };
  bruto.pessoas.ana = {
    nome: '  Ana Maria da Silva Pereira Santos de Oliveira  ', telefone: '+55 (11) 9', foto: 'http://exemplo.com/a.jpg',
    ordem: 'primeira', removida: 'sim', t: -5, por: 7,
  };
  const pessoa = normalizarDocumento(bruto).pessoas.ana;
  assert.deepEqual(pessoa, {
    nome: 'Ana Maria da Silva Pereira Santos de Oli', telefone: '55119', foto: null, ordem: 0, removida: false, t: 0, por: '',
  });
  assert.equal(pessoa.nome.length <= 40, true);
  assert.equal(normalizarDocumento(bruto).pessoas['com espaço'], undefined);
});

test('escala: foto só em data: de imagem e dentro do limite', () => {
  const bruto = valido();
  bruto.pessoas.ana.foto = `data:image/jpeg;base64,${'A'.repeat(300_000)}`;
  assert.equal(normalizarDocumento(bruto).pessoas.ana.foto, null);
  bruto.pessoas.ana.foto = 'data:text/html;base64,PHNjcmlwdD4=';
  assert.equal(normalizarDocumento(bruto).pessoas.ana.foto, null);
  bruto.pessoas.ana.foto = 'data:image/webp;base64,UklGRg==';
  assert.equal(normalizarDocumento(bruto).pessoas.ana.foto, 'data:image/webp;base64,UklGRg==');
});

test('escala: ajustes e modelo inválidos viram null', () => {
  const bruto = valido();
  bruto.ajustes.horaPassagem = '25:00';
  bruto.modelo.semana = ['ana'];
  const doc = normalizarDocumento(bruto);
  assert.equal(doc.ajustes, null);
  assert.equal(doc.modelo, null);
});

test('escala: ajustesDe completa com o padrão', () => {
  assert.deepEqual(ajustesDe(documentoVazio()), AJUSTES_PADRAO);
  assert.deepEqual(ajustesDe(valido()), { horaPassagem: '07:30', primeiroDia: 0 });
});

test('escala: pessoas ativas em ordem de rodízio, sem as removidas', () => {
  assert.deepEqual(pessoasAtivas(valido()).map((p) => p.id), ['bruno', 'ana']);
  assert.deepEqual(ordemDoRodizio(valido()), ['bruno', 'ana']);
  assert.equal(pessoasAtivas(valido())[1].nome, 'Ana');
});

test('escala: empate de ordem desempata pelo nome', () => {
  const doc = valido();
  doc.pessoas.ana.ordem = 0;
  assert.deepEqual(ordemDoRodizio(doc), ['ana', 'bruno']);
});

test('escala: nomeDe diz o nome, inclusive de quem saiu', () => {
  assert.equal(nomeDe(valido(), 'ana'), 'Ana');
  assert.equal(nomeDe(valido(), 'velho'), 'Velho');
  assert.equal(nomeDe(valido(), 'fantasma'), 'Pessoa desconhecida');
  assert.equal(nomeDe(valido(), null), 'Ninguém');
});

test('escala: maiorCarimbo olha pessoas, dias, ajustes e modelo', () => {
  assert.equal(maiorCarimbo(valido()), 9);
  assert.equal(maiorCarimbo(documentoVazio()), 0);
});

test('escala: validarPessoa cobra o nome e o tamanho dele', () => {
  assert.deepEqual(validarPessoa({ nome: 'Ana' }), {});
  assert.match(validarPessoa({ nome: '   ' }).nome, /nome/);
  assert.match(validarPessoa({ nome: 'A'.repeat(41) }).nome, /40/);
});

// leituraExigida: a menor versão de leitor capaz de ler pessoas, dias e ajustes.
// O widget a confere (recusa só o que exige mais que ele tem); o Java a repete, e
// tests/vetores/leitura.json, gerado por tools/gen_vetores.mjs, confere os dois.

test('escala: leituraExigida devolve a leitura que o documento declara', () => {
  assert.equal(leituraExigida({ formato: 2, leitura: 1 }), 1, 'formato 2 que um leitor 1 lê');
  assert.equal(leituraExigida({ formato: 3, leitura: 1 }), 1, 'formato 3 que um leitor 1 lê');
  assert.equal(leituraExigida({ formato: 2, leitura: 2 }), 2, 'formato 2 que pede um leitor 2');
  assert.equal(leituraExigida({ leitura: 4 }), 4, 'sem formato, a leitura vale');
  assert.equal(leituraExigida({ formato: 1, leitura: 3 }), 3, 'a leitura manda, mesmo maior que o formato');
});

test('escala: sem leitura, vale o formato (a regra de antes)', () => {
  assert.equal(leituraExigida({ formato: 1 }), 1);
  assert.equal(leituraExigida({ formato: 2 }), 2);
  assert.equal(leituraExigida({ formato: 99, pessoas: {} }), 99);
});

test('escala: sem leitura nem formato, vale 1', () => {
  for (const bruto of [{}, { pessoas: {}, dias: {} }, { formato: null, leitura: null }]) {
    assert.equal(leituraExigida(bruto), 1, JSON.stringify(bruto));
  }
});

test('escala: o que não é documento exige a leitura 1, sem lançar exceção', () => {
  for (const bruto of [null, undefined, 42, 'texto', true, []]) {
    assert.equal(leituraExigida(bruto), 1, JSON.stringify(bruto));
  }
});

test('escala: leitura e formato só contam como inteiros seguros', () => {
  // Texto e número quebrado na leitura não contam: vale o formato.
  assert.equal(leituraExigida({ formato: 2, leitura: '1' }), 2, 'o texto "1" não é a leitura 1');
  assert.equal(leituraExigida({ formato: 2, leitura: 1.5 }), 2, '1.5 não é inteiro');
  // E também não viram a leitura exigida: vale o formato, que aqui é 1.
  assert.equal(leituraExigida({ formato: 1, leitura: '2' }), 1, 'o texto "2" não é a leitura 2');
  assert.equal(leituraExigida({ formato: 1, leitura: 1.5 }), 1, '1.5 não vira a leitura exigida');
  const naoInteiros = [
    ['NaN', NaN], ['Infinity', Infinity], ['2^53', 2 ** 53], ['null', null], ['true', true], ['lista', [1]], ['objeto', { n: 1 }],
  ];
  for (const [nome, valor] of naoInteiros) {
    assert.equal(leituraExigida({ formato: 2, leitura: valor }), 2, `leitura ${nome} cai no formato`);
    assert.equal(leituraExigida({ formato: valor }), 1, `formato ${nome} cai no 1`);
  }
  assert.equal(leituraExigida({ formato: '2' }), 1, 'o texto "2" não é o formato 2');
  assert.equal(leituraExigida({ formato: 2.5 }), 1, '2.5 não é inteiro');
});

test('escala: leitura e formato abaixo de 1 não contam', () => {
  // Nenhuma versão é 0 ou negativa. Um documento corrompido com leitura 0 não
  // pode destravar um formato que o widget não conhece.
  assert.equal(leituraExigida({ formato: 99, leitura: 0 }), 99, 'leitura 0 não destrava o formato 99');
  assert.equal(leituraExigida({ formato: 2, leitura: -1 }), 2, 'leitura negativa cai no formato');
  assert.equal(leituraExigida({ leitura: 0 }), 1, 'leitura 0 sem formato: vale 1');
  assert.equal(leituraExigida({ formato: 0 }), 1, 'formato 0 cai no 1');
  assert.equal(leituraExigida({ formato: -5, leitura: -5 }), 1);
});
