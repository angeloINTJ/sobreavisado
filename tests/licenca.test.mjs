/**
 * Testes de consistência da licença e dos avisos de terceiros (no estilo de
 * tools/check_license.py do simut-pro).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { AVISOS_DE_TERCEIROS, RESUMO_LICENCA, TEXTO_LICENCA_MIT, textoAvisosDeTerceiros } from '../app/js/ui/licenca.js';
import { CATEGORIAS_DE_AJUSTES } from '../app/js/ui/menu.js';

test('licença: texto oficial exibido na UI é idêntico ao arquivo LICENSE', () => {
  const arquivo = readFileSync('LICENSE', 'utf8');
  assert.equal(TEXTO_LICENCA_MIT.trim(), arquivo.trim());
});

test('licença: ano e titular são consistentes em todos os arquivos', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const license = readFileSync('LICENSE', 'utf8');
  const readme = readFileSync('README.md', 'utf8');
  const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');

  assert.equal(pkg.author, 'Ângelo Moisés Alves');
  assert.equal(pkg.license, 'MIT');
  for (const texto of [license, TEXTO_LICENCA_MIT, readme, notices]) {
    assert.ok(texto.includes('Ângelo Moisés Alves'), 'menciona o titular');
  }
  for (const texto of [license, TEXTO_LICENCA_MIT, notices]) {
    assert.ok(texto.includes('2026'), 'menciona o ano 2026');
  }
  assert.equal(RESUMO_LICENCA.length, 3);
});

test('licença: avisos de terceiros conferem com LICENSES/ e THIRD_PARTY_NOTICES.md', () => {
  const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');
  const gerado = textoAvisosDeTerceiros();

  for (const item of AVISOS_DE_TERCEIROS) {
    const conteudoLicenca = readFileSync(item.arquivoLicenca, 'utf8');
    assert.ok(conteudoLicenca.length > 0, `arquivo ${item.arquivoLicenca} existe`);
    assert.ok(notices.includes(item.nome), `THIRD_PARTY_NOTICES.md cita ${item.nome}`);
    assert.ok(notices.includes(item.arquivoLicenca), `THIRD_PARTY_NOTICES.md cita ${item.arquivoLicenca}`);
    assert.ok(gerado.includes(item.nome), `textoAvisosDeTerceiros cita ${item.nome}`);
    assert.ok(gerado.includes(item.licenca), `textoAvisosDeTerceiros cita ${item.licenca}`);
  }
  assert.ok(gerado.includes('Bricolage Grotesque'));
  assert.ok(gerado.includes('SIL Open Font License 1.1'));
  assert.ok(gerado.includes('Lucide'));
  assert.ok(gerado.includes('ISC'));
});

test('licença: item no menu é irrestrito e aponta para #/ajustes/licenca', () => {
  const item = CATEGORIAS_DE_AJUSTES.find((cat) => cat.id === 'licenca');
  assert.ok(item, 'categoria licenca declarada');
  assert.equal(item.permissao, null, 'licenca é acessível mesmo em convite restrito');
  const menuJs = readFileSync('app/js/ui/menu.js', 'utf8');
  assert.ok(menuJs.includes('#/ajustes/licenca'));
});
