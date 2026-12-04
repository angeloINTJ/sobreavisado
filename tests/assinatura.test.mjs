/**
 * Testes de app/js/dominio/assinatura.js: o núcleo que confere as assinaturas
 * de passkey (ES256) e de chave de software.
 *
 * As asserções vêm do autenticador simulado (tests/apoio/autenticador.mjs),
 * que não usa nada do módulo: o DER, o SHA-256 e o base64url dele são
 * próprios. Cada teste diz, no comentário, a mutação do módulo que o faz
 * falhar.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  conferirChave, conferirPasskey, derParaBruta, desafio, ErroDeAssinatura, lerAutenticador, lerCliente, LIMITES, MOTIVOS, resumo,
} from '../app/js/dominio/assinatura.js';
import {
  base64url, criarAutenticador, criarChaveDeSoftware, deBase64url, juntar, montarAutenticador, montarCliente, ORIGEM, RP_ID, sha256,
  spkiComprimida, trocarByte,
} from './apoio/autenticador.mjs';

/** Um núcleo de pedido, com o carimbo da criação. */
const NUCLEO = { de: 'p-ana', para: 'p-bruno', entrega: ['2026-12-12'], recebe: ['2026-12-19'], criado: { t: 1764849600000, por: 'aparelho-a' } };

/** O desafio de uma ação de um registro só. */
async function desafioDe({ escala = 'escala-1', tipo = 'pedir', chave = 'pedidos/pd1', nucleo = NUCLEO } = {}) {
  return desafio({ escala, tipo, itens: [[chave, await resumo(nucleo)]] });
}

/** Uma passkey nova, o desafio da ação de base e a asserção válida dele. */
async function cenario({ autenticador = {}, cliente = {} } = {}) {
  const passkey = await criarAutenticador();
  const esperado = await desafioDe();
  const ass = await passkey.assinar(esperado, { autenticador, cliente });
  return { passkey, esperado, ass };
}

/** Confere uma asserção contra o desafio, o rpId e a origem do app publicado. */
function conferir(ass, chave, esperado, { rpId = RP_ID, origem = ORIGEM } = {}) {
  return conferirPasskey({ ass, chave, desafio: esperado, rpId, origem });
}

/** Um DER à mão, a partir de bytes em hexadecimal. */
function der(hex) {
  return Uint8Array.from(Buffer.from(hex.replace(/\s+/g, ''), 'hex'));
}

/** 32 bytes repetidos, em hexadecimal. */
const repetir = (byte, vezes = 32) => byte.repeat(vezes);

// ------------------------------------------------------------ resumo e desafio

test('resumo: base64url do SHA-256 do canonico, sem depender da ordem das chaves', async () => {
  // Mutação: em `resumo`, JSON.stringify no lugar de canonico.
  const esperado = base64url(sha256('{"a":1,"b":[2,{"c":"ç","d":null}]}'));
  assert.equal(await resumo({ b: [2, { d: null, c: 'ç' }], a: 1 }), esperado);
  assert.equal(await resumo({ a: 1, b: [2, { c: 'ç', d: null }] }), esperado);
  assert.match(esperado, /^[A-Za-z0-9_-]{43}$/);
});

test('desafio: o SHA-256 do texto do formato, com os itens em ordem de chave', async () => {
  // Mutação: em `desafio`, tirar a ordenação dos itens.
  const r1 = base64url(sha256('um'));
  const r2 = base64url(sha256('dois'));
  const texto = `sobreavisado/assinatura/1\nescala-1\npropor\n[["aceites/2027-01/p-ana","${r2}"],["propostas/2027-01","${r1}"]]`;
  const bytes = await desafio({ escala: 'escala-1', tipo: 'propor', itens: [['propostas/2027-01', r1], ['aceites/2027-01/p-ana', r2]] });
  assert.ok(bytes instanceof Uint8Array);
  assert.deepEqual(bytes, sha256(texto));
});

