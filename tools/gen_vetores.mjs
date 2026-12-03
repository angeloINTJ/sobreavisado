#!/usr/bin/env node
/**
 * gen_vetores.mjs — escreve em tests/vetores/ as respostas do JavaScript que
 * o Java do widget precisa repetir.
 *
 * POR QUE EXISTE
 * --------------
 * O widget Android lê o mesmo envelope, o mesmo convite e responde a mesma
 * pergunta ("quem está de sobreaviso agora, até quando, e a semana") que o
 * PWA, numa outra linguagem. Duas implementações da mesma regra divergem em
 * silêncio. Aqui o JavaScript, que é a referência testada, grava entradas e
 * respostas, e android/testar.sh confere o Java contra elas no JVM.
 *
 * Os vetores são GERADOS: não edite tests/vetores/ à mão. Mudou a regra no
 * JavaScript, rode de novo e o Java tem de acompanhar.
 *
 * USO
 * ---
 *   node tools/gen_vetores.mjs
 *
 * A cifra usa chave e iv fixos (só aqui; o app sorteia os dois), para os
 * vetores não mudarem a cada execução.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DADO_ADICIONAL } from '../app/js/dados/cripto.js';
import { paraBase64, paraBase64Url } from '../app/js/dominio/base64.js';
import { criarConvite } from '../app/js/dominio/convite.js';
import { chaveDe } from '../app/js/dominio/datas.js';
import { plantaoAgora, semana } from '../app/js/dominio/plantao.js';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = join(RAIZ, 'tests/vetores');

/** Um Date local em "AAAA-MM-DDTHH:MM", sem fuso: o LocalDateTime do Java. */
function horaLocal(data) {
  const doisDigitos = (n) => String(n).padStart(2, '0');
  return `${chaveDe(data)}T${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`;
}

/** "AAAA-MM-DDTHH:MM" para um Date local. */
function deHoraLocal(texto) {
  const [dia, hora] = texto.split('T');
  const [ano, mes, d] = dia.split('-').map(Number);
  const [h, m] = hora.split(':').map(Number);
  return new Date(ano, mes - 1, d, h, m);
}

const dia = (p, t = 1) => ({ p, t, por: 'vetor' });
const pessoa = (nome, ordem, extra = {}) => ({ nome, telefone: '', foto: null, ordem, removida: false, t: 1, por: 'vetor', ...extra });

/** A escala dos vetores: blocos de tamanhos variados, um buraco, ninguém explícito e uma virada de ano. */
const DOCUMENTO = {
  formato: 1,
  pessoas: {
    ana: pessoa('Ana', 0, { telefone: '5511911110001' }),
    bruno: pessoa('Bruno', 1),
    carla: pessoa('Carla', 2),
    velho: pessoa('Velho', 3, { removida: true }),
  },
  dias: {
    '2026-11-30': dia('carla'),
    '2026-12-01': dia('ana'),
    '2026-12-02': dia('ana'),
    '2026-12-03': dia('bruno'),
    '2026-12-04': dia('bruno'),
    '2026-12-05': dia('carla'),
    '2026-12-06': dia('carla'),
    '2026-12-08': dia(null),
    '2026-12-09': dia('velho'),
    '2026-12-30': dia('ana'),
    '2026-12-31': dia('bruno'),
    '2027-01-01': dia('bruno'),
    '2027-01-02': dia('carla'),
  },
  ajustes: { horaPassagem: '08:00', primeiroDia: 1, t: 1, por: 'vetor' },
  modelo: null,
};

/** Os instantes perguntados: em volta de cada passagem, num buraco e na virada do ano. */
const INSTANTES = [
  ['2026-12-03T07:59', '08:00', 1],
  ['2026-12-03T08:00', '08:00', 1],
  ['2026-12-01T00:00', '08:00', 1],
  ['2026-12-06T20:00', '08:00', 1],
  ['2026-12-07T09:00', '08:00', 1],
  ['2026-12-08T07:00', '08:00', 0],
  ['2026-12-09T12:00', '08:00', 1],
  ['2026-12-31T07:59', '08:00', 1],
  ['2027-01-01T23:00', '08:00', 0],
  ['2027-01-02T08:00', '08:00', 1],
  ['2026-12-03T00:00', '00:00', 1],
  ['2026-12-02T23:59', '00:00', 1],
  ['2026-12-05T06:30', '06:30', 0],
  ['2026-11-15T12:00', '08:00', 1],
];

