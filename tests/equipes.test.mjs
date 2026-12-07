/**
 * equipes.test.mjs — o gerenciador de múltiplas equipes (Eletrônica e Predial),
 * a migração da 0.3.0 e o isolamento entre as planilhas no mesmo aparelho.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { ArmazemNaMemoria } from '../app/js/dados/armazem.js';
import { ficarComDia, registrarConvite, revogarConvite, salvarPessoa } from '../app/js/dominio/edicao.js';
import { documentoVazio } from '../app/js/dominio/escala.js';
import { criarPedido } from '../app/js/dominio/pedidos.js';
import { Equipes, arquivoSugerido, nomeSugeridoDoCaminho } from '../app/js/equipes.js';
import { ErroDeConviteRevogado, ErroDeConviteUsado, Estado } from '../app/js/estado.js';
import { criarGitHubFalso } from './apoio/github_falso.mjs';

test('arquivoSugerido e nomeSugeridoDoCaminho geram nomes limpos', () => {
  assert.equal(arquivoSugerido('Eletrônica'), 'eletronica.json');
  assert.equal(arquivoSugerido('Predial'), 'predial.json');
  assert.equal(arquivoSugerido('Principal'), 'escala.json');
  assert.equal(arquivoSugerido('   '), 'escala.json');

  assert.equal(nomeSugeridoDoCaminho('eletronica.json'), 'Eletronica');
  assert.equal(nomeSugeridoDoCaminho('equipes/predial-sul.json'), 'Predial sul');
  assert.equal(nomeSugeridoDoCaminho('escala.json'), 'Principal');
  assert.equal(nomeSugeridoDoCaminho(''), 'Principal');
});

test('migração transparente da 0.3.0 preserva documento, conexão e eu', async () => {
  const armazem = new ArmazemNaMemoria();
  const antigo = new Estado({ armazem, relogio: () => new Date(1000) });
  await antigo.carregar();
  await antigo.editar((doc, carimbo) => salvarPessoa(doc, 'p1', { nome: 'Ana Lima', telefone: '5511999990001' }, carimbo));
  await antigo.definirEu('p1');
  const idAntigo = antigo.aparelho.id;

  const equipes = new Equipes({ armazem, relogio: () => new Date(2000) });
  await equipes.carregar();

  assert.equal(equipes.todas.length, 1);
  assert.equal(equipes.ativa.id, 'principal');
  assert.equal(equipes.ativa.nome, 'Principal');
  assert.equal(equipes.estado.aparelho.id, idAntigo);
  assert.equal(equipes.estado.aparelho.eu, 'p1');
  assert.equal(equipes.estado.documento.pessoas.p1.nome, 'Ana Lima');
});

test('criar Eletrônica e Predial isola planilhas, pessoas, eu e arquivos no GitHub', async () => {
  const armazem = new ArmazemNaMemoria();
  const github = criarGitHubFalso();
  const agora = new Date('2026-12-03T12:00:00');
  const equipes = new Equipes({ armazem, fetch: github.fetch, relogio: () => agora });
  await equipes.carregar();

  await equipes.renomear('principal', 'Eletrônica');
  await equipes.estado.editar((doc, c) => salvarPessoa(doc, 'e1', { nome: 'Ana Lima', telefone: '5511999990001' }, c));
  await equipes.estado.definirEu('e1');
  await equipes.estado.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');

  const predial = await equipes.criar('Predial');
  assert.equal(equipes.ativa.id, predial.id);
  assert.equal(equipes.todas.length, 2);
  assert.equal(equipes.estado.aparelho.eu, null);
  assert.deepEqual(Object.keys(equipes.estado.documento.pessoas), []);

  await equipes.estado.editar((doc, c) => salvarPessoa(doc, 'p1', { nome: 'Diego Alves', telefone: '5511999990002' }, c));
  await equipes.estado.definirEu('p1');

  const ref = equipes.conexaoDeReferencia();
  assert.equal(ref.dono, github.dados.dono);
  assert.equal(ref.repo, github.dados.repo);
  assert.equal(ref.token, github.dados.token);
  await equipes.estado.conectar({ dono: ref.dono, repo: ref.repo, token: ref.token, caminho: arquivoSugerido('Predial') }, 'https://ex.test/app/');

  assert.equal(equipes.porId('principal').estado.documento.pessoas.p1, undefined);
  assert.equal(equipes.porId(predial.id).estado.documento.pessoas.e1, undefined);
  assert.equal(equipes.porId('principal').estado.aparelho.eu, 'e1');
  assert.equal(equipes.porId(predial.id).estado.aparelho.eu, 'p1');
  assert.equal(equipes.porId('principal').estado.conexao.caminho, 'eletronica.json');
  assert.equal(equipes.porId(predial.id).estado.conexao.caminho, 'predial.json');
});

test('entrarComConvite adota na única vazia, adiciona segunda equipe sem apagar a primeira e evita duplicata', async () => {
  const github = criarGitHubFalso();

  // Outro aparelho prepara Eletrônica e Predial no GitHub falso.
  const origemEletronica = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(1000) });
  await origemEletronica.carregar();
  await origemEletronica.editar((doc, c) => salvarPessoa(doc, 'e1', { nome: 'Ana Lima', telefone: '5511999990001' }, c));
  await origemEletronica.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');

  const origemPredial = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(2000) });
  await origemPredial.carregar();
  await origemPredial.editar((doc, c) => salvarPessoa(doc, 'p1', { nome: 'Diego Alves', telefone: '5511999990002' }, c));
  await origemPredial.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');

  // Aparelho novo entra primeiro na Eletrônica: adota na equipe única vazia.
  const armazem = new ArmazemNaMemoria();
  const equipes = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(3000) });
  await equipes.carregar();

  const primeira = await equipes.entrarComConvite(origemEletronica.conexao);
  assert.equal(primeira.nova, false);
  assert.equal(equipes.todas.length, 1);
  assert.equal(equipes.ativa.nome, 'Eletronica');
  assert.equal(equipes.estado.documento.pessoas.e1.nome, 'Ana Lima');

  // Depois entra na Predial: adiciona segunda equipe sem apagar a primeira.
  const segunda = await equipes.entrarComConvite(origemPredial.conexao, { nome: 'Predial' });
  assert.equal(segunda.nova, true);
  assert.equal(equipes.todas.length, 2);
  assert.equal(equipes.ativa.nome, 'Predial');
  assert.equal(equipes.estado.documento.pessoas.p1.nome, 'Diego Alves');
  assert.equal(equipes.porId(primeira.id).estado.documento.pessoas.e1.nome, 'Ana Lima');

  // Entrar com o mesmo convite da Eletrônica reutiliza a equipe existente e a seleciona.
  const repetida = await equipes.entrarComConvite(origemEletronica.conexao, { nome: 'Eletrônica' });
  assert.equal(repetida.nova, false);
  assert.equal(repetida.id, primeira.id);
  assert.equal(equipes.todas.length, 2);
  assert.equal(equipes.ativa.nome, 'Eletrônica');

  // Convite inválido (token errado) não suja a lista.
  await assert.rejects(() => equipes.entrarComConvite({ ...origemPredial.conexao, caminho: 'outra.json', token: 'github_pat_errado_00000000000000000000000' }));
  assert.equal(equipes.todas.length, 2);
});

test('encontrarPorPedido, selecionar, remover e sincronizarTodas respeitam isolamento', async () => {
  const github = criarGitHubFalso();
  const armazem = new ArmazemNaMemoria();
  const agora = new Date('2026-12-03T12:00:00');
  const equipes = new Equipes({ armazem, fetch: github.fetch, relogio: () => agora });
  await equipes.carregar();

  await equipes.renomear('principal', 'Eletrônica');
  await equipes.estado.editar((doc, c) => {
    let d = salvarPessoa(doc, 'e1', { nome: 'Ana', telefone: '5511999990001' }, c);
    d = salvarPessoa(d, 'e2', { nome: 'Bruno', telefone: '5511999990002' }, c);
    return d;
  });
  await equipes.estado.decidir((doc, c, agora) => ficarComDia(doc, 'e1', '2026-12-20', agora, c));
  await equipes.estado.decidir((doc, c, agora) => ficarComDia(doc, 'e2', '2026-12-21', agora, c));
  await equipes.estado.editar((doc, c) => {
    const res = criarPedido(doc, 'ped-ele', { de: 'e1', para: 'e2', entrega: ['2026-12-20'], recebe: ['2026-12-21'] }, agora, c);
    assert.equal(res.motivo, null);
    return res.documento;
  });
  await equipes.estado.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');

  const predial = await equipes.criar('Predial');
  await equipes.estado.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');

  assert.equal(equipes.encontrarPorPedido('ped-ele'), 'principal');
  assert.equal(equipes.encontrarPorPedido('inexistente'), null);

  await equipes.sincronizarTodas();
  assert.ok(equipes.porId('principal').estado.sincronia.ultimaEm);
  assert.ok(equipes.porId(predial.id).estado.sincronia.ultimaEm);

  await equipes.remover(predial.id);
  assert.equal(equipes.todas.length, 1);
  assert.equal(equipes.ativa.id, 'principal');

  await assert.rejects(() => equipes.remover('principal'), /pelo menos uma equipe/);

  // Garante que documentoVazio continua sendo a base sem erro.
  assert.equal(documentoVazio().formato, 7);
});

test('convite pessoal valida e trava eu nas duas equipes e sobrevive ao recarregamento', async () => {
  const github = criarGitHubFalso();

  const origemA = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(1000) });
  await origemA.carregar();
  await origemA.editar((doc, c) => salvarPessoa(doc, 'e1', { nome: 'Ana Lima', telefone: '5511999990001' }, c));
  await origemA.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');

  const origemB = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(2000) });
  await origemB.carregar();
  await origemB.editar((doc, c) => salvarPessoa(doc, 'p1', { nome: 'Diego Alves', telefone: '5511999990002' }, c));
  await origemB.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');

  const armazem = new ArmazemNaMemoria();
  const equipes = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(3000) });
  await equipes.carregar();

  await equipes.entrarComConvite({ ...origemA.conexao, pessoa: 'e1', pessoaNome: 'Ana Lima', equipe: 'Eletrônica' });
  assert.equal(equipes.ativa.nome, 'Eletrônica');
  assert.equal(equipes.estado.aparelho.eu, 'e1');
  assert.equal(equipes.estado.aparelho.euTravado, true);
  assert.equal(equipes.estado.conexao.pessoa, undefined);

  await equipes.entrarComConvite({ ...origemB.conexao, pessoa: 'p1', pessoaNome: 'Diego Alves', equipe: 'Predial' });
  assert.equal(equipes.ativa.nome, 'Predial');
  assert.equal(equipes.estado.aparelho.eu, 'p1');
  assert.equal(equipes.estado.aparelho.euTravado, true);
  assert.equal(equipes.estado.conexao.pessoa, undefined);

  const recarregado = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(4000) });
  await recarregado.carregar();
  assert.equal(recarregado.porId('principal').estado.aparelho.eu, 'e1');
  assert.equal(recarregado.porId('principal').estado.aparelho.euTravado, true);
  assert.equal(recarregado.ativa.estado.aparelho.eu, 'p1');
  assert.equal(recarregado.ativa.estado.aparelho.euTravado, true);
});

test('convite com equipes em ver entra em todas como somente leitura mantendo a principal ativa', async () => {
  const github = criarGitHubFalso();

  const origemA = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(1000) });
  await origemA.carregar();
  await origemA.editar((doc, c) => salvarPessoa(doc, 'e1', { nome: 'Ana Lima', telefone: '5511999990001' }, c));
  await origemA.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');

  const origemB = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(2000) });
  await origemB.carregar();
  await origemB.editar((doc, c) => salvarPessoa(doc, 'p1', { nome: 'Diego Alves', telefone: '5511999990002' }, c));
  await origemB.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');

  const armazem = new ArmazemNaMemoria();
  const equipes = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(3000) });
  await equipes.carregar();

  await equipes.entrarComConvite({
    ...origemA.conexao,
    equipe: 'Eletrônica',
    pessoa: 'e1',
    pessoaNome: 'Ana Lima',
    ver: [{ ...origemB.conexao, equipe: 'Predial' }],
  });

  assert.equal(equipes.todas.length, 2);
  assert.equal(equipes.ativa.nome, 'Eletrônica');
  assert.equal(equipes.ehSomenteLeitura(), false);
  const predial = equipes.todas.find((entrada) => entrada.nome === 'Predial');
  assert.ok(predial);
  assert.equal(equipes.ehSomenteLeitura(predial.id), true);
  assert.equal(equipes.porId(predial.id).estado.aparelho.eu, null);
  assert.equal(equipes.porId(predial.id).estado.aparelho.euTravado, true);

  const recarregado = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(4000) });
  await recarregado.carregar();
  assert.equal(recarregado.ehSomenteLeitura(recarregado.ativa.id), false);
  assert.equal(recarregado.ehSomenteLeitura(predial.id), true);
  assert.equal(recarregado.porId(predial.id).estado.aparelho.eu, null);
  assert.equal(recarregado.porId(predial.id).estado.aparelho.euTravado, true);
  assert.equal(recarregado.permissoes(recarregado.ativa.id), null);
});

test('convite com perms persiste permissoes na equipe principal e restringe equipes em ver', async () => {
  const github = criarGitHubFalso();

  const origemA = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(1000) });
  await origemA.carregar();
  await origemA.editar((doc, c) => salvarPessoa(doc, 'e1', { nome: 'Ana Lima', telefone: '5511999990001' }, c));
  await origemA.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');

  const origemB = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(2000) });
  await origemB.carregar();
  await origemB.editar((doc, c) => salvarPessoa(doc, 'p1', { nome: 'Diego Alves', telefone: '5511999990002' }, c));
  await origemB.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');

  const armazem = new ArmazemNaMemoria();
  const equipes = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(3000) });
  await equipes.carregar();

  await equipes.entrarComConvite({
    ...origemA.conexao,
    equipe: 'Eletrônica',
    perms: ['widget', 'escala'],
    ver: [{ ...origemB.conexao, equipe: 'Predial' }],
  });

  const predial = equipes.todas.find((entrada) => entrada.nome === 'Predial');
  assert.deepEqual(equipes.permissoes(), ['escala', 'widget']);
  assert.deepEqual(equipes.permissoes(predial.id), []);

  const recarregado = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(4000) });
  await recarregado.carregar();
  assert.deepEqual(recarregado.permissoes(), ['escala', 'widget']);
  assert.deepEqual(recarregado.permissoes(predial.id), []);
});

test('convite superAdmin libera todas as equipes, destrava usuario e rebaixariaAcesso detecta rebaixamento', async () => {
  const github = criarGitHubFalso();

  const origemA = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(1000) });
  await origemA.carregar();
  await origemA.editar((doc, c) => salvarPessoa(doc, 'e1', { nome: 'Ana Lima', telefone: '5511999990001' }, c));
  await origemA.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');

  const origemB = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(2000) });
  await origemB.carregar();
  await origemB.editar((doc, c) => salvarPessoa(doc, 'p1', { nome: 'Diego Alves', telefone: '5511999990002' }, c));
  await origemB.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');

  const armazem = new ArmazemNaMemoria();
  const equipes = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(3000) });
  await equipes.carregar();

  const { app: _appSemUso, ...conexaoSemAppB } = origemB.conexao;

  // Primeiro entra com um convite restrito e travado em pessoa (ver sem app, como lerConvite devolve).
  const conviteRestrito = {
    ...origemA.conexao,
    equipe: 'Eletrônica',
    pessoa: 'e1',
    pessoaNome: 'Ana Lima',
    perms: ['widget'],
    ver: [{ ...conexaoSemAppB, equipe: 'Predial' }],
  };
  await equipes.entrarComConvite(conviteRestrito);
  const predial = equipes.todas.find((entrada) => entrada.nome === 'Predial');
  assert.equal(equipes.ehSomenteLeitura(predial.id), true);
  assert.equal(equipes.estado.aparelho.euTravado, true);
  assert.deepEqual(equipes.permissoes(), ['widget']);
  assert.equal(equipes.porId(predial.id).estado.conexao.app, origemA.conexao.app);

  // Convite superAdmin faz upgrade de todas as equipes e destrava pessoa.
  const conviteSuper = {
    ...origemA.conexao,
    equipe: 'Eletrônica',
    superAdmin: true,
    ver: [{ ...conexaoSemAppB, equipe: 'Predial' }],
  };
  assert.equal(equipes.rebaixariaAcesso(conviteSuper), false);
  await equipes.entrarComConvite(conviteSuper);
  assert.equal(equipes.ehSuperAdmin, true);
  assert.equal(equipes.ehSomenteLeitura(equipes.ativa.id), false);
  assert.equal(equipes.ehSomenteLeitura(predial.id), false);
  assert.equal(equipes.permissoes(equipes.ativa.id), null);
  assert.equal(equipes.permissoes(predial.id), null);
  assert.equal(equipes.estado.aparelho.eu, null);
  assert.equal(equipes.estado.aparelho.euTravado, false);
  assert.equal(equipes.porId(predial.id).estado.conexao.app, origemA.conexao.app);
  assert.equal(equipes.porId(predial.id).estado.aparelho.eu, null);
  assert.equal(equipes.porId(predial.id).estado.aparelho.euTravado, false);

  const recarregado = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(4000) });
  await recarregado.carregar();
  assert.equal(recarregado.ehSuperAdmin, true);
  assert.equal(recarregado.ehSomenteLeitura(recarregado.ativa.id), false);
  assert.equal(recarregado.ehSomenteLeitura(predial.id), false);
  assert.equal(recarregado.permissoes(recarregado.ativa.id), null);
  assert.equal(recarregado.permissoes(predial.id), null);
  assert.equal(recarregado.estado.aparelho.eu, null);
  assert.equal(recarregado.estado.aparelho.euTravado, false);
  assert.equal(recarregado.porId(predial.id).estado.conexao.app, origemA.conexao.app);

  // Após acesso total global, qualquer convite não-superAdmin detecta rebaixamento.
  assert.equal(recarregado.rebaixariaAcesso(conviteRestrito), true);
  assert.equal(recarregado.rebaixariaAcesso({ ...origemA.conexao, somenteLeitura: true }), true);
  assert.equal(recarregado.rebaixariaAcesso({ ...origemA.conexao, pessoa: 'e1' }), true);
  assert.equal(recarregado.rebaixariaAcesso({ ...origemA.conexao, caminho: 'outra.json', perms: ['widget'] }), true);
  assert.equal(recarregado.rebaixariaAcesso(conviteSuper), false);
});

test('Equipes.carregar repara conexao sem app copiando de outra equipe conectada', async () => {
  const github = criarGitHubFalso();
  const armazem = new ArmazemNaMemoria();
  await armazem.gravar('equipes', {
    aparelhoId: 'ap1',
    ativa: 'principal',
    lista: [
      { id: 'principal', nome: 'Eletrônica', prefixo: '' },
      { id: 'predial', nome: 'Predial', prefixo: 'equipe:predial:' },
    ],
  });
  await armazem.gravar('conexao', {
    dono: github.dados.dono, repo: github.dados.repo, caminho: 'eletronica.json',
    token: github.dados.token, chave: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', app: 'https://ex.test/app/',
  });
  await armazem.gravar('equipe:predial:conexao', {
    dono: github.dados.dono, repo: github.dados.repo, caminho: 'predial.json',
    token: github.dados.token, chave: 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  });

  const equipes = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(1000) });
  await equipes.carregar();
  assert.equal(equipes.porId('predial').estado.conexao.app, 'https://ex.test/app/');
  const salvo = await armazem.ler('equipe:predial:conexao');
  assert.equal(salvo.app, 'https://ex.test/app/');
});

test('Equipes: revogar convite multi-equipe remove todas as equipes do convite e preserva outras equipes', async () => {
  const github = criarGitHubFalso();
  const relogio = () => new Date(2026, 11, 3, 12, 0);

  const origemA = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  await origemA.carregar();
  await origemA.editar((doc, c) => {
    let d = salvarPessoa(doc, 'e1', { nome: 'Ana Lima', telefone: '5511999990001' }, c);
    return registrarConvite(d, 'cid-multi', { pessoa: 'e1', nome: 'Ana Lima', criadoEm: 100 }, c);
  });
  await origemA.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');

  const origemB = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  await origemB.carregar();
  await origemB.editar((doc, c) => {
    let d = salvarPessoa(doc, 'p1', { nome: 'Diego Alves', telefone: '5511999990002' }, c);
    return registrarConvite(d, 'cid-multi', { nome: 'Ana Lima (consulta)', criadoEm: 100 }, c);
  });
  await origemB.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');

  const origemC = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  await origemC.carregar();
  await origemC.editar((doc, c) => salvarPessoa(doc, 'f1', { nome: 'Carla', telefone: '5511999990003' }, c));
  await origemC.conectar({ ...github.dados, caminho: 'frota.json' }, 'https://ex.test/app/');

  const armazem = new ArmazemNaMemoria();
  const equipes = new Equipes({ armazem, fetch: github.fetch, relogio });
  await equipes.carregar();

  // Entra na Frota por outro convite (sem o mesmo id) e depois entra em Eletrônica + Predial com cid-multi.
  await equipes.entrarComConvite({ ...origemC.conexao, equipe: 'Frota', id: 'cid-frota' });
  await equipes.entrarComConvite({
    ...origemA.conexao,
    id: 'cid-multi',
    equipe: 'Eletrônica',
    superAdmin: true,
    ver: [{ ...origemB.conexao, equipe: 'Predial', id: 'cid-multi' }],
  });
  assert.equal(equipes.todas.length, 3);
  assert.equal(equipes.ehSuperAdmin, true);

  // Outro aparelho tentando reutilizar o mesmo convite multi-equipe falha com ErroDeConviteUsado sem entrar.
  const outroAparelho = new Equipes({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio });
  await outroAparelho.carregar();
  await assert.rejects(() => outroAparelho.entrarComConvite({
    ...origemA.conexao,
    id: 'cid-multi',
    equipe: 'Eletrônica',
    superAdmin: true,
    ver: [{ ...origemB.conexao, equipe: 'Predial', id: 'cid-multi' }],
  }), ErroDeConviteUsado);
  assert.equal(outroAparelho.ehSuperAdmin, false);
  assert.equal(outroAparelho.estado.ligada, false);

  // Admin revoga cid-multi na Eletrônica e sincroniza.
  await origemA.editar((doc, c) => revogarConvite(doc, 'cid-multi', 500, c));
  await origemA.sincronizarAgora();

  await equipes.sincronizarTodas();

  // Eletrônica e Predial saíram; Frota permaneceu; superAdmin foi desativado; avisoRevogacao foi gravado.
  assert.deepEqual(equipes.todas.map((e) => e.nome), ['Frota']);
  assert.equal(equipes.ehSuperAdmin, false);
  assert.match(equipes.avisoRevogacao, /Eletrônica, Predial/);

  // Reabrir o link revogado rejeita com ErroDeConviteRevogado sem alterar Frota.
  await assert.rejects(() => equipes.entrarComConvite({ ...origemA.conexao, id: 'cid-multi', equipe: 'Eletrônica' }), ErroDeConviteRevogado);
  assert.deepEqual(equipes.todas.map((e) => e.nome), ['Frota']);

  // Revogar o único convite restante (cid-frota) deixa uma equipe vazia limpa e pronta para novo convite.
  await origemC.editar((doc, c) => registrarConvite(doc, 'cid-frota', { nome: 'Frota', criadoEm: 100 }, c));
  await origemC.editar((doc, c) => revogarConvite(doc, 'cid-frota', 700, c));
  await origemC.sincronizarAgora();
  await equipes.sincronizarTodas();

  assert.equal(equipes.todas.length, 1);
  assert.equal(equipes.estado.ligada, false);
  assert.equal(equipes.permissoes(), null);
  assert.equal(equipes.ehSomenteLeitura(), false);
  assert.match(equipes.avisoRevogacao, /Frota/);
});
