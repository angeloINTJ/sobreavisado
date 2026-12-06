import assert from 'node:assert/strict';
import test from 'node:test';

import { paraBase64 } from '../app/js/dominio/base64.js';
import {
  codificarPdfTexto,
  dimensoesJpeg,
  gerarPdfMensal,
  linhasDaPlanilhaMensal,
  nomeDoArquivoPdf,
} from '../app/js/dominio/pdf.js';

function criarDocumentoDeTeste() {
  return {
    versao: 1,
    pessoas: {
      p1: { nome: 'Ana Paula', telefone: '11999990001' },
      p2: { nome: 'Bruno Souza', telefone: '11999990002' },
    },
    dias: {
      '2026-09-01': { p: 'p1' },
      '2026-09-04': { p: 'p2' },
    },
  };
}

function criarJpegMinimo(largura = 120, altura = 48) {
  return new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (altura >> 8) & 0xff, altura & 0xff,
    (largura >> 8) & 0xff, largura & 0xff,
    0x03, 0x01, 0x11, 0x00,
    0xff, 0xd9, // EOI
  ]);
}

test('linhasDaPlanilhaMensal ajusta automaticamente para 28, 29, 30 e 31 dias e destaca sexta a domingo', () => {
  const doc = criarDocumentoDeTeste();
  assert.equal(linhasDaPlanilhaMensal(doc, 2026, 2).length, 28);
  assert.equal(linhasDaPlanilhaMensal(doc, 2024, 2).length, 29);
  assert.equal(linhasDaPlanilhaMensal(doc, 2026, 9).length, 30);
  assert.equal(linhasDaPlanilhaMensal(doc, 2026, 5).length, 31);

  const setembro = linhasDaPlanilhaMensal(doc, 2026, 9, { primeiroNomeApenas: true });
  // 2026-09-01 é terça-feira, 2026-09-04 é sexta-feira
  assert.equal(setembro[0].diaNumero, 1);
  assert.equal(setembro[0].diaSemanaMaiusculo, 'TERÇA-FEIRA');
  assert.equal(setembro[0].nomeMaiusculo, 'ANA');
  assert.equal(setembro[0].destaqueEmpresa, false);

  assert.equal(setembro[3].diaSemanaMaiusculo, 'SEXTA-FEIRA');
  assert.equal(setembro[3].nomeMaiusculo, 'BRUNO');
  assert.equal(setembro[3].destaqueEmpresa, true);
  assert.equal(setembro[4].destaqueEmpresa, true); // sábado
  assert.equal(setembro[5].destaqueEmpresa, true); // domingo
});

test('codificarPdfTexto escapa parênteses e barras e preserva acentos Latin-1', () => {
  assert.equal(codificarPdfTexto('(11) 99999-0000\\A'), '\\(11\\) 99999-0000\\\\A');
  assert.equal(codificarPdfTexto('Sábado — ÁREA'), 'Sábado - ÁREA');
});

test('nomeDoArquivoPdf gera nome limpo por equipe e mês', () => {
  assert.equal(nomeDoArquivoPdf('Eletrônica Manutenção', 2026, 9), 'sobreaviso-eletronica-manutencao-2026-09.pdf');
});

test('dimensoesJpeg lê largura e altura de JPEG válido e rejeita inválidos', () => {
  const jpeg = criarJpegMinimo(240, 96);
  assert.deepEqual(dimensoesJpeg(jpeg), { largura: 240, altura: 96 });
  assert.equal(dimensoesJpeg(new Uint8Array([1, 2, 3])), null);
});

test('gerarPdfMensal gera PDF A4 válido no modelo padrão', () => {
  const doc = criarDocumentoDeTeste();
  const bytes = gerarPdfMensal({
    documento: doc,
    ano: 2026,
    mes: 9,
    equipe: 'Elétrica',
    modelo: { tipo: 'padrao', telefone: '(11) 99999-0000' },
  });
  const texto = Buffer.from(bytes).toString('latin1');
  assert.equal(texto.startsWith('%PDF-1.4\n'), true);
  assert.equal(texto.endsWith('%%EOF\n'), true);
  assert.equal(texto.includes('/MediaBox [0 0 595.28 841.89]'), true);
  assert.equal(texto.includes('Sobreaviso: \\(11\\) 99999-0000'), true);
});

test('gerarPdfMensal reproduz modelo corporativo com logo JPEG', () => {
  const doc = criarDocumentoDeTeste();
  const logoBase64 = `data:image/jpeg;base64,${paraBase64(criarJpegMinimo(160, 60))}`;
  const bytes = gerarPdfMensal({
    documento: doc,
    ano: 2026,
    mes: 9,
    equipe: 'Manutenção',
    modelo: {
      tipo: 'empresa',
      area: 'MANUTENÇÃO',
      tituloLinha1: 'SISTEMA DE GESTÃO DA QUALIDADE',
      tituloLinha2: 'SOBREAVISO',
      codigo: '0123',
      revisao: '01',
      dataFormulario: '10/01/2026',
      telefone: '(11) 99999-0000',
      logo: logoBase64,
    },
  });
  const texto = Buffer.from(bytes).toString('latin1');
  assert.equal(texto.startsWith('%PDF-1.4\n'), true);
  assert.equal(texto.endsWith('%%EOF\n'), true);
  assert.equal(texto.includes('SISTEMA DE GESTÃO DA QUALIDADE'), true);
  assert.equal(texto.includes('SOBREAVISO'), true);
  assert.equal(texto.includes('FORM/RE: 0123/01'), true);
  assert.equal(texto.includes('DATA: 10/01/2026'), true);
  assert.equal(texto.includes('MANUTENÇÃO'), true);
  assert.equal(texto.includes('Mês/Ano: SETEMBRO/2026'), true);
  assert.equal(texto.includes('DIA DA SEMANA'), true);
  assert.equal(texto.includes('RESPONSÁVEL'), true);
  assert.equal(texto.includes('0.75 0.75 0.75 rg'), true);
  assert.equal(texto.includes('1 1 0 rg'), true);
  assert.equal(texto.includes('1 0 0 rg'), true);
  assert.equal(texto.includes('OBS.: LIGAR PARA O TELEFONE DO SOBREAVISO'), true);
  assert.equal(texto.includes('\\(11\\) 99999-0000'), true);
  assert.equal(texto.includes('/XObject << /Im1 7 0 R >>'), true);
  assert.equal(texto.includes('/Subtype /Image /Width 160 /Height 60'), true);
  assert.equal(texto.includes('/Im1 Do'), true);
});