function vetoresDePlantao() {
  const casos = INSTANTES.map(([agora, horaPassagem, primeiroDia]) => {
    const data = deHoraLocal(agora);
    const resposta = plantaoAgora(DOCUMENTO, data, { horaPassagem });
    const hoje = chaveDe(data);
    return {
      agora, horaPassagem, primeiroDia,
      esperado: {
        dia: resposta.dia,
        pessoa: resposta.pessoa,
        desde: resposta.desde,
        ate: resposta.ate,
        fimEm: resposta.fimEm ? horaLocal(resposta.fimEm) : null,
        proxima: resposta.proxima,
        semana: semana(DOCUMENTO, hoje, hoje, primeiroDia).map(({ chave, pessoa: p, hoje: h }) => ({ chave, pessoa: p, hoje: h })),
      },
    };
  });
  return { limite: 62, documento: DOCUMENTO, casos };
}

async function vetoresDeCripto() {
  const chave = Uint8Array.from({ length: 32 }, (_, indice) => indice * 7 + 3);
  const iv = Uint8Array.from({ length: 12 }, (_, indice) => 200 - indice);
  const texto = JSON.stringify({ formato: 1, pessoas: { ana: { nome: 'Conceição Araújo' } }, dias: { '2026-12-01': { p: 'ana', t: 1, por: 'vetor' } } });
  const chaveWeb = await crypto.subtle.importKey('raw', chave, 'AES-GCM', false, ['encrypt']);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(DADO_ADICIONAL) }, chaveWeb, new TextEncoder().encode(texto),
  ));
  const envelope = { formato: 1, iv: paraBase64(iv), dados: paraBase64(cifrado) };
  const adulterado = Uint8Array.from(cifrado);
  adulterado[5] ^= 1;
  return {
    dadoAdicional: DADO_ADICIONAL,
    chave: paraBase64Url(chave),
    envelope,
    texto,
    recusados: [
      { motivo: 'byte trocado', envelope: { ...envelope, dados: paraBase64(adulterado) } },
      { motivo: 'outra chave', chave: paraBase64Url(Uint8Array.from({ length: 32 }, () => 9)), envelope },
    ],
  };
}

function vetoresDeConvite() {
  const dados = {
    dono: 'angeloINTJ',
    repo: 'sobreavisado-dados',
    caminho: 'escala.json',
    token: 'github_pat_11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJ',
    chave: paraBase64Url(Uint8Array.from({ length: 32 }, (_, indice) => indice)),
    app: 'https://angelointj.github.io/sobreavisado/',
  };
  const codificar = (objeto) => paraBase64Url(new TextEncoder().encode(JSON.stringify(objeto)));
  return {
    validos: [
      { codigo: criarConvite(dados), esperado: dados },
      { codigo: criarConvite({ ...dados, caminho: `${'a/'.repeat(127)}b` }), esperado: { ...dados, caminho: `${'a/'.repeat(127)}b` } },
    ],
    recusados: [
      { motivo: 'não é base64', codigo: 'isto não é um convite' },
      { motivo: 'versão mais nova', codigo: codificar({ ...dados, v: 99 }) },
      { motivo: 'sem token', codigo: codificar({ v: 1, ...dados, token: '' }) },
      { motivo: 'chave curta', codigo: codificar({ v: 1, ...dados, chave: 'abc' }) },
      { motivo: 'app sem https', codigo: codificar({ v: 1, ...dados, app: 'http://exemplo.com/' }) },
      { motivo: 'caminho que sobe de pasta', codigo: codificar({ v: 1, ...dados, caminho: '../fora.json' }) },
      { motivo: 'caminho com 256 caracteres', codigo: codificar({ v: 1, ...dados, caminho: `${'a/'.repeat(127)}bc` }) },
      { motivo: 'caminho com pasta vazia', codigo: codificar({ v: 1, ...dados, caminho: 'a//b' }) },
      { motivo: 'caminho com milhares de pastas (estourava a pilha no Java)', codigo: codificar({ v: 1, ...dados, caminho: `${'a/'.repeat(20000)}b` }) },
    ],
  };
}

async function principal() {
  mkdirSync(SAIDA, { recursive: true });
  const escrever = (nome, conteudo) => {
    writeFileSync(join(SAIDA, nome), `${JSON.stringify(conteudo, null, 2)}\n`);
    console.log(`tests/vetores/${nome}`);
  };
  escrever('plantao.json', vetoresDePlantao());
  escrever('cripto.json', await vetoresDeCripto());
  escrever('convite.json', vetoresDeConvite());
}

principal().catch((erro) => { console.error(erro); process.exit(1); });
