/**
 * Testes de app/js/dominio/edicao.js: as edições da escala. Cada uma devolve
 * um documento novo, carimba só o que mudou e nunca altera o que recebeu.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  atribuirDias, passarDias, proximoCarimbo, removerPessoa, reordenarPessoas, salvarAjustes, salvarModelo, salvarPessoa,
  trocarDias,
} from '../app/js/dominio/edicao.js';

const C = { t: 200, por: 'eu' };

function base() {
  return {
    formato: 1,
    pessoas: {
      ana: { nome: 'Ana', telefone: '5511911110001', foto: 'data:image/jpeg;base64,AAAA', ordem: 0, removida: false, t: 1, por: 'x' },
      bruno: { nome: 'Bruno', telefone: '', foto: null, ordem: 1, removida: false, t: 1, por: 'x' },
      carla: { nome: 'Carla', telefone: '', foto: null, ordem: 2, removida: false, t: 1, por: 'x' },
    },
    dias: {
      '2026-12-01': { p: 'ana', t: 1, por: 'x' },
      '2026-12-02': { p: 'ana', t: 1, por: 'x' },
      '2026-12-03': { p: 'bruno', t: 1, por: 'x' },
    },
    ajustes: null,
    modelo: null,
  };
}

/** Roda uma edição e confere que o documento de entrada não mudou. */
function semAlterarEntrada(editar) {
  const doc = base();
  const antes = structuredClone(doc);
  const resultado = editar(doc);
  assert.deepEqual(doc, antes, 'a entrada não pode mudar');
  return resultado;
}

test('edição: o carimbo nunca anda para trás, mesmo com o relógio atrasado', () => {
  assert.deepEqual(proximoCarimbo(10, 5, 'a'), { t: 11, por: 'a' });
  assert.deepEqual(proximoCarimbo(10, 50, 'a'), { t: 50, por: 'a' });
  assert.deepEqual(proximoCarimbo(0, 0, 'b'), { t: 1, por: 'b' });
});

test('edição: atribuirDias grava a pessoa (ou ninguém) nos dias pedidos', () => {
  const novo = semAlterarEntrada((doc) => atribuirDias(doc, ['2026-12-10', '2026-12-11'], 'carla', C));
  assert.deepEqual(novo.dias['2026-12-10'], { p: 'carla', t: 200, por: 'eu' });
  assert.deepEqual(novo.dias['2026-12-11'], { p: 'carla', t: 200, por: 'eu' });
  assert.deepEqual(novo.dias['2026-12-01'], { p: 'ana', t: 1, por: 'x' });

  const limpo = atribuirDias(base(), ['2026-12-01'], null, C);
  assert.deepEqual(limpo.dias['2026-12-01'], { p: null, t: 200, por: 'eu' });
});

test('edição: atribuirDias recusa um dia que não existe', () => {
  assert.throws(() => atribuirDias(base(), ['2026-02-30'], 'ana', C), TypeError);
});

test('edição: trocarDias troca as pessoas de dois dias', () => {
  const novo = semAlterarEntrada((doc) => trocarDias(doc, '2026-12-01', '2026-12-03', C));
  assert.deepEqual(novo.dias['2026-12-01'], { p: 'bruno', t: 200, por: 'eu' });
  assert.deepEqual(novo.dias['2026-12-03'], { p: 'ana', t: 200, por: 'eu' });
  assert.deepEqual(novo.dias['2026-12-02'], { p: 'ana', t: 1, por: 'x' });
});

test('edição: trocarDias com um dia sem registro passa a pessoa para ele', () => {
  const novo = trocarDias(base(), '2026-12-01', '2026-12-07', C);
  assert.deepEqual(novo.dias['2026-12-01'], { p: null, t: 200, por: 'eu' });
  assert.deepEqual(novo.dias['2026-12-07'], { p: 'ana', t: 200, por: 'eu' });
});

test('edição: trocarDias sem diferença não carimba nada', () => {
  assert.deepEqual(trocarDias(base(), '2026-12-01', '2026-12-01', C), base(), 'o mesmo dia');
  assert.deepEqual(trocarDias(base(), '2026-12-01', '2026-12-02', C), base(), 'a mesma pessoa nos dois');
});

test('edição: passarDias passa os dias de uma pessoa para outra num intervalo', () => {
  const { documento, quantos } = semAlterarEntrada((doc) => passarDias(doc, 'ana', 'carla', '2026-12-01', '2026-12-05', C));
  assert.equal(quantos, 2);
  assert.deepEqual(documento.dias['2026-12-01'], { p: 'carla', t: 200, por: 'eu' });
  assert.deepEqual(documento.dias['2026-12-02'], { p: 'carla', t: 200, por: 'eu' });
  assert.deepEqual(documento.dias['2026-12-03'], { p: 'bruno', t: 1, por: 'x' }, 'outra pessoa no intervalo fica');
  assert.equal(documento.dias['2026-12-04'], undefined);

  const parcial = passarDias(base(), 'ana', 'carla', '2026-12-02', '2026-12-02', C);
  assert.equal(parcial.quantos, 1);
  assert.deepEqual(parcial.documento.dias['2026-12-01'], { p: 'ana', t: 1, por: 'x' }, 'fora do intervalo fica');

  const nada = passarDias(base(), 'ana', 'ana', '2026-12-01', '2026-12-05', C);
  assert.equal(nada.quantos, 0);
  assert.deepEqual(nada.documento, base());
});

