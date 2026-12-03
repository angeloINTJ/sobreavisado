/**
 * Testes de app/js/dados/cripto.js: o envelope AES-256-GCM em que a escala
 * viaja e fica guardada no GitHub. Usa a WebCrypto do Node, a mesma API do
 * navegador.
 *
 * A propriedade que mais importa é a autenticação: uma chave errada, um byte
 * trocado ou um envelope de outro propósito NÃO podem virar uma escala. A
 * sincronia confia nisso para nunca regravar o arquivo de todos a partir de
 * algo que não conseguiu ler.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ErroDeCifra, cifrar, decifrar, ehEnvelope, gerarChave } from '../app/js/dados/cripto.js';
import { deBase64, paraBase64 } from '../app/js/dominio/base64.js';

const ESCALA = { formato: 1, pessoas: { ana: { nome: 'Ana com acento: ç ã é' } }, dias: { '2026-12-01': { p: 'ana', t: 1, por: 'a' } } };

test('cripto: a chave tem 32 bytes aleatórios', () => {
  const [a, b] = [gerarChave(), gerarChave()];
  assert.equal(a.length, 32);
  assert.notDeepEqual(a, b);
});

test('cripto: ida e volta preserva o objeto, acentos inclusive', async () => {
  const chave = gerarChave();
  const envelope = await cifrar(chave, ESCALA);
  assert.equal(ehEnvelope(envelope), true);
  assert.deepEqual(Object.keys(envelope).sort(), ['dados', 'formato', 'iv']);
  assert.deepEqual(await decifrar(chave, envelope), ESCALA);
});

test('cripto: o envelope não deixa o conteúdo à vista', async () => {
  const texto = JSON.stringify(await cifrar(gerarChave(), ESCALA));
  assert.equal(texto.includes('Ana'), false);
  assert.equal(texto.includes('2026-12-01'), false);
});

test('cripto: cada cifragem usa um iv novo', async () => {
  const chave = gerarChave();
  const [a, b] = [await cifrar(chave, ESCALA), await cifrar(chave, ESCALA)];
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.dados, b.dados);
});

test('cripto: chave errada é recusada', async () => {
  const envelope = await cifrar(gerarChave(), ESCALA);
  await assert.rejects(decifrar(gerarChave(), envelope), ErroDeCifra);
});

test('cripto: um byte trocado é recusado', async () => {
  const chave = gerarChave();
  const envelope = await cifrar(chave, ESCALA);
  const bytes = deBase64(envelope.dados);
  bytes[3] ^= 1;
  await assert.rejects(decifrar(chave, { ...envelope, dados: paraBase64(bytes) }), ErroDeCifra);
});

test('cripto: o dado adicional amarra o envelope ao propósito', async () => {
  // Um envelope cifrado com a mesma chave para outra coisa (outro AAD) não abre como escala.
  const chave = gerarChave();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const chaveWeb = await crypto.subtle.importKey('raw', chave, 'AES-GCM', false, ['encrypt']);
  const dados = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('outra/coisa/1') },
    chaveWeb, new TextEncoder().encode(JSON.stringify(ESCALA)),
  );
  const intruso = { formato: 1, iv: paraBase64(iv), dados: paraBase64(new Uint8Array(dados)) };
  await assert.rejects(decifrar(chave, intruso), ErroDeCifra);
});

test('cripto: o que não é envelope é recusado sem tentar decifrar', async () => {
  const chave = gerarChave();
  for (const ruim of [null, {}, { formato: 2, iv: 'AAAA', dados: 'AAAA' }, { formato: 1, iv: 'não é base64!', dados: 'AAAA' }, 'texto']) {
    assert.equal(ehEnvelope(ruim), false, JSON.stringify(ruim));
    await assert.rejects(decifrar(chave, ruim), ErroDeCifra);
  }
});

test('cripto: a mensagem do erro diz o que fazer', async () => {
  const envelope = await cifrar(gerarChave(), ESCALA);
  await assert.rejects(decifrar(gerarChave(), envelope), /convite/);
});
