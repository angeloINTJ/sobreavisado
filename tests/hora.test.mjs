/**
 * Testes de app/js/dominio/hora.js: proposta de alteração da hora de passagem,
 * aprovação por todos do revezamento, descarte, efetivação e override de admin.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ajustesDe, documentoVazio, normalizarDocumento } from '../app/js/dominio/escala.js';
import {
  aprovarHoraPassagem, definirHoraComoAdmin, descartarPropostaHora, efetivarHoraPassagem, proporHoraPassagem,
  situacaoDaHora,
} from '../app/js/dominio/hora.js';
import { mesclar } from '../app/js/dominio/mesclagem.js';

const cadastro = (nome, ordem, removida = false) => ({ nome, telefone: '', foto: null, ordem, removida, t: 1, por: 'x' });

function base() {
  return {
    ...documentoVazio(),
    pessoas: {
      ana: cadastro('Ana', 0),
      bruno: cadastro('Bruno', 1),
      carla: cadastro('Carla', 2),
      velho: cadastro('Velho', 3, true),
    },
    ajustes: { horaPassagem: '08:00', primeiroDia: 1, t: 1, por: 'x' },
  };
}

test('hora: propor cria proposta pendente e já conta o aceite do autor', () => {
  const { documento, motivo } = proporHoraPassagem(base(), 'ana', '09:00', { t: 10, por: 'cel-a' });
  assert.equal(motivo, null);
  assert.equal(ajustesDe(documento).horaPassagem, '08:00', 'hora atual não muda antes da aprovação');
  const sit = situacaoDaHora(documento, 'ana');
  assert.equal(sit.pendente, true);
  assert.equal(sit.proposta.horaPassagem, '09:00');
  assert.deepEqual(sit.aceitos, ['ana']);
  assert.deepEqual(sit.faltando, ['bruno', 'carla']);
  assert.equal(sit.euAceitei, true);
  assert.equal(sit.pronta, false);
  assert.equal(situacaoDaHora(documento, 'bruno').euAceitei, false);
});

test('hora: só efetiva quando todos do revezamento aprovam (removidos não contam)', () => {
  let doc = proporHoraPassagem(base(), 'ana', '09:00', { t: 10, por: 'cel-a' }).documento;
  doc = aprovarHoraPassagem(doc, 'bruno', { t: 11, por: 'cel-b' }).documento;
  assert.equal(situacaoDaHora(doc).pronta, false);
  assert.equal(efetivarHoraPassagem(doc, { t: 12, por: 'cel-b' }), doc, 'falta Carla');

  doc = aprovarHoraPassagem(doc, 'carla', { t: 13, por: 'cel-c' }).documento;
  const sit = situacaoDaHora(doc, 'carla');
  assert.equal(sit.pronta, true);
  assert.deepEqual(sit.faltando, []);

  const efetivado = efetivarHoraPassagem(doc, { t: 14, por: 'cel-c' });
  assert.equal(ajustesDe(efetivado).horaPassagem, '09:00');
  assert.equal(efetivado.propostaHora.estado, 'efetiva');
  assert.equal(situacaoDaHora(efetivado).pendente, false);
  assert.equal(efetivarHoraPassagem(efetivado, { t: 15, por: 'cel-c' }), efetivado, 'idempotente');
});

test('hora: aceites em celulares separados se somam na mesclagem e efetivam juntos', () => {
  const inicial = proporHoraPassagem(base(), 'ana', '07:00', { t: 10, por: 'cel-a' }).documento;
  const copiaB = aprovarHoraPassagem(inicial, 'bruno', { t: 11, por: 'cel-b' }).documento;
  const copiaC = aprovarHoraPassagem(inicial, 'carla', { t: 12, por: 'cel-c' }).documento;
  const mesclado = normalizarDocumento(mesclar(copiaB, copiaC));
  assert.equal(situacaoDaHora(mesclado).pronta, true);
  const efetivado = efetivarHoraPassagem(mesclado, { t: 13, por: 'cel-c' });
  assert.equal(ajustesDe(efetivado).horaPassagem, '07:00');
});

test('hora: aceite de proposta antiga com o mesmo horário não vale para proposta nova', () => {
  let doc = proporHoraPassagem(base(), 'ana', '09:00', { t: 10, por: 'cel-a' }).documento;
  doc = aprovarHoraPassagem(doc, 'bruno', { t: 11, por: 'cel-b' }).documento;
  doc = descartarPropostaHora(doc, { t: 12, por: 'cel-a' });
  assert.equal(situacaoDaHora(doc).pendente, false);

  doc = proporHoraPassagem(doc, 'ana', '09:00', { t: 20, por: 'cel-a' }).documento;
  assert.deepEqual(situacaoDaHora(doc).faltando, ['bruno', 'carla']);
});

test('hora: admin define hora diretamente e descarta proposta pendente', () => {
  const comProposta = proporHoraPassagem(base(), 'ana', '09:00', { t: 10, por: 'cel-a' }).documento;
  const alterado = definirHoraComoAdmin(comProposta, '06:00', { t: 20, por: 'admin' });
  assert.equal(ajustesDe(alterado).horaPassagem, '06:00');
  assert.equal(alterado.propostaHora.estado, 'descartada');
  assert.equal(situacaoDaHora(alterado).pendente, false);
});