test('edição: salvarPessoa cria no fim da ordem e atualiza mantendo a ordem', () => {
  const novo = semAlterarEntrada((doc) => salvarPessoa(doc, 'davi', { nome: 'Davi', telefone: '5511999990004', foto: null }, C));
  assert.deepEqual(novo.pessoas.davi, {
    nome: 'Davi', telefone: '5511999990004', foto: null, ordem: 3, removida: false, t: 200, por: 'eu',
  });

  const editado = salvarPessoa(base(), 'ana', { nome: 'Ana Paula' }, C);
  assert.deepEqual(editado.pessoas.ana, {
    nome: 'Ana Paula', telefone: '5511911110001', foto: 'data:image/jpeg;base64,AAAA', ordem: 0, removida: false, t: 200, por: 'eu',
  }, 'o que não veio fica como estava');

  const semFoto = salvarPessoa(base(), 'ana', { foto: null }, C);
  assert.equal(semFoto.pessoas.ana.foto, null, 'foto null apaga a foto');
});

test('edição: removerPessoa marca como removida, sem foto nem telefone, e mantém o nome', () => {
  const novo = semAlterarEntrada((doc) => removerPessoa(doc, 'ana', C));
  assert.deepEqual(novo.pessoas.ana, {
    nome: 'Ana', telefone: '', foto: null, ordem: 0, removida: true, t: 200, por: 'eu',
  });
  assert.deepEqual(novo.dias['2026-12-01'], { p: 'ana', t: 1, por: 'x' }, 'os dias ficam');
});

test('edição: salvarPessoa numa removida a traz de volta, no fim da ordem', () => {
  const removida = removerPessoa(base(), 'ana', { t: 150, por: 'eu' });
  const devolvida = salvarPessoa(removida, 'ana', { nome: 'Ana', telefone: '5511911110001', foto: null }, C);
  assert.equal(devolvida.pessoas.ana.removida, false);
  assert.equal(devolvida.pessoas.ana.ordem, 3, 'depois de bruno (1) e carla (2)');
});

test('edição: salvarPessoa e removerPessoa não leem o que todo objeto herda', () => {
  // Um id vindo da URL (#/pessoas/constructor) não pode achar a função herdada
  // de Object.prototype como se fosse uma pessoa já cadastrada.
  const nova = salvarPessoa(base(), 'constructor', { nome: 'Nova' }, C);
  assert.deepEqual(nova.pessoas.constructor, {
    nome: 'Nova', telefone: '', foto: null, ordem: 3, removida: false, t: 200, por: 'eu',
  }, 'entra como pessoa nova, no fim da ordem');
  const removida = removerPessoa(base(), 'toString', C);
  assert.equal(Object.hasOwn(removida.pessoas, 'toString'), false, 'não inventa uma pessoa removida');
});

test('edição: reordenarPessoas carimba só quem mudou de posição', () => {
  const novo = semAlterarEntrada((doc) => reordenarPessoas(doc, ['bruno', 'ana', 'carla'], C));
  assert.deepEqual([novo.pessoas.bruno.ordem, novo.pessoas.ana.ordem, novo.pessoas.carla.ordem], [0, 1, 2]);
  assert.equal(novo.pessoas.bruno.t, 200);
  assert.equal(novo.pessoas.ana.t, 200);
  assert.equal(novo.pessoas.carla.t, 1, 'carla continua na posição 2');
  assert.deepEqual(reordenarPessoas(base(), ['ana', 'bruno', 'carla'], C), base());
});

test('edição: salvarAjustes e salvarModelo gravam o registro inteiro com o carimbo', () => {
  const ajustado = semAlterarEntrada((doc) => salvarAjustes(doc, { horaPassagem: '07:00', primeiroDia: 1 }, C));
  assert.deepEqual(ajustado.ajustes, { horaPassagem: '07:00', primeiroDia: 1, t: 200, por: 'eu' });

  const semana = ['carla', 'ana', 'bruno', 'carla', 'ana', 'bruno', 'carla'];
  const comModelo = semAlterarEntrada((doc) => salvarModelo(doc, { semana, girar: true, ancora: '2026-12-07' }, C));
  assert.deepEqual(comModelo.modelo, { semana, girar: true, ancora: '2026-12-07', t: 200, por: 'eu' });
  assert.notEqual(comModelo.modelo.semana, semana, 'a lista é copiada, não compartilhada');
});
