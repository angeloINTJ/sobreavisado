import { deBase64 } from './base64.js';
import { diaDaSemana, diasDoMes } from './datas.js';
import { nomeDe } from './escala.js';
import { pessoaDoDia } from './plantao.js';
import { primeiroNome, tituloDoMes } from './textos.js';

const A4_LARGURA = 595.28;
const A4_ALTURA = 841.89;

const MARGEM_PADRAO = 40;
const MARGEM_EMPRESA_LATERAL = 36.85;
const MARGEM_EMPRESA_VERTICAL = 56.69;
const LARGURA_UTIL_EMPRESA = A4_LARGURA - MARGEM_EMPRESA_LATERAL * 2;

const PESO_COL_A = 8.43;
const PESO_COL_B = 9.43;
const PESO_COL_C = 32.57;
const PESO_COL_D = 17.29;
const PESO_COL_E = 22.86;
const SOMA_PESOS_EMPRESA = PESO_COL_A + PESO_COL_B + PESO_COL_C + PESO_COL_D + PESO_COL_E;

const LARGURA_COL_AB = (LARGURA_UTIL_EMPRESA * (PESO_COL_A + PESO_COL_B)) / SOMA_PESOS_EMPRESA;
const LARGURA_COL_C = (LARGURA_UTIL_EMPRESA * PESO_COL_C) / SOMA_PESOS_EMPRESA;
const LARGURA_COL_D = (LARGURA_UTIL_EMPRESA * PESO_COL_D) / SOMA_PESOS_EMPRESA;
const LARGURA_COL_E = (LARGURA_UTIL_EMPRESA * PESO_COL_E) / SOMA_PESOS_EMPRESA;
const LARGURA_COL_CD = LARGURA_COL_C + LARGURA_COL_D;
const LARGURA_COL_DE = LARGURA_COL_D + LARGURA_COL_E;

const DIAS_SEMANA_COMPLETOS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

const DIAS_SEMANA_MAIUSCULOS = [
  'DOMINGO',
  'SEGUNDA-FEIRA',
  'TERÇA-FEIRA',
  'QUARTA-FEIRA',
  'QUINTA-FEIRA',
  'SEXTA-FEIRA',
  'SÁBADO',
];

const CARACTERES_ESTREITOS = new Set(['i', 'l', 'I', 'j', 'f', 't', 'r', '.', ',', ':', ';', '!', '|', ' ', '-', '/']);
const CARACTERES_LARGOS = new Set(['M', 'W', 'm', 'w', 'Ó', 'Ô', 'Õ', 'Á', 'À', 'Ã', 'Â', 'É', 'Ê', 'Ú', 'Ç', 'Q', 'O', 'G', 'D', 'H', 'N', 'U', 'R', 'B', 'S', 'E', 'A']);

function formatarNumeroPdf(valor) {
  return Number(valor).toFixed(2);
}

/**
 * Escapa e converte texto UTF-16 para bytes WinAnsi compatíveis com fontes Type1 do PDF 1.4.
 */
export function codificarPdfTexto(valor) {
  const texto = String(valor ?? '');
  let saida = '';
  for (let i = 0; i < texto.length; i += 1) {
    const codigo = texto.charCodeAt(i);
    if (codigo === 0x28 || codigo === 0x29 || codigo === 0x5c) {
      saida += `\\${texto[i]}`;
    } else if (codigo >= 0x20 && codigo <= 0x7e) {
      saida += texto[i];
    } else if (codigo >= 0xa0 && codigo <= 0xff) {
      saida += String.fromCharCode(codigo);
    } else if (codigo === 0x2013 || codigo === 0x2014) {
      saida += '-';
    } else {
      saida += '?';
    }
  }
  return saida;
}

