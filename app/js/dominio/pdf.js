/**
 * pdf.js — geração pura de planilha mensal em PDF A4 (sem dependências externas).
 *
 * Monta um PDF 1.4 válido com fontes Type1 (/Helvetica e /Helvetica-Bold em
 * /WinAnsiEncoding) e tabela dinâmica de 3 colunas (Dia, Dia da semana, Nome)
 * ajustada exatamente para 28, 29, 30 ou 31 dias em uma única página A4.
 */
import { diaDaSemana, diasDoMes } from './datas.js';
import { nomeDe } from './escala.js';
import { pessoaDoDia } from './plantao.js';
import { tituloDoMes } from './textos.js';

const DIAS_SEMANA_COMPLETOS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

const WINANSI_EXTRAS = new Map([
  [0x20AC, 0x80],
  [0x201A, 0x82],
  [0x0192, 0x83],
  [0x201E, 0x84],
  [0x2026, 0x85],
  [0x2020, 0x86],
  [0x2021, 0x87],
  [0x02C6, 0x88],
  [0x2030, 0x89],
  [0x0160, 0x8A],
  [0x2039, 0x8B],
  [0x0152, 0x8C],
  [0x017D, 0x8E],
  [0x2018, 0x91],
  [0x2019, 0x92],
  [0x201C, 0x93],
  [0x201D, 0x94],
  [0x2022, 0x95],
  [0x2013, 0x96],
  [0x2014, 0x97],
  [0x02DC, 0x98],
  [0x2122, 0x99],
  [0x0161, 0x9A],
  [0x203A, 0x9B],
  [0x0153, 0x9C],
  [0x017E, 0x9E],
  [0x0178, 0x9F],
]);

function byteWinAnsi(codigo) {
  if (codigo >= 0x20 && codigo <= 0x7E) return codigo;
  if (codigo >= 0xA0 && codigo <= 0xFF) return codigo;
  return WINANSI_EXTRAS.get(codigo) ?? 0x3F;
}

/**
 * Codifica um texto em literal PDF compatível com /WinAnsiEncoding.
 * @param {unknown} valor
 * @returns {string}
 */
export function codificarPdfTexto(valor) {
  const texto = String(valor ?? '').replace(/[\r\n\t]+/g, ' ');
  let saida = '(';
  for (const caractere of texto) {
    const byte = byteWinAnsi(caractere.codePointAt(0) ?? 0x3F);
    if (byte === 0x28 || byte === 0x29 || byte === 0x5C) {
      saida += `\\${String.fromCharCode(byte)}`;
    } else if (byte >= 0x20 && byte <= 0x7E) {
      saida += String.fromCharCode(byte);
    } else {
      saida += `\\${byte.toString(8).padStart(3, '0')}`;
    }
  }
  return `${saida})`;
}

/**
 * Monta as linhas da planilha mensal (28, 29, 30 ou 31 dias).
 * @param {object} documento
 * @param {number} ano
 * @param {number} mes 1..12
 * @returns {Array<{dia: string, chave: string, diaSemana: string, nome: string, fimDeSemana: boolean}>}
 */
export function linhasDaPlanilhaMensal(documento, ano, mes) {
  const chaveMes = `${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}`;
  return diasDoMes(chaveMes).map((chave) => {
    const semana = diaDaSemana(chave);
    const pessoa = pessoaDoDia(documento, chave);
    return {
      dia: chave.slice(8, 10),
      chave,
      diaSemana: DIAS_SEMANA_COMPLETOS[semana],
      nome: pessoa ? nomeDe(documento, pessoa) : '',
      fimDeSemana: semana === 0 || semana === 6,
    };
  });
}

/**
 * Gera um nome de arquivo limpo para o PDF exportado.
 * @param {string} equipe
 * @param {number} ano
 * @param {number} mes
 * @returns {string}
 */