test('desafio: escala ou tipo com quebra de linha é recusado', async () => {
  // Mutação: em `desafio`, aceitar "\n" na escala e no tipo. Com ela, escala "a\nb" e tipo "c" dariam o mesmo
  // texto que escala "a" e tipo "b\nc": uma assinatura serviria às duas.
  const itens = [['ajustes', base64url(sha256('x'))]];
  await assert.rejects(desafio({ escala: 'a\nb', tipo: 'c', itens }), ErroDeAssinatura);
  await assert.rejects(desafio({ escala: 'a', tipo: 'b\nc', itens }), ErroDeAssinatura);
  await assert.rejects(desafio({ escala: '', tipo: 'c', itens }), ErroDeAssinatura);
  await assert.rejects(desafio({ escala: 'a', tipo: '', itens }), ErroDeAssinatura);
});

test('desafio: chave repetida nos itens é recusada', async () => {
  // Mutação: em `desafio`, não conferir chave repetida.
  const itens = [['ajustes', base64url(sha256('x'))], ['ajustes', base64url(sha256('y'))]];
  await assert.rejects(desafio({ escala: 'e', tipo: 'editar', itens }), ErroDeAssinatura);
});

test('desafio: lista vazia, item malformado e resumo que não é SHA-256 em base64url são recusados', async () => {
  // Mutação: em `desafio`, aceitar resumo de qualquer tamanho.
  const bom = base64url(sha256('x'));
  for (const itens of [[], undefined, [['ajustes']], [['', bom]], [[1, bom]], [['ajustes', bom.slice(1)]], [['ajustes', `${bom.slice(1)}=`]], [['ajustes', `${bom}A`]]]) {
    await assert.rejects(desafio({ escala: 'e', tipo: 'editar', itens }), ErroDeAssinatura, JSON.stringify(itens));
  }
});

// ------------------------------------------------------------------------ DER

test('DER: r e s com o zero do sinal (33 bytes) viram 32', () => {
  // Mutação: em `derParaBruta`, não tirar o zero do sinal (o inteiro de 33 bytes passa a ser recusado).
  const r = `80${repetir('11', 31)}`;
  const s = `ff${repetir('22', 31)}`;
  const bruta = derParaBruta(der(`3046 0221 00${r} 0221 00${s}`));
  assert.deepEqual(bruta, der(r + s));
});

test('DER: r e s curtos são completados à esquerda até 32 bytes', () => {
  // Mutação: em `derParaBruta`, completar à direita.
  const bruta = derParaBruta(der(`3025 021f ${repetir('33', 31)} 0202 0102`));
  assert.deepEqual(bruta, der(`00${repetir('33', 31)}${repetir('00', 30)}0102`));
  assert.equal(derParaBruta(der('3006 020101 020101')).length, 64);
});

test('DER: tag errada é recusada', () => {
  // Mutação: em `derParaBruta`, não conferir a tag 0x02 dos inteiros.
  const r = repetir('11');
  const s = repetir('22');
  assert.doesNotThrow(() => derParaBruta(der(`3044 0220 ${r} 0220 ${s}`)));
  for (const hex of [`3144 0220 ${r} 0220 ${s}`, `3044 0320 ${r} 0220 ${s}`, `3044 0220 ${r} 0420 ${s}`]) {
    assert.throws(() => derParaBruta(der(hex)), ErroDeAssinatura, hex);
  }
});

test('DER: tamanho errado é recusado', () => {
  // Mutação: em `derParaBruta`, não conferir o tamanho da sequência.
  const r = repetir('11');
  const s = repetir('22');
  const casos = [
    `3045 0220 ${r} 0220 ${s}`, // a sequência diz um byte a mais
    `3043 0220 ${r} 0220 ${s}`, // a sequência diz um byte a menos
    `3045 0221 11${r} 0220 ${s}`, // r de 33 bytes sem o zero do sinal
    `3046 0222 0000${r} 0220 ${s}`, // r de 34 bytes
    `3024 0200 0220 ${s}`, // r vazio
    `3022 0220 ${r}`, // falta s
    `3044 0220 ${r} 0221 ${s}`, // s passa do fim
    `30 81 44 0220 ${r} 0220 ${s}`, // comprimento na forma longa (o DER de P-256 cabe na curta)
    '',
    '30',
  ];
  for (const hex of casos) assert.throws(() => derParaBruta(der(hex)), ErroDeAssinatura, hex);
  assert.throws(() => derParaBruta('3006020101020101'), ErroDeAssinatura, 'texto não é DER');
});