function larguraTexto(texto, tamanho, negrito = false) {
  const str = String(texto ?? '');
  let unidades = 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (CARACTERES_ESTREITOS.has(ch)) {
      unidades += 0.30;
    } else if (CARACTERES_LARGOS.has(ch)) {
      unidades += 0.72;
    } else if (ch >= '0' && ch <= '9') {
      unidades += 0.56;
    } else if (ch >= 'A' && ch <= 'Z') {
      unidades += 0.65;
    } else {
      unidades += 0.52;
    }
  }
  const fatorNegrito = negrito ? 1.04 : 1;
  return unidades * tamanho * fatorNegrito;
}

/**
 * Extrai largura e altura (em pixels) de um buffer JPEG a partir do marcador SOF.
 */
export function dimensoesJpeg(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4) return null;
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 3 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i += 1;
      continue;
    }
    while (i < bytes.length && bytes[i] === 0xff) i += 1;
    if (i >= bytes.length) break;
    const marcador = bytes[i];
    i += 1;
    if (marcador === 0xd9 || marcador === 0xda) break;
    if (marcador === 0x01 || (marcador >= 0xd0 && marcador <= 0xd7)) continue;
    if (i + 1 >= bytes.length) break;
    const tamanho = (bytes[i] << 8) | bytes[i + 1];
    const ehSof =
      (marcador >= 0xc0 && marcador <= 0xc3)
      || (marcador >= 0xc5 && marcador <= 0xc7)
      || (marcador >= 0xc9 && marcador <= 0xcb)
      || (marcador >= 0xcd && marcador <= 0xcf);
    if (ehSof && i + 6 < bytes.length) {
      const altura = (bytes[i + 3] << 8) | bytes[i + 4];
      const largura = (bytes[i + 5] << 8) | bytes[i + 6];
      if (largura > 0 && altura > 0) return { largura, altura };
      return null;
    }
    if (tamanho < 2) break;
    i += tamanho;
  }
  return null;
}

function extrairJpegDoModelo(modelo) {
  let bytes = null;
  if (modelo?.logoBytes instanceof Uint8Array) {
    bytes = modelo.logoBytes;
  } else if (typeof modelo?.logo === 'string') {
    const prefixo = 'data:image/jpeg;base64,';
    const prefixoJpg = 'data:image/jpg;base64,';
    let b64 = '';
    if (modelo.logo.startsWith(prefixo)) {
      b64 = modelo.logo.slice(prefixo.length);
    } else if (modelo.logo.startsWith(prefixoJpg)) {
      b64 = modelo.logo.slice(prefixoJpg.length);
    }
    if (b64) {
      try {
        bytes = deBase64(b64);
      } catch {
        bytes = null;
      }
    }
  }
  if (!bytes) return null;
  const dims = dimensoesJpeg(bytes);
  if (!dims) return null;
  return { bytes, largura: dims.largura, altura: dims.altura };
}

/**
 * Constrói as linhas diárias (28 a 31 dias) da planilha mensal.
 */
export function linhasDaPlanilhaMensal(documento, ano, mes, { primeiroNomeApenas = false } = {}) {
  const mesFormatado = String(mes).padStart(2, '0');
  const chaves = diasDoMes(`${ano}-${mesFormatado}`);
  return chaves.map((chave) => {
    const diaNumero = Number(chave.slice(8, 10));
    const dia = String(diaNumero).padStart(2, '0');
    const indiceSemana = diaDaSemana(chave);
    const idPessoa = pessoaDoDia(documento, chave);
    const nomeBruto = idPessoa ? nomeDe(documento, idPessoa) : '';
    const nome = primeiroNomeApenas && nomeBruto ? primeiroNome(nomeBruto) : nomeBruto;
    return {
      dia,
      diaNumero,
      chave,
      diaSemana: DIAS_SEMANA_COMPLETOS[indiceSemana],
      diaSemanaMaiusculo: DIAS_SEMANA_MAIUSCULOS[indiceSemana],
      nome,
      nomeMaiusculo: nome.toLocaleUpperCase('pt-BR'),
      fimDeSemana: indiceSemana === 0 || indiceSemana === 6,
      destaqueEmpresa: indiceSemana === 0 || indiceSemana === 5 || indiceSemana === 6,
    };
  });
}

