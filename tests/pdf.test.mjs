/**
 * Testes de app/js/dominio/pdf.js: geração pura de planilha mensal em PDF A4.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { documentoVazio } from '../app/js/dominio/escala.js';
import { codificarPdfTexto, gerarPdfMensal, linhasDaPlanilhaMensal, nomeDoArquivoPdf } from '../app/js/dominio/pdf.js';

function docExemplo() {
  return {
    ...documentoVazio(),
    pessoas: {
      ana: { nome: 'Ana Lima', telefone: '5511999990001', foto: null, ordem: 0, removida: false, t: 1, por: 'a' },
      bruno: { nome: 'Bruno Reis', telefone: '', foto: null, ordem: 1, removida: false, t: 1, por: 'a' },
    },
    dias: {
      '2026-12-01': { p: 'ana', t: 2, por: 'a' },
      '2026-12-02': { p: 'bruno', t: 2, por: 'a' },
      '2026-12-05': { p: 'ana', t: 2, por: 'a' },
      '2027-02-01': { p: 'ana', t: 2, por: 'a' },
      '2028-02-29': { p: 'bruno', t: 2, por: 'a' },
    },
  };
}

function verificarXref(bytes) {
  const texto = Buffer.from(bytes).toString('latin1');
  assert.equal(texto.startsWith('%PDF-1.4\n'), true, 'começa com %PDF-1.4');
  assert.equal(texto.endsWith('%%EOF\n'), true, 'termina com %%EOF');
  const achado = texto.match(/xref\n0 (\d+)\n([\s\S]*?)trailer\n/);
  assert.ok(achado, 'tem tabela xref');
  const total = Number(achado[1]);
  const entradas = achado[2].trim().split('\n');
  assert.equal(entradas.length, total);
  for (let i = 1; i < total; i += 1) {
    const offset = Number(entradas[i].slice(0, 10));
    assert.equal(texto.slice(offset).startsWith(`${i} 0 obj\n`), true, `objeto ${i} no offset exato`);
  }
  const startxref = Number(texto.match(/startxref\n(\d+)\n/)?.[1]);
  assert.equal(texto.slice(startxref).startsWith('xref\n'), true, 'startxref aponta para xref');
}

test('pdf: linhasDaPlanilhaMensal ajusta automaticamente para 28, 29, 30 e 31 dias', () => {
  const doc = docExemplo();
  const fev2027 = linhasDaPlanilhaMensal(doc, 2027, 2);
  assert.equal(fev2027.length, 28);
  assert.equal(fev2027[0].dia, '01');
  assert.equal(fev2027[0].diaSemana, 'Segunda-feira');
  assert.equal(fev2027[0].nome, 'Ana Lima');
  assert.equal(fev2027[1].nome, '');

  const fev2028 = linhasDaPlanilhaMensal(doc, 2028, 2);
  assert.equal(fev2028.length, 29);
  assert.equal(fev2028[28].dia, '29');
  assert.equal(fev2028[28].diaSemana, 'Terça-feira');
  assert.equal(fev2028[28].nome, 'Bruno Reis');

  assert.equal(linhasDaPlanilhaMensal(doc, 2026, 4).length, 30);

  const dez2026 = linhasDaPlanilhaMensal(doc, 2026, 12);
  assert.equal(dez2026.length, 31);
  assert.equal(dez2026[4].fimDeSemana, true, '2026-12-05 é sábado');
  assert.equal(dez2026[4].diaSemana, 'Sábado');
});

test('pdf: nomeDoArquivoPdf normaliza acentos e caracteres especiais', () => {
  assert.equal(nomeDoArquivoPdf('Eletrônica Sul', 2026, 12), 'eletronica-sul-2026-12.pdf');
  assert.equal(nomeDoArquivoPdf('', 2027, 2), 'escala-2027-02.pdf');
});

test('pdf: codificarPdfTexto escapa parênteses e codifica acentos em WinAnsi', () => {
  assert.equal(codificarPdfTexto('A (B) \\ C'), '(A \\(B\\) \\\\ C)');
  assert.equal(codificarPdfTexto('Terça-feira · Sábado'), '(Ter\\347a-feira \\267 S\\341bado)');
});

test('pdf: gerarPdfMensal gera PDF A4 válido no modo padrão e no modelo da empresa', () => {
  const doc = docExemplo();
  const padrao = gerarPdfMensal({
    documento: doc,
    ano: 2026,
    mes: 12,
    equipe: 'Eletrônica',
    modelo: { tipo: 'padrao', telefone: '(11) 99999-0000' },
  });
  verificarXref(padrao);
  const textoPadrao = Buffer.from(padrao).toString('latin1');
  assert.equal(textoPadrao.includes('/Count 1'), true);
  assert.equal(textoPadrao.includes(codificarPdfTexto('Equipe: Eletrônica')), true);
  assert.equal(textoPadrao.includes(codificarPdfTexto('Telefone de sobreaviso: (11) 99999-0000')), true);

  const empresa = gerarPdfMensal({
    documento: doc,
    ano: 2028,
    mes: 2,
    equipe: 'Predial',
    modelo: {
      tipo: 'empresa',
      titulo: 'Escala de Sobreaviso',
      codigo: 'FOR-MAN-012',
      revisao: '03',
      telefone: '(11) 98888-1111',
    },
  });
  verificarXref(empresa);
  const textoEmpresa = Buffer.from(empresa).toString('latin1');
  assert.equal(textoEmpresa.includes(codificarPdfTexto('Código: FOR-MAN-012')), true);
  assert.equal(textoEmpresa.includes(codificarPdfTexto('Revisão: 03')), true);
  assert.equal(textoEmpresa.includes(codificarPdfTexto('Telefone de sobreaviso: (11) 98888-1111')), true);
  assert.equal(textoEmpresa.includes(codificarPdfTexto('Equipe: Predial')), true);
  assert.equal(textoEmpresa.includes(codificarPdfTexto('Mês / Ano: Fevereiro de 2028')), true);
});
