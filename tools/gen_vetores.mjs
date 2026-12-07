#!/usr/bin/env node
/**
 * gen_vetores.mjs — escreve em tests/vetores/ as respostas do JavaScript que
 * o Java do widget precisa repetir.
 *
 * POR QUE EXISTE
 * --------------
 * O widget Android lê o mesmo envelope, o mesmo convite e responde a mesma
 * pergunta ("quem está de sobreaviso agora, até quando, e a semana") que o
 * PWA, numa outra linguagem; e decide pela mesma regra de leitura
 * (leituraExigida) se consegue ler um documento. Duas implementações da mesma
 * regra divergem em silêncio. Aqui o JavaScript, que é a referência testada,
 * grava entradas e respostas, e android/testar.sh confere o Java contra elas
 * no JVM.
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
import { isDeepStrictEqual } from 'node:util';

import { DADO_ADICIONAL } from '../app/js/dados/cripto.js';
import { paraBase64, paraBase64Url } from '../app/js/dominio/base64.js';
import { criarConvite } from '../app/js/dominio/convite.js';
import { chaveDe, primeiroDiaDoMes, somarDias, ultimoDiaDoMes } from '../app/js/dominio/datas.js';
import { leituraExigida } from '../app/js/dominio/escala.js';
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
  // A semana modelo dos formatos 1 e 2, que o formato 3 tirou: o documento é do formato 1, e o widget nunca a leu.
  modelo: null,
};

const carimbo = (t) => ({ t, por: 'vetor' });

/**
 * Os dias de um mês INTEIRO como { dia: idPessoa ou null }: parte do que o
 * DOCUMENTO tem (dia sem registro é ninguém) e aplica as `trocas`.
 */
function mesInteiro(ano, mes, trocas = {}) {
  const dias = {};
  const ultimo = ultimoDiaDoMes(ano, mes);
  for (let chave = primeiroDiaDoMes(ano, mes); chave <= ultimo; chave = somarDias(chave, 1)) {
    dias[chave] = chave in trocas ? trocas[chave] : (DOCUMENTO.dias[chave]?.p ?? null);
  }
  return dias;
}

/** Os dias que uma proposta dá a uma pessoa. */
const diasDe = (proposta, id) => Object.entries(proposta.dias).filter(([, p]) => p === id).map(([chave]) => chave);

/**
 * A proposta pendente de dezembro: muda dias DENTRO do intervalo dos casos (o
 * bloco do Bruno passa para a Carla, um dia sem ninguém ganha dona, nasce um
 * bloco novo). Se o widget a lesse como escala, responderia outra coisa em
 * vários casos: é ela que prova que ele a ignora. conferirDocumentoFormato2
 * confere, ao gerar, que ela de fato mudaria respostas.
 */
const PROPOSTA_DE_DEZEMBRO = {
  autor: 'ana',
  dias: mesInteiro(2026, 12, {
    '2026-12-03': 'carla', '2026-12-04': 'carla',
    '2026-12-07': 'ana',
    '2026-12-10': 'bruno', '2026-12-11': 'bruno', '2026-12-12': 'bruno',
  }),
  base: mesInteiro(2026, 12),
  estado: 'pendente',
  ...carimbo(7),
};

/**
 * O mesmo documento no formato 2: as MESMAS pessoas, dias, ajustes e modelo, e
 * as coleções que o widget não lê (pedidos, propostas, aceites e ausências).
 * Diz `leitura: 1`, a menor versão de leitor capaz de ler pessoas, dias e
 * ajustes: o widget o lê e dá as mesmas respostas que dá ao DOCUMENTO. Não
 * passa por normalizarDocumento, que hoje o recusaria. Os registros são de
 * exemplo, no esquema planejado para o formato 2, e combinam com os dias: um
 * pedido aceito já está neles (a Ana ficou com o dia 30 e o Bruno com o 31).
 */