export function nomeDoArquivoPdf(equipe, ano, mes) {
  const slug = String(equipe ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = slug || 'escala';
  return `${base}-${String(ano).padStart(4, '0')}-${String(mes).padStart(2, '0')}.pdf`;
}

function truncarTexto(texto, maximo) {
  const limpo = String(texto ?? '').trim();
  if (limpo.length <= maximo) return limpo;
  return `${limpo.slice(0, Math.max(1, maximo - 1)).trimEnd()}…`;
}

/**
 * Gera os bytes de um PDF 1.4 A4 com a planilha mensal de sobreaviso.
 * @param {object} opcoes
 * @param {object} opcoes.documento
 * @param {number} opcoes.ano
 * @param {number} opcoes.mes
 * @param {string} [opcoes.equipe]
 * @param {{tipo?: 'padrao'|'empresa', titulo?: string, codigo?: string, revisao?: string, telefone?: string}} [opcoes.modelo]
 * @returns {Uint8Array}
 */
export function gerarPdfMensal({ documento, ano, mes, equipe = '', modelo = {} }) {
  const largura = 595.28;
  const altura = 841.89;
  const margem = 36;
  const larguraUtil = largura - margem * 2;
  const tipo = modelo?.tipo === 'empresa' ? 'empresa' : 'padrao';
  const tituloPlanilha = truncarTexto(modelo?.titulo || 'Escala Mensal de Sobreaviso', 56);
  const codigo = truncarTexto(modelo?.codigo || '', 28);
  const revisao = truncarTexto(modelo?.revisao || '', 16);
  const telefone = truncarTexto(modelo?.telefone || '', 36);
  const nomeEquipe = truncarTexto(equipe || 'Principal', 42);
  const mesAno = tituloDoMes(ano, mes);
  const linhas = linhasDaPlanilhaMensal(documento, ano, mes);

  const ops = [];
  const f = (n) => Number(n).toFixed(2);
  const texto = (fonte, tamanho, x, y, valor, cinza = 0.08) => {
    ops.push(`BT /${fonte} ${tamanho} Tf ${cinza} g ${f(x)} ${f(y)} Td ${codificarPdfTexto(valor)} Tj ET`);
  };
  const retangulo = (x, y, w, h, { preenchimento = null, borda = 0.5, cinzaBorda = 0.25 } = {}) => {
    if (preenchimento !== null) {
      ops.push(`${preenchimento} rg ${f(x)} ${f(y)} ${f(w)} ${f(h)} re f`);
    }
    if (borda > 0) {
      ops.push(`${borda} w ${cinzaBorda} G ${f(x)} ${f(y)} ${f(w)} ${f(h)} re S`);
    }
  };
  const linha = (x1, y1, x2, y2, espessura = 0.5, cinza = 0.25) => {
    ops.push(`${espessura} w ${cinza} G ${f(x1)} ${f(y1)} m ${f(x2)} ${f(y2)} l S`);
  };

  let topoY = altura - margem;

  if (tipo === 'empresa') {
    const altPrincipal = 56;
    const altTelefone = 22;
    const altTotalCab = altPrincipal + altTelefone;
    const yBaseCab = topoY - altTotalCab;
    const largLogo = 108;
    const largQualidade = 136;
    const xCentro = margem + largLogo;
    const largCentro = larguraUtil - largLogo - largQualidade;
    const xQualidade = xCentro + largCentro;

    retangulo(margem, yBaseCab, larguraUtil, altTotalCab, { borda: 0.75, cinzaBorda: 0.2 });
    linha(margem, yBaseCab + altTelefone, margem + larguraUtil, yBaseCab + altTelefone, 0.75, 0.2);
    linha(xCentro, yBaseCab + altTelefone, xCentro, topoY, 0.5, 0.25);
    linha(xQualidade, yBaseCab + altTelefone, xQualidade, topoY, 0.5, 0.25);
    linha(xQualidade, yBaseCab + altTelefone + altPrincipal / 2, margem + larguraUtil, yBaseCab + altTelefone + altPrincipal / 2, 0.5, 0.25);

    texto('F2', 10, margem + 10, topoY - 26, 'LOGO', 0.45);
    texto('F1', 8, margem + 10, topoY - 38, 'Qualidade', 0.45);
    texto('F2', 13, xCentro + 12, topoY - 32, tituloPlanilha);
    texto('F1', 9, xQualidade + 8, topoY - 18, `Código: ${codigo || '—'}`);
    texto('F1', 9, xQualidade + 8, topoY - 45, `Revisão: ${revisao || '—'}`);
    texto('F2', 9.5, margem + 10, yBaseCab + 7, `Telefone de sobreaviso: ${telefone || '—'}`);

    topoY = yBaseCab - 14;
    // Duas linhas acima da tabela: Equipe e Mês/Ano.
    texto('F2', 11, margem, topoY, `Equipe: ${nomeEquipe}`);
    topoY -= 16;
    texto('F2', 11, margem, topoY, `Mês / Ano: ${mesAno}`);
    topoY -= 12;
  } else {
    texto('F2', 16, margem, topoY - 14, tituloPlanilha);
    topoY -= 32;
    texto('F2', 11, margem, topoY, `Equipe: ${nomeEquipe}`);
    topoY -= 16;
    texto('F1', 10.5, margem, topoY, `Mês / Ano: ${mesAno}`);
    if (telefone) {
      texto('F1', 10.5, margem + 250, topoY, `Telefone de sobreaviso: ${telefone}`);
    }
    topoY -= 14;
  }

  // Tabela de 3 colunas: Dia | Dia da semana | Nome
  const altCabTabela = 22;
  const alturaDisponivel = topoY - margem - altCabTabela;
  const altLinha = Math.min(20, Math.max(15, alturaDisponivel / linhas.length));
  const colDia = 52;
  const colSemana = 135;
  const colNome = larguraUtil - colDia - colSemana;

  const yCab = topoY - altCabTabela;
  retangulo(margem, yCab, larguraUtil, altCabTabela, { preenchimento: '0.90 0.90 0.90', borda: 0.75, cinzaBorda: 0.2 });
  linha(margem + colDia, yCab, margem + colDia, topoY, 0.5, 0.25);
  linha(margem + colDia + colSemana, yCab, margem + colDia + colSemana, topoY, 0.5, 0.25);
  texto('F2', 9.5, margem + 14, yCab + 7, 'Dia');
  texto('F2', 9.5, margem + colDia + 10, yCab + 7, 'Dia da semana');
  texto('F2', 9.5, margem + colDia + colSemana + 10, yCab + 7, 'Nome');

  let yAtual = yCab;
  for (const item of linhas) {
    const yLinha = yAtual - altLinha;
    const baseTexto = yLinha + (altLinha - 8.5) / 2 + 1;
    retangulo(margem, yLinha, larguraUtil, altLinha, {
      preenchimento: item.fimDeSemana ? '0.95 0.95 0.95' : null,
      borda: 0.5,
      cinzaBorda: 0.35,
    });
    linha(margem + colDia, yLinha, margem + colDia, yAtual, 0.5, 0.35);
    linha(margem + colDia + colSemana, yLinha, margem + colDia + colSemana, yAtual, 0.5, 0.35);
    texto('F2', 9.5, margem + 18, baseTexto, item.dia);
    texto('F1', 9.5, margem + colDia + 10, baseTexto, item.diaSemana);
    if (item.nome) {
      texto('F1', 9.5, margem + colDia + colSemana + 10, baseTexto, truncarTexto(item.nome, 48));
    }
    yAtual = yLinha;
  }

  const stream = `${ops.join('\n')}\n`;
  const enc = new TextEncoder();
  const streamBytes = enc.encode(stream);

  const objetos = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(largura)} ${f(altura)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n${stream}endstream\nendobj\n`,
  ];

  const pedacos = [enc.encode('%PDF-1.4\n')];
  let tamanho = pedacos[0].length;
  const offsets = [0];

  for (const obj of objetos) {
    offsets.push(tamanho);
    const bytes = enc.encode(obj);
    pedacos.push(bytes);
    tamanho += bytes.length;
  }

  const inicioXref = tamanho;
  const linhasXref = [
    `xref\n0 ${objetos.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets.slice(1).map((off) => `${String(off).padStart(10, '0')} 00000 n \n`),
    `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`,
  ];
  const fimBytes = enc.encode(linhasXref.join(''));
  pedacos.push(fimBytes);
  tamanho += fimBytes.length;

  const resultado = new Uint8Array(tamanho);
  let pos = 0;
  for (const parte of pedacos) {
    resultado.set(parte, pos);
    pos += parte.length;
  }
  return resultado;
}