/**
 * Retorna o nome sugerido do arquivo PDF para o mês e equipe selecionados.
 */
export function nomeDoArquivoPdf(equipe, ano, mes) {
  const mesFormatado = String(mes).padStart(2, '0');
  const equipeLimpa = String(equipe || 'equipe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'equipe';
  return `sobreaviso-${equipeLimpa}-${ano}-${mesFormatado}.pdf`;
}

function cmdTexto(x, y, texto, { fonte = 'F1', tamanho = 10, cor = '0 0 0' } = {}) {
  return [
    'BT',
    `/${fonte} ${formatarNumeroPdf(tamanho)} Tf`,
    `${cor} rg`,
    `1 0 0 1 ${formatarNumeroPdf(x)} ${formatarNumeroPdf(y)} Tm`,
    `(${codificarPdfTexto(texto)}) Tj`,
    'ET',
  ].join('\n');
}

function cmdTextoCentralizado(xInicio, largura, yBase, texto, opcoes = {}) {
  const { tamanho = 10, fonte = 'F1' } = opcoes;
  const est = larguraTexto(texto, tamanho, fonte === 'F2');
  const x = xInicio + Math.max(2, (largura - est) / 2);
  return cmdTexto(x, yBase, texto, opcoes);
}

function cmdRetangulo(x, yBase, largura, altura, { preenchimento = null, borda = null, espessura = 0.75 } = {}) {
  const linhas = [];
  if (preenchimento) {
    linhas.push(`${preenchimento} rg`);
    linhas.push(`${formatarNumeroPdf(x)} ${formatarNumeroPdf(yBase)} ${formatarNumeroPdf(largura)} ${formatarNumeroPdf(altura)} re f`);
  }
  if (borda) {
    linhas.push(`${formatarNumeroPdf(espessura)} w`);
    linhas.push(`${borda} RG`);
    linhas.push(`${formatarNumeroPdf(x)} ${formatarNumeroPdf(yBase)} ${formatarNumeroPdf(largura)} ${formatarNumeroPdf(altura)} re S`);
  }
  return linhas.join('\n');
}

function cmdLinha(x1, y1, x2, y2, { cor = '0 0 0', espessura = 0.75 } = {}) {
  return [
    `${formatarNumeroPdf(espessura)} w`,
    `${cor} RG`,
    `${formatarNumeroPdf(x1)} ${formatarNumeroPdf(y1)} m`,
    `${formatarNumeroPdf(x2)} ${formatarNumeroPdf(y2)} l S`,
  ].join('\n');
}

function montarStreamPadrao({ linhas, tituloMes, equipe, telefone }) {
  const comandos = [];
  const xInicio = MARGEM_PADRAO;
  const larguraUtil = A4_LARGURA - MARGEM_PADRAO * 2;
  let yTopo = A4_ALTURA - MARGEM_PADRAO;

  comandos.push(cmdTexto(xInicio, yTopo - 18, `Escala de Sobreaviso — ${tituloMes}`, { fonte: 'F2', tamanho: 15 }));
  yTopo -= 24;
  comandos.push(cmdTexto(xInicio, yTopo - 12, `Equipe: ${equipe || 'Equipe'}`, { fonte: 'F1', tamanho: 10, cor: '0.25 0.25 0.25' }));
  if (telefone) {
    comandos.push(cmdTexto(xInicio + larguraUtil - 170, yTopo - 12, `Sobreaviso: ${telefone}`, { fonte: 'F2', tamanho: 10 }));
  }
  yTopo -= 22;

  const colDia = 52;
  const colSemana = 160;
  const colNome = larguraUtil - colDia - colSemana;
  const altCabecalho = 22;
  const altLinha = 20;

  comandos.push(cmdRetangulo(xInicio, yTopo - altCabecalho, larguraUtil, altCabecalho, { preenchimento: '0.92 0.94 0.97', borda: '0.6 0.65 0.72', espessura: 0.6 }));
  comandos.push(cmdTexto(xInicio + 8, yTopo - 15, 'Dia', { fonte: 'F2', tamanho: 10 }));
  comandos.push(cmdTexto(xInicio + colDia + 8, yTopo - 15, 'Dia da semana', { fonte: 'F2', tamanho: 10 }));
  comandos.push(cmdTexto(xInicio + colDia + colSemana + 8, yTopo - 15, 'Nome', { fonte: 'F2', tamanho: 10 }));
  yTopo -= altCabecalho;

  for (let i = 0; i < linhas.length; i += 1) {
    const linha = linhas[i];
    const yBase = yTopo - altLinha;
    const fundo = linha.fimDeSemana ? '0.95 0.96 0.98' : (i % 2 === 1 ? '0.98 0.98 0.99' : '1 1 1');
    comandos.push(cmdRetangulo(xInicio, yBase, larguraUtil, altLinha, { preenchimento: fundo, borda: '0.78 0.80 0.84', espessura: 0.45 }));
    comandos.push(cmdLinha(xInicio + colDia, yBase, xInicio + colDia, yTopo, { cor: '0.78 0.80 0.84', espessura: 0.45 }));
    comandos.push(cmdLinha(xInicio + colDia + colSemana, yBase, xInicio + colDia + colSemana, yTopo, { cor: '0.78 0.80 0.84', espessura: 0.45 }));
    comandos.push(cmdTexto(xInicio + 8, yBase + 6, linha.dia, { fonte: linha.fimDeSemana ? 'F2' : 'F1', tamanho: 9.5 }));
    comandos.push(cmdTexto(xInicio + colDia + 8, yBase + 6, linha.diaSemana, { fonte: linha.fimDeSemana ? 'F2' : 'F1', tamanho: 9.5 }));
    comandos.push(cmdTexto(xInicio + colDia + colSemana + 8, yBase + 6, linha.nome || '-', { fonte: 'F1', tamanho: 9.5 }));
    yTopo = yBase;
  }

  return `${comandos.join('\n')}\n`;
}

function montarStreamEmpresa({ linhas, ano, mes, equipe, modelo, jpegLogo }) {
  const comandos = [];
  const x0 = MARGEM_EMPRESA_LATERAL;
  const xC = x0 + LARGURA_COL_AB;
  const xD = xC + LARGURA_COL_C;
  const xE = xD + LARGURA_COL_D;
  const xFim = x0 + LARGURA_UTIL_EMPRESA;
  let yTopo = A4_ALTURA - MARGEM_EMPRESA_VERTICAL;

  const tituloLinha1 = String(modelo.tituloLinha1 || 'SISTEMA DE GESTÃO DA QUALIDADE').trim();
  const tituloLinha2 = String(modelo.tituloLinha2 || 'SOBREAVISO').trim();
  const codigo = String(modelo.codigo || '').trim();
  const revisao = String(modelo.revisao || '').trim();
  const dataFormulario = String(modelo.dataFormulario || '').trim();
  const area = String(modelo.area || equipe || 'MANUTENÇÃO').trim().toLocaleUpperCase('pt-BR');
  const telefone = String(modelo.telefone || '').trim();
  const [nomeMesRaw] = tituloDoMes(ano, mes).split(' ');
  const mesMaiusculo = String(nomeMesRaw || '').toLocaleUpperCase('pt-BR');

  // Linha 1 (45.0 pt): A1:B1 Logo | C1:D1 Título institucional | E1 Código/Revisão + DATA
  const altLinha1 = 45.0;
  const yBase1 = yTopo - altLinha1;
  comandos.push(cmdRetangulo(x0, yBase1, LARGURA_COL_AB, altLinha1, { borda: '0 0 0', espessura: 0.75 }));
  if (jpegLogo) {
    const maxLargura = 95.8;
    const maxAltura = 35.1;
    const escala = Math.min(maxLargura / jpegLogo.largura, maxAltura / jpegLogo.altura);
    const imgW = jpegLogo.largura * escala;
    const imgH = jpegLogo.altura * escala;
    const imgX = x0 + (LARGURA_COL_AB - imgW) / 2;
    const imgY = yBase1 + (altLinha1 - imgH) / 2;
    comandos.push([
      'q',
      `${formatarNumeroPdf(imgW)} 0 0 ${formatarNumeroPdf(imgH)} ${formatarNumeroPdf(imgX)} ${formatarNumeroPdf(imgY)} cm`,
      '/Im1 Do',
      'Q',
    ].join('\n'));
  }

  comandos.push(cmdLinha(xC, yTopo, xE, yTopo, { cor: '0 0 0', espessura: 0.75 }));
  comandos.push(cmdLinha(xC, yBase1, xE, yBase1, { cor: '0 0 0', espessura: 0.75 }));
  comandos.push(cmdLinha(xC, yBase1, xC, yTopo, { cor: '0 0 0', espessura: 0.75 }));
  comandos.push(cmdTextoCentralizado(xC, LARGURA_COL_CD, yBase1 + 26.5, tituloLinha1, { fonte: 'F2', tamanho: 8 }));
  comandos.push(cmdTextoCentralizado(xC, LARGURA_COL_CD, yBase1 + 12.5, tituloLinha2, { fonte: 'F2', tamanho: 10 }));

  comandos.push(cmdRetangulo(xE, yBase1, LARGURA_COL_E, altLinha1, { borda: '0 0 0', espessura: 0.75 }));
  const textoFormRe = codigo
    ? (revisao ? `FORM/RE: ${codigo}/${revisao}` : `FORM/RE: ${codigo}`)
    : (revisao ? `REV.: ${revisao}` : '');
  const textoDataForm = dataFormulario ? `DATA: ${dataFormulario}` : '';
  if (textoFormRe) {
    comandos.push(cmdTextoCentralizado(xE, LARGURA_COL_E, yBase1 + 26.5, textoFormRe, { fonte: 'F2', tamanho: 8 }));
  }
  if (textoDataForm) {
    comandos.push(cmdTextoCentralizado(xE, LARGURA_COL_E, yBase1 + 13.0, textoDataForm, { fonte: 'F2', tamanho: 8 }));
  }
  yTopo = yBase1;

  // Linha 2 (21.0 pt): A2:E2 faixa amarela sem borda — "ÁREA: " preto + "{{AREA}}" vermelho
  const altLinha2 = 21.0;
  const yBase2 = yTopo - altLinha2;
  comandos.push(cmdRetangulo(x0, yBase2, LARGURA_UTIL_EMPRESA, altLinha2, { preenchimento: '1 1 0' }));
  const prefixoArea = 'ÁREA: ';
  const largPrefixo = larguraTexto(prefixoArea, 12, true);
  const largArea = larguraTexto(area, 12, true);
  const xAreaInicio = x0 + Math.max(4, (LARGURA_UTIL_EMPRESA - (largPrefixo + largArea)) / 2);
  comandos.push(cmdTexto(xAreaInicio, yBase2 + 6.5, prefixoArea, { fonte: 'F2', tamanho: 12, cor: '0 0 0' }));
  comandos.push(cmdTexto(xAreaInicio + largPrefixo, yBase2 + 6.5, area, { fonte: 'F2', tamanho: 12, cor: '1 0 0' }));
  yTopo = yBase2;

  // Linha 3 (15.0 pt): A3:E3 Mês/Ano: MES/ANO em cinza claro com borda fina
  const altLinha3 = 15.0;
  const yBase3 = yTopo - altLinha3;
  comandos.push(cmdRetangulo(x0, yBase3, LARGURA_UTIL_EMPRESA, altLinha3, { preenchimento: '0.95 0.95 0.95', borda: '0 0 0', espessura: 0.75 }));
  comandos.push(cmdTextoCentralizado(x0, LARGURA_UTIL_EMPRESA, yBase3 + 4.0, `Mês/Ano: ${mesMaiusculo}/${ano}`, { fonte: 'F1', tamanho: 11 }));
  yTopo = yBase3;

  // Linha 4 (17.25 pt): Cabeçalho DATA | DIA DA SEMANA | RESPONSÁVEL
  const altLinha4 = 17.25;
  const yBase4 = yTopo - altLinha4;
  comandos.push(cmdRetangulo(x0, yBase4, LARGURA_COL_AB, altLinha4, { preenchimento: '0.85 0.85 0.85', borda: '0 0 0', espessura: 0.75 }));
  comandos.push(cmdRetangulo(xC, yBase4, LARGURA_COL_C, altLinha4, { preenchimento: '0.85 0.85 0.85', borda: '0 0 0', espessura: 0.75 }));
  comandos.push(cmdRetangulo(xD, yBase4, LARGURA_COL_DE, altLinha4, { preenchimento: '0.85 0.85 0.85', borda: '0 0 0', espessura: 0.75 }));
  comandos.push(cmdTextoCentralizado(x0, LARGURA_COL_AB, yBase4 + 4.8, 'DATA', { fonte: 'F2', tamanho: 11 }));
  comandos.push(cmdTextoCentralizado(xC, LARGURA_COL_C, yBase4 + 4.8, 'DIA DA SEMANA', { fonte: 'F2', tamanho: 11 }));
  comandos.push(cmdTextoCentralizado(xD, LARGURA_COL_DE, yBase4 + 4.8, 'RESPONSÁVEL', { fonte: 'F2', tamanho: 11 }));
  yTopo = yBase4;

  // Linhas 5..35 (17.1 pt cada, exatos 28-31 dias do mês)
  const altDia = 17.1;
  for (const linha of linhas) {
    const yBase = yTopo - altDia;
    const fundo = linha.destaqueEmpresa ? '0.75 0.75 0.75' : '1 1 1';
    comandos.push(cmdRetangulo(x0, yBase, LARGURA_COL_AB, altDia, { preenchimento: fundo, borda: '0 0 0', espessura: 0.75 }));
    comandos.push(cmdRetangulo(xC, yBase, LARGURA_COL_C, altDia, { preenchimento: fundo, borda: '0 0 0', espessura: 0.75 }));
    comandos.push(cmdRetangulo(xD, yBase, LARGURA_COL_DE, altDia, { preenchimento: fundo, borda: '0 0 0', espessura: 0.75 }));
    comandos.push(cmdTextoCentralizado(x0, LARGURA_COL_AB, yBase + 4.7, String(linha.diaNumero), { fonte: 'F1', tamanho: 11 }));
    comandos.push(cmdTextoCentralizado(xC, LARGURA_COL_C, yBase + 4.7, linha.diaSemanaMaiusculo, { fonte: 'F1', tamanho: 11 }));
    if (linha.nomeMaiusculo) {
      comandos.push(cmdTextoCentralizado(xD, LARGURA_COL_DE, yBase + 4.7, linha.nomeMaiusculo, { fonte: 'F1', tamanho: 11 }));
    }
    yTopo = yBase;
  }

  // Espaçador (9.75 pt): apenas borda superior fina
  const altEspacador = 9.75;
  const yBaseEspacador = yTopo - altEspacador;
  comandos.push(cmdLinha(x0, yTopo, xFim, yTopo, { cor: '0 0 0', espessura: 0.75 }));
  yTopo = yBaseEspacador;

  // Rodapé em 2 linhas (15.0 pt + 15.0 pt = 30.0 pt): bloco amarelo com contorno externo fino
  const altRodapeTotal = 30.0;
  const yBaseRodape = yTopo - altRodapeTotal;
  comandos.push(cmdRetangulo(x0, yBaseRodape, LARGURA_UTIL_EMPRESA, altRodapeTotal, { preenchimento: '1 1 0', borda: '0 0 0', espessura: 0.75 }));
  comandos.push(cmdTextoCentralizado(x0, LARGURA_UTIL_EMPRESA, yBaseRodape + 18.8, 'OBS.: LIGAR PARA O TELEFONE DO SOBREAVISO', { fonte: 'F2', tamanho: 11, cor: '0 0 0' }));
  if (telefone) {
    comandos.push(cmdTextoCentralizado(x0, LARGURA_UTIL_EMPRESA, yBaseRodape + 4.2, telefone, { fonte: 'F2', tamanho: 11, cor: '1 0 0' }));
  }

  return `${comandos.join('\n')}\n`;
}

function codificarLatin1Bytes(texto) {
  const bytes = new Uint8Array(texto.length);
  for (let i = 0; i < texto.length; i += 1) {
    bytes[i] = texto.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function concatenarBytes(partes) {
  let total = 0;
  for (const parte of partes) total += parte.length;
  const saida = new Uint8Array(total);
  let cursor = 0;
  for (const parte of partes) {
    saida.set(parte, cursor);
    cursor += parte.length;
  }
  return saida;
}

/**
 * Gera um arquivo PDF 1.4 A4 válido sem dependências externas com a planilha mensal do mês selecionado.
 */
export function gerarPdfMensal({ documento, ano, mes, equipe = '', modelo = {} }) {
  const tipo = modelo?.tipo === 'empresa' ? 'empresa' : 'padrao';
  const linhas = linhasDaPlanilhaMensal(documento, ano, mes, {
    primeiroNomeApenas: tipo === 'empresa',
  });
  const tituloMes = tituloDoMes(ano, mes);
  const jpegLogo = tipo === 'empresa' ? extrairJpegDoModelo(modelo) : null;

  const streamConteudo = tipo === 'empresa'
    ? montarStreamEmpresa({ linhas, ano, mes, equipe, modelo, jpegLogo })
    : montarStreamPadrao({
      linhas,
      tituloMes,
      equipe,
      telefone: String(modelo?.telefone || '').trim(),
    });

  const xObjectRecurso = jpegLogo ? ' /XObject << /Im1 7 0 R >>' : '';
  const objetos = [
    { id: 1, texto: '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n' },
    { id: 2, texto: '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n' },
    {
      id: 3,
      texto: `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${formatarNumeroPdf(A4_LARGURA)} ${formatarNumeroPdf(A4_ALTURA)}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >>${xObjectRecurso} >> /Contents 4 0 R >>\nendobj\n`,
    },
    {
      id: 4,
      texto: `4 0 obj\n<< /Length ${streamConteudo.length} >>\nstream\n${streamConteudo}endstream\nendobj\n`,
    },
    { id: 5, texto: '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n' },
    { id: 6, texto: '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n' },
  ];

  if (jpegLogo) {
    const cabecalhoImagem = `7 0 obj\n<< /Type /XObject /Subtype /Image /Width ${jpegLogo.largura} /Height ${jpegLogo.altura} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegLogo.bytes.length} >>\nstream\n`;
    const rodapeImagem = '\nendstream\nendobj\n';
    objetos.push({
      id: 7,
      bytes: concatenarBytes([
        codificarLatin1Bytes(cabecalhoImagem),
        jpegLogo.bytes,
        codificarLatin1Bytes(rodapeImagem),
      ]),
    });
  }

  const partes = [codificarLatin1Bytes('%PDF-1.4\n')];
  let offsetAtual = partes[0].length;
  const offsets = [0];

  for (const obj of objetos) {
    offsets.push(offsetAtual);
    const bloco = obj.bytes || codificarLatin1Bytes(obj.texto);
    partes.push(bloco);
    offsetAtual += bloco.length;
  }

  const inicioXref = offsetAtual;
  const linhasXref = [`xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i < offsets.length; i += 1) {
    linhasXref.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  const trailer = `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  partes.push(codificarLatin1Bytes(linhasXref.join('') + trailer));

  return concatenarBytes(partes);
}