const DOCUMENTO_FORMATO_2 = {
  formato: 2,
  leitura: 1,
  pessoas: DOCUMENTO.pessoas,
  dias: DOCUMENTO.dias,
  ajustes: DOCUMENTO.ajustes,
  modelo: DOCUMENTO.modelo,
  pedidos: {
    'ped-1': { de: 'carla', para: 'ana', entrega: ['2026-12-06'], recebe: ['2026-12-02'], estado: 'pendente', ...carimbo(2) },
    'ped-2': { de: 'bruno', para: 'carla', entrega: ['2026-12-04'], recebe: ['2026-12-05'], estado: 'recusado', ...carimbo(3) },
    'ped-3': { de: 'ana', para: 'bruno', entrega: ['2026-12-31'], recebe: ['2026-12-30'], estado: 'aceito', ...carimbo(4) },
    'ped-4': { de: 'bruno', para: 'carla', entrega: ['2027-01-01'], recebe: ['2027-01-02'], estado: 'cancelado', ...carimbo(5) },
  },
  propostas: {
    '2026-11': {
      autor: 'carla', dias: mesInteiro(2026, 11), base: mesInteiro(2026, 11, { '2026-11-30': null }), estado: 'efetiva', ...carimbo(6),
    },
    '2026-12': PROPOSTA_DE_DEZEMBRO,
    '2027-01': {
      autor: 'ana',
      dias: mesInteiro(2027, 1, { '2027-01-01': 'ana', '2027-01-02': 'ana' }),
      base: mesInteiro(2027, 1),
      estado: 'descartada',
      ...carimbo(8),
    },
  },
  aceites: {
    '2026-12/ana': { dias: diasDe(PROPOSTA_DE_DEZEMBRO, 'ana'), ...carimbo(9) },
    '2026-12/carla': { dias: diasDe(PROPOSTA_DE_DEZEMBRO, 'carla'), ...carimbo(10) },
  },
  ausencias: {
    'aus-1': { pessoa: 'carla', inicio: '2026-12-14', fim: '2026-12-20', tipo: 'ferias', removida: false, ...carimbo(11) },
    'aus-2': { pessoa: 'ana', inicio: '2026-12-24', fim: '2026-12-26', tipo: 'indisponivel', removida: false, ...carimbo(12) },
  },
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

/** O que o JavaScript responde para um instante, no formato dos vetores: o bloco de plantaoAgora e a semana. */
function respostaDe(documento, agora, horaPassagem, primeiroDia) {
  const data = deHoraLocal(agora);
  const resposta = plantaoAgora(documento, data, { horaPassagem });
  const hoje = chaveDe(data);
  return {
    dia: resposta.dia,
    pessoa: resposta.pessoa,
    desde: resposta.desde,
    ate: resposta.ate,
    fimEm: resposta.fimEm ? horaLocal(resposta.fimEm) : null,
    proxima: resposta.proxima,
    semana: semana(documento, hoje, hoje, primeiroDia).map(({ chave, pessoa: p, hoje: h }) => ({ chave, pessoa: p, hoje: h })),
  };
}

/**
 * Confere, ao gerar, o que o vetor do formato 2 promete. Primeiro: o
 * JavaScript dá a ele as mesmas respostas que dá ao DOCUMENTO (as coleções
 * novas não entram na conta). Depois: a proposta pendente MUDARIA alguma
 * resposta se fosse lida como escala; sem isso o vetor não provaria que o
 * widget a ignora.
 */
function conferirDocumentoFormato2(casos) {
  const comAProposta = { ...DOCUMENTO, dias: { ...DOCUMENTO.dias } };
  for (const [chave, p] of Object.entries(PROPOSTA_DE_DEZEMBRO.dias)) comAProposta.dias[chave] = dia(p);

  let mudariam = 0;
  for (const { agora, horaPassagem, primeiroDia, esperado } of casos) {
    if (!isDeepStrictEqual(respostaDe(DOCUMENTO_FORMATO_2, agora, horaPassagem, primeiroDia), esperado)) {
      throw new Error(`o documento do formato 2 deu outra resposta que o DOCUMENTO em ${agora}`);
    }
    if (!isDeepStrictEqual(respostaDe(comAProposta, agora, horaPassagem, primeiroDia), esperado)) mudariam += 1;
  }
  if (mudariam === 0) throw new Error('a proposta pendente não muda nenhuma resposta: o vetor não provaria que o widget a ignora');
}

function vetoresDePlantao() {
  const casos = INSTANTES.map(([agora, horaPassagem, primeiroDia]) => ({
    agora, horaPassagem, primeiroDia,
    esperado: respostaDe(DOCUMENTO, agora, horaPassagem, primeiroDia),
  }));
  conferirDocumentoFormato2(casos);
  return { limite: 62, documento: DOCUMENTO, documentoFormato2: DOCUMENTO_FORMATO_2, casos };
}

/** A versão de leitor do widget (Escala.LEITURA): ele recusa o documento que exige mais que isso. */
const LEITURA_DO_WIDGET = 1;

/**
 * Documentos com `formato` e `leitura` de todo jeito, e o que o widget faz com
 * cada um: lê (aceito) ou recusa. `exigida` é o que leituraExigida respondeu,
 * para o Java conferir o número e não só o aceite.
 */
function vetoresDeLeitura() {
  const doc = (campos) => ({ ...campos, pessoas: {}, dias: {} });
  const casos = [
    ['sem formato nem leitura', doc({})],
    ['formato 1', doc({ formato: 1 })],
    ['formato 2 sem leitura', doc({ formato: 2 })],
    ['formato 2 com leitura 1', doc({ formato: 2, leitura: 1 })],
    ['formato 3 com leitura 1', doc({ formato: 3, leitura: 1 })],
    ['formato 5 com leitura 1', doc({ formato: 5, leitura: 1 })],
    ['formato 6 com leitura 1', doc({ formato: 6, leitura: 1 })],
    ['formato 7 com leitura 1', doc({ formato: 7, leitura: 1 })],
    ['formato 2 com leitura 2', doc({ formato: 2, leitura: 2 })],
    ['formato 2 com leitura em texto (string)', doc({ formato: 2, leitura: '1' })],
    ['formato 2 com leitura quebrada (1.5)', doc({ formato: 2, leitura: 1.5 })],
    // Texto e número quebrado também não viram a leitura exigida: vale o formato.
    ['formato 1 com leitura em texto (string)', doc({ formato: 1, leitura: '2' })],
    ['formato 1 com leitura quebrada (1.5)', doc({ formato: 1, leitura: 1.5 })],
    // Abaixo de 1 não conta: um documento corrompido não destrava um formato novo.
    ['formato 99 com leitura 0', doc({ formato: 99, leitura: 0 })],
    ['formato 2 com leitura negativa', doc({ formato: 2, leitura: -1 })],
    ['formato 0 sem leitura', doc({ formato: 0 })],
  ].map(([motivo, documento]) => {
    const exigida = leituraExigida(documento);
    return { motivo, documento, exigida, aceito: exigida <= LEITURA_DO_WIDGET };
  });
  return { leituraDoWidget: LEITURA_DO_WIDGET, casos };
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
  const extra = {
    dono: dados.dono,
    repo: dados.repo,
    caminho: 'predial.json',
    token: dados.token,
    chave: dados.chave,
    equipe: 'Predial',
  };
  const multi = { ...dados, equipe: 'Eletrônica', ver: [extra] };
  const comId = { ...dados, id: 'convite1', equipe: 'Eletrônica', ver: [{ ...extra, id: 'convite1' }] };
  return {
    validos: [
      { codigo: criarConvite(dados), esperado: dados },
      { codigo: criarConvite({ ...dados, caminho: `${'a/'.repeat(127)}b` }), esperado: { ...dados, caminho: `${'a/'.repeat(127)}b` } },
      { codigo: criarConvite(multi), esperado: multi },
      { codigo: criarConvite(comId), esperado: comId },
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
  escrever('leitura.json', vetoresDeLeitura());
}

principal().catch((erro) => { console.error(erro); process.exit(1); });