test('DER: sobra depois de s, dentro ou fora da sequência, é recusada', () => {
  // Mutação: em `derParaBruta`, não conferir a sobra depois de s.
  const r = repetir('11');
  const s = repetir('22');
  assert.throws(() => derParaBruta(der(`3047 0220 ${r} 0220 ${s} 020100`)), ErroDeAssinatura, 'um terceiro inteiro');
  assert.throws(() => derParaBruta(der(`3044 0220 ${r} 0220 ${s} 00`)), ErroDeAssinatura, 'um byte depois da sequência');
});

test('DER: inteiro negativo, com zero a mais ou igual a zero é recusado', () => {
  // Mutação: em `derParaBruta`, aceitar o zero que não é do sinal (o inteiro não mínimo).
  const s = repetir('22');
  const casos = [
    `3044 0220 ${repetir('91')} 0220 ${s}`, // r negativo: bit alto sem o zero
    `3045 0221 00${repetir('11')} 0220 ${s}`, // zero que não é do sinal
    `3046 0222 0000${repetir('91')} 0220 ${s}`, // dois zeros
    `3025 020100 0220 ${s}`, // r igual a zero
    `3025 0220 ${s} 020100`, // s igual a zero
  ];
  for (const hex of casos) assert.throws(() => derParaBruta(der(hex)), ErroDeAssinatura, hex);
});

// ----------------------------------------------------------------- autenticador

test('autenticador: lê o rpIdHash, as bandeiras e o contador', () => {
  // Mutação: em `lerAutenticador`, ler UV no bit 0x08.
  const dados = montarAutenticador({ up: true, uv: false, be: true, bs: false, contador: 0x01020304 });
  const lido = lerAutenticador(dados);
  assert.deepEqual(lido.rpIdHash, sha256(RP_ID));
  assert.deepEqual([lido.up, lido.uv, lido.be, lido.bs, lido.contador], [true, false, true, false, 0x01020304]);
  const outro = lerAutenticador(montarAutenticador({ up: false, uv: true, be: true, bs: true }).buffer);
  assert.deepEqual([outro.up, outro.uv, outro.be, outro.bs, outro.contador], [false, true, true, true, 0]);
});

test('autenticador: recusa menos de 37 bytes e bytes a mais sem AT nem ED; com AT ou ED, os dados a mais ficam', () => {
  // Mutação: em `lerAutenticador`, aceitar bytes a mais sem AT nem ED.
  assert.throws(() => lerAutenticador(montarAutenticador().subarray(0, 36)), ErroDeAssinatura);
  assert.throws(() => lerAutenticador(montarAutenticador({ extra: [0] })), ErroDeAssinatura);
  assert.throws(() => lerAutenticador('não são bytes'), ErroDeAssinatura);
  assert.equal(lerAutenticador(montarAutenticador({ ed: true, extra: [0xa0] })).uv, true);
  assert.equal(lerAutenticador(montarAutenticador({ at: true, extra: new Array(60).fill(1) })).up, true);
});

// ---------------------------------------------------------------------- cliente

test('cliente: lido como JSON, com chaves a mais, outra ordem, espaços e sem crossOrigin', () => {
  // Mutação: em `lerCliente`, recusar chave que não seja das quatro.
  const comChave = montarCliente({ desafio: 'abc', extras: { other_keys_can_be_added_here: 'do not compare clientDataJSON against a template' } });
  assert.deepEqual(lerCliente(comChave), { type: 'webauthn.get', challenge: 'abc', origin: ORIGEM, crossOrigin: false });
  const espacado = montarCliente({ texto: `{ "origin": "${ORIGEM}",\n "challenge": "abc", "type": "webauthn.get" }` });
  assert.deepEqual(lerCliente(espacado), { type: 'webauthn.get', challenge: 'abc', origin: ORIGEM, crossOrigin: false });
});

test('cliente: recusa o que não é um objeto JSON em UTF-8, e campo de tipo errado', () => {
  // Mutação: em `lerCliente`, não conferir que o crossOrigin presente é booleano.
  const textos = [
    'não é JSON', '[]', 'null', '"texto"',
    '{"type":"webauthn.get","challenge":1,"origin":"o"}',
    '{"type":"webauthn.get","challenge":"c"}',
    '{"challenge":"c","origin":"o"}',
    '{"type":"webauthn.get","challenge":"c","origin":"o","crossOrigin":"true"}',
  ];
  for (const texto of textos) assert.throws(() => lerCliente(montarCliente({ texto })), ErroDeAssinatura, texto);
  assert.throws(() => lerCliente(Uint8Array.of(0x7b, 0xff, 0x7d)), ErroDeAssinatura, 'UTF-8 inválido');
});

// ------------------------------------------------------------ asserção (passkey)

test('passkey: a asserção válida confere', async () => {
  // Mutação: em `conferirPasskey`, conferir sobre autenticador ‖ o começo do cliente, sem o SHA-256 dele.
  const { passkey, esperado, ass } = await cenario();
  assert.equal(await conferir(ass, passkey.chave, esperado), null);
  assert.equal(await conferir(ass, passkey.spki, esperado), null, 'a chave também vale em bytes');
});

test('passkey: UV 0 é recusada', async () => {
  // Mutação: em `conferirPasskey`, não conferir UV.
  const { passkey, esperado, ass } = await cenario({ autenticador: { uv: false } });
  assert.equal(await conferir(ass, passkey.chave, esperado), 'sem-uv');
});

test('passkey: UP 0 é recusada', async () => {
  // Mutação: em `conferirPasskey`, não conferir UP.
  const { passkey, esperado, ass } = await cenario({ autenticador: { up: false } });
  assert.equal(await conferir(ass, passkey.chave, esperado), 'sem-up');
});

test('passkey: outro rpId é recusado', async () => {
  // Mutação: em `conferirPasskey`, não conferir o rpIdHash.
  const { passkey, esperado, ass } = await cenario({ autenticador: { rpId: 'github.io' } });
  assert.equal(await conferir(ass, passkey.chave, esperado), 'rp-id');
  const { passkey: outra, esperado: dela, ass: valida } = await cenario();
  assert.equal(await conferir(valida, outra.chave, dela, { rpId: 'outro.github.io' }), 'rp-id');
});

test('passkey: outra origem é recusada', async () => {
  // Mutação: em `conferirPasskey`, não conferir a origem.
  const { passkey, esperado, ass } = await cenario({ cliente: { origem: 'https://angelointj.github.io.exemplo.com' } });
  assert.equal(await conferir(ass, passkey.chave, esperado), 'origem');
  const { passkey: outra, esperado: dela, ass: valida } = await cenario();
  assert.equal(await conferir(valida, outra.chave, dela, { origem: 'http://angelointj.github.io' }), 'origem');
});

test('passkey: o tipo webauthn.create é recusado', async () => {
  // Mutação: em `conferirPasskey`, não conferir o type do cliente.
  const { passkey, esperado, ass } = await cenario({ cliente: { tipo: 'webauthn.create' } });
  assert.equal(await conferir(ass, passkey.chave, esperado), 'tipo-do-cliente');
});

test('passkey: crossOrigin true é recusado; ausente vale como false', async () => {
  // Mutação: em `conferirPasskey`, não conferir o crossOrigin.
  const { passkey, esperado, ass } = await cenario({ cliente: { crossOrigin: true, extras: { topOrigin: 'https://outro.exemplo' } } });
  assert.equal(await conferir(ass, passkey.chave, esperado), 'cross-origin');
  const sem = await passkey.assinar(esperado, { cliente: { omitir: ['crossOrigin'] } });
  assert.equal(await conferir(sem, passkey.chave, esperado), null);
});

test('passkey: outro desafio (tipo, escala, chave ou t trocados) é recusado', async () => {
  // Mutação: em `conferirPasskey`, não comparar o challenge do cliente com o desafio.
  const { passkey, esperado, ass } = await cenario();
  const outros = {
    tipo: await desafioDe({ tipo: 'responder' }),
    escala: await desafioDe({ escala: 'escala-2' }),
    chave: await desafioDe({ chave: 'pedidos/pd2' }),
    t: await desafioDe({ nucleo: { ...NUCLEO, criado: { ...NUCLEO.criado, t: NUCLEO.criado.t - 1 } } }),
  };
  for (const [trocado, outro] of Object.entries(outros)) {
    assert.notDeepEqual(outro, esperado, trocado);
    assert.equal(await conferir(ass, passkey.chave, outro), 'desafio', trocado);
  }
});

test('passkey: outra chave é recusada', async () => {
  // Mutação: em `conferirPasskey`, devolver null sem chamar o verify.
  const { esperado, ass } = await cenario();
  const outra = await criarAutenticador();
  assert.equal(await conferir(ass, outra.chave, esperado), 'assinatura');
});

test('passkey: um byte trocado em qualquer posição do autenticador, do cliente ou da assinatura é recusado', async () => {
  // Mutação: em `conferirPasskey`, devolver null sem chamar o verify (o byte trocado no contador passa).
  const { passkey, esperado, ass } = await cenario({ cliente: { extras: { other_keys_can_be_added_here: 'x' } } });
  for (const campo of ['autenticador', 'cliente', 'assinatura']) {
    const tamanho = deBase64url(ass[campo]).length;
    for (let indice = 0; indice < tamanho; indice += 1) {
      const motivo = await conferir(trocarByte(ass, campo, indice), passkey.chave, esperado);
      assert.notEqual(motivo, null, `${campo}[${indice}]`);
      assert.ok(MOTIVOS.includes(motivo), motivo);
    }
  }
});

test('passkey: o contador 0 é aceito, e o contador não precisa crescer', async () => {
  // Mutação: em `conferirPasskey`, exigir contador maior que 0.
  const { passkey, esperado, ass } = await cenario({ autenticador: { contador: 0 } });
  assert.equal(await conferir(ass, passkey.chave, esperado), null);
  const cinco = await passkey.assinar(esperado, { autenticador: { contador: 5 } });
  const tres = await passkey.assinar(esperado, { autenticador: { contador: 3 } });
  assert.equal(await conferir(cinco, passkey.chave, esperado), null);
  assert.equal(await conferir(tres, passkey.chave, esperado), null);
});

test('passkey: BS sem BE é recusada; BE e BS juntos, ou só BE, são aceitos', async () => {
  // Mutação: em `conferirPasskey`, não conferir BS sem BE.
  const { passkey, esperado, ass } = await cenario({ autenticador: { be: false, bs: true } });
  assert.equal(await conferir(ass, passkey.chave, esperado), 'bandeiras');
  for (const bandeiras of [{ be: true, bs: true }, { be: true, bs: false }]) {
    assert.equal(await conferir(await passkey.assinar(esperado, { autenticador: bandeiras }), passkey.chave, esperado), null, JSON.stringify(bandeiras));
  }
});

test('passkey: a chave só vale como SPKI P-256 de 91 bytes; comprimida, P-384, Ed25519 e lixo são recusadas', async () => {
  // Mutação: em `importarSpki`, não conferir o tamanho e a cabeça da SPKI (o WebCrypto do Node aceita a
  // comprimida, e outro motor pode recusá-la: os aparelhos discordariam).
  const { passkey, esperado, ass } = await cenario();
  const p384 = new Uint8Array(await crypto.subtle.exportKey('spki', (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-384' }, true, ['sign'])).publicKey));
  const ed25519 = new Uint8Array(await crypto.subtle.exportKey('spki', (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign'])).publicKey));
  const foraDaCurva = passkey.spki.slice();
  foraDaCurva[90] ^= 1;
  const casos = { comprimida: spkiComprimida(passkey.spki), p384, ed25519, foraDaCurva, vazia: new Uint8Array(0), texto: 'não é base64url!', numero: 7 };
  for (const [nome, chave] of Object.entries(casos)) {
    assert.equal(await conferir(ass, typeof chave === 'string' || typeof chave === 'number' ? chave : base64url(chave), esperado), 'chave', nome);
  }
  assert.equal(await conferir(ass, spkiComprimida(passkey.spki), esperado), 'chave', 'comprimida em bytes');
});

test('passkey: assinatura malformada não lança; devolve o motivo', async () => {
  // Mutação: em `conferirPasskey`, deixar subir o ErroDeAssinatura da leitura, em vez de virar motivo.
  const { passkey, esperado, ass } = await cenario();
  const casos = [
    [null, 'malformada'],
    ['texto', 'malformada'],
    [{}, 'malformada'],
    [{ ...ass, tipo: 7 }, 'malformada'],
    [{ ...ass, credencial: 'A'.repeat(15) }, 'malformada'],
    [{ ...ass, credencial: 'A'.repeat(LIMITES.credencialMaxima + 1) }, 'malformada'],
    [{ ...ass, cliente: 'A'.repeat(LIMITES.cliente + 1) }, 'malformada'],
    [{ ...ass, autenticador: 'A'.repeat(LIMITES.autenticador + 1) }, 'malformada'],
    [{ ...ass, assinatura: 'A'.repeat(LIMITES.assinatura + 1) }, 'malformada'],
    [{ ...ass, cliente: `${ass.cliente}=` }, 'malformada'],
    [{ ...ass, cliente: 'A' }, 'malformada'],
    [{ ...ass, autenticador: base64url(montarAutenticador().subarray(0, 36)) }, 'autenticador'],
    [{ ...ass, cliente: base64url(montarCliente({ texto: '[1]' })) }, 'cliente'],
    [{ ...ass, assinatura: base64url(der('3006020101020101').subarray(0, 7)) }, 'der'],
  ];
  for (const [quebrada, motivo] of casos) {
    assert.equal(await conferir(quebrada, passkey.chave, esperado), motivo, JSON.stringify(quebrada)?.slice(0, 60));
  }
});

test('passkey: assinaturas de verdade com r ou s curtos conferem', async () => {
  // Mutação: em `derParaBruta`, completar à direita.
  const passkey = await criarAutenticador();
  const esperado = await desafioDe();
  const achadas = { r: null, s: null };
  for (let tentativa = 0; tentativa < 5000 && !(achadas.r && achadas.s); tentativa += 1) {
    const ass = await passkey.assinar(esperado);
    const bytes = deBase64url(ass.assinatura);
    if (bytes[3] < 32) achadas.r ??= ass; // r com menos de 32 bytes: o primeiro byte era zero
    if (bytes[5 + bytes[3]] < 32) achadas.s ??= ass;
  }
  assert.ok(achadas.r && achadas.s, 'em 5000 assinaturas, uma com r curto e outra com s curto');
  assert.equal(await conferir(achadas.r, passkey.chave, esperado), null, 'r curto');
  assert.equal(await conferir(achadas.s, passkey.chave, esperado), null, 's curto');
});

test('passkey: o desafio, o rpId e a origem do chamador malformados lançam TypeError', async () => {
  // Mutação: em `exigirDesafio`, aceitar desafio de outro tamanho (vira um motivo, e o defeito de quem chama fica calado).
  const { passkey, esperado, ass } = await cenario();
  await assert.rejects(conferir(ass, passkey.chave, esperado.subarray(0, 31)), TypeError);
  await assert.rejects(conferir(ass, passkey.chave, base64url(esperado)), TypeError);
  await assert.rejects(conferir(ass, passkey.chave, esperado, { rpId: '' }), TypeError);
  await assert.rejects(conferirPasskey({ ass, chave: passkey.chave, desafio: esperado, rpId: RP_ID }), TypeError, 'sem origem');
});

// ------------------------------------------------------------- chave de software

test('chave: a assinatura de uma chave de software confere', async () => {
  // Mutação: em `conferirChave`, conferir sobre o SHA-256 do desafio, e não sobre o desafio.
  const esperado = await desafioDe({ tipo: 'registro', chave: 'credenciais/abc' });
  for (const papel of ['convite', 'servico', 'recuperacao']) {
    const chave = await criarChaveDeSoftware(papel);
    const ass = await chave.assinar(esperado);
    assert.equal(await conferirChave({ ass, chave: chave.chave, desafio: esperado }), true, papel);
    assert.equal(await conferirChave({ ass, chave: chave.spki, desafio: esperado }), true, `${papel}, chave em bytes`);
  }
});

test('chave: outra chave, outro desafio e um byte trocado dão false', async () => {
  // Mutação: em `conferirChave`, devolver true sem chamar o verify.
  const esperado = await desafioDe({ tipo: 'selo', chave: 'selos/c1' });
  const chave = await criarChaveDeSoftware('servico');
  const ass = await chave.assinar(esperado, { tipo: 'selo' });
  const outra = await criarChaveDeSoftware('servico');
  assert.equal(await conferirChave({ ass, chave: outra.chave, desafio: esperado }), false, 'outra chave');
  assert.equal(await conferirChave({ ass, chave: chave.chave, desafio: await desafioDe({ tipo: 'selo', chave: 'selos/c2' }) }), false, 'outro desafio');
  for (const indice of [0, 31, 32, 63]) {
    assert.equal(await conferirChave({ ass: trocarByte(ass, 'assinatura', indice), chave: chave.chave, desafio: esperado }), false, `byte ${indice}`);
  }
});

test('chave: papel desconhecido, tamanho errado e lixo dão false, sem lançar', async () => {
  // Mutação: em `conferirChave`, aceitar qualquer papel em `ass.chave`.
  const esperado = await desafioDe({ tipo: 'convite', chave: 'convites/c1' });
  const chave = await criarChaveDeSoftware('convite');
  const ass = await chave.assinar(esperado, { tipo: 'convite' });
  const casos = [
    { ...ass, chave: 'passkey' },
    { ...ass, chave: undefined },
    { ...ass, tipo: '' },
    { ...ass, assinatura: ass.assinatura.slice(0, -2) },
    { ...ass, assinatura: base64url(brutaComDer(deBase64url(ass.assinatura))) },
    null,
    'texto',
  ];
  for (const quebrada of casos) {
    assert.equal(await conferirChave({ ass: quebrada, chave: chave.chave, desafio: esperado }), false, JSON.stringify(quebrada)?.slice(0, 60));
  }
  assert.equal(await conferirChave({ ass, chave: spkiComprimida(chave.spki), desafio: esperado }), false, 'SPKI comprimida');
  await assert.rejects(conferirChave({ ass, chave: chave.chave, desafio: esperado.subarray(1) }), TypeError);
});

/** A r‖s embrulhada num DER de mentira: 64 bytes viram 70, e o tamanho já não é o de r‖s. */
function brutaComDer(bruta) {
  return juntar(Uint8Array.of(0x30, 68, 0x02, 32), bruta.subarray(0, 32), Uint8Array.of(0x02, 32), bruta.subarray(32));
}

// ------------------------------------------------------------------ domínio puro

/**
 * Roda `chamar` com o relógio, o sorteio e a assinatura do WebCrypto
 * lançando: o módulo só pode usar digest, importKey e verify (R12).
 */
async function semRelogioSorteioNemAssinatura(chamar) {
  const DataOriginal = globalThis.Date;
  const sortear = Math.random;
  const { subtle } = globalThis.crypto;
  const proibir = (nome) => () => { throw new Error(`${nome} é proibido em dominio/`); };
  class DataVigiada extends DataOriginal {
    constructor(...argumentos) {
      if (argumentos.length === 0) throw new Error('new Date() sem argumento lê o relógio');
      super(...argumentos);
    }

    static now() {
      throw new Error('Date.now() lê o relógio');
    }
  }
  const metodos = ['sign', 'generateKey', 'encrypt', 'decrypt', 'deriveBits', 'deriveKey', 'exportKey', 'wrapKey', 'unwrapKey'];
  globalThis.Date = DataVigiada;
  Math.random = proibir('Math.random()');
  globalThis.crypto.getRandomValues = proibir('crypto.getRandomValues()');
  globalThis.crypto.randomUUID = proibir('crypto.randomUUID()');
  for (const metodo of metodos) subtle[metodo] = proibir(`crypto.subtle.${metodo}()`);
  try {
    return await chamar();
  } finally {
    globalThis.Date = DataOriginal;
    Math.random = sortear;
    delete globalThis.crypto.getRandomValues;
    delete globalThis.crypto.randomUUID;
    for (const metodo of metodos) delete subtle[metodo];
  }
}

test('pureza: o arnês lança no relógio, no sorteio e no sign, e devolve tudo no fim', async () => {
  // Confere o instrumento antes de confiar nele.
  await semRelogioSorteioNemAssinatura(async () => {
    assert.throws(() => Date.now(), /relógio/);
    assert.throws(() => new Date(), /relógio/);
    assert.throws(() => Math.random(), /proibido/);
    assert.throws(() => crypto.getRandomValues(new Uint8Array(1)), /proibido/);
    assert.throws(() => crypto.subtle.sign(), /proibido/);
    assert.equal(new Date(2027, 0, 1).getFullYear(), 2027);
    assert.equal((await crypto.subtle.digest('SHA-256', new Uint8Array(0))).byteLength, 32);
  });
  assert.equal(typeof Date.now(), 'number');
  assert.equal(crypto.getRandomValues(new Uint8Array(4)).length, 4);
  assert.equal(typeof crypto.subtle.sign, 'function');
});

test('pureza: assinatura.js não lê o relógio, não sorteia, não assina e não toca em DOM nem rede', async () => {
  // Mutação: um Date.now() em `desafio`.
  const { passkey, esperado, ass } = await cenario();
  const chave = await criarChaveDeSoftware('recuperacao');
  const assDaChave = await chave.assinar(esperado);
  await semRelogioSorteioNemAssinatura(async () => {
    assert.equal(typeof await resumo(NUCLEO), 'string');
    assert.equal((await desafioDe()).length, 32);
    lerAutenticador(deBase64url(ass.autenticador));
    lerCliente(deBase64url(ass.cliente));
    derParaBruta(deBase64url(ass.assinatura));
    assert.equal(await conferir(ass, passkey.chave, esperado), null);
    assert.equal(await conferirChave({ ass: assDaChave, chave: chave.chave, desafio: esperado }), true);
  });
  // O que o arnês não alcança: o código lido como texto. Só digest, importKey e verify do WebCrypto, e nada de
  // DOM, armazenamento ou rede (os comentários ficam de fora da leitura).
  const codigo = readFileSync(new URL('../app/js/dominio/assinatura.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const doSubtle = new Set([...codigo.matchAll(/subtle\.(\w+)/g)].map((achado) => achado[1]));
  assert.deepEqual([...doSubtle].sort(), ['digest', 'importKey', 'verify']);
  assert.doesNotMatch(codigo, /\b(document|window|navigator|localStorage|sessionStorage|indexedDB|fetch|XMLHttpRequest|getRandomValues|randomUUID|Math\.random|Date|performance|setTimeout|setInterval)\b/);
});

test('MOTIVOS e LIMITES: os motivos são textos distintos, e os limites são os do formato 4', () => {
  // Mutação: em LIMITES, a credencial máxima com 1024 caracteres.
  assert.equal(new Set(MOTIVOS).size, MOTIVOS.length);
  assert.ok(Object.isFrozen(MOTIVOS) && Object.isFrozen(LIMITES));
  assert.deepEqual(LIMITES, { credencialMinima: 16, credencialMaxima: 1366, cliente: 2732, autenticador: 1366, assinatura: 96, junto: 64 });
});
