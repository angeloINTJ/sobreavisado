/**
 * equipes.test.mjs — o gerenciador de múltiplas equipes (Eletrônica e Predial),
 * a migração da 0.3.0 e o isolamento entre as planilhas no mesmo aparelho.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { ArmazemNaMemoria } from '../app/js/dados/armazem.js';
import { acessoDaLicenca, definirAcesso } from '../app/js/dominio/acessos.js';
import { ficarComDia, registrarConvite, removerPessoa, revogarConvite, salvarPessoa } from '../app/js/dominio/edicao.js';
import { documentoVazio } from '../app/js/dominio/escala.js';
import { definirIdentidade } from '../app/js/dominio/identidades.js';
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
  assert.equal(documentoVazio().formato, 10);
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

// Controles negativos: o uso que cria o registro do convite na equipe extra sem a marca de extra (a linha do convite e
// "Mudar acesso" diriam "participa" a quem só consulta) ou sem o Modo administrador que a entrada levou; e a entrada
// que não leva à extra o administrador do principal (permissoesDaExtra devolvendo []).
test('convite com equipe extra: a entrada leva o administrador do principal, e o uso a registra como o link deu', async () => {
  const github = criarGitHubFalso();
  const origemA = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(1000) });
  await origemA.carregar();
  await origemA.editar((doc, c) => salvarPessoa(doc, 'e1', { nome: 'Ana Lima', telefone: '5511999990001' }, c));
  await origemA.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');
  const origemB = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(2000) });
  await origemB.carregar();
  await origemB.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');

  const equipes = new Equipes({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(3000) });
  await equipes.carregar();
  await equipes.entrarComConvite({
    ...origemA.conexao, id: 'cid-extra', equipe: 'Eletrônica', pessoa: 'e1', pessoaNome: 'Ana Lima', perms: ['widget', 'admin'],
    ver: [{ ...origemB.conexao, equipe: 'Predial', id: 'cid-extra' }],
  });
  const [eletronica, predial] = ['Eletrônica', 'Predial'].map((nome) => equipes.todas.find((entrada) => entrada.nome === nome));
  assert.equal(equipes.ehSomenteLeitura(predial.id), true);
  assert.deepEqual(equipes.permissoes(predial.id), ['admin'], 'a extra leva o administrador do principal');

  // A Predial não tinha o registro do convite (quem convidou só a consultava): o uso o cria, com a marca de extra.
  const naExtra = predial.estado.documento.convites['cid-extra'];
  assert.deepEqual({ nome: naExtra.nome, pessoa: naExtra.pessoa, perms: naExtra.perms }, { nome: 'Ana Lima (consulta)', pessoa: null, perms: ['admin'] });
  assert.deepEqual(acessoDaLicenca(predial.estado.documento, 'cid-extra'), { somenteLeitura: true, perms: ['admin'], registrado: false });
  assert.deepEqual(acessoDaLicenca(eletronica.estado.documento, 'cid-extra'), { somenteLeitura: false, perms: ['widget', 'admin'], registrado: false });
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

// Controles negativos: permissoes() e ehSomenteLeitura() lendo só o guardado na entrada (a mudança do emissor nunca
// chega), ou o Super administrador seguindo o registro (perderia o acesso total).
test('Equipes: o acesso mudado pelo emissor chega ao aparelho na sincronia, em cada equipe do convite', async () => {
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
    id: 'conv1',
    equipe: 'Eletrônica',
    perms: ['widget', 'escala'],
    ver: [{ ...origemB.conexao, equipe: 'Predial' }],
  });
  const predial = equipes.todas.find((entrada) => entrada.nome === 'Predial');
  assert.deepEqual(equipes.permissoes(), ['escala', 'widget'], 'antes, o guardado na entrada');
  assert.equal(equipes.ehSomenteLeitura(predial.id), true);

  await origemA.sincronizarAgora();
  await origemA.editar((doc, c) => definirAcesso(doc, 'conv1', { somenteLeitura: false, perms: ['montar', 'livre', 'widget'] }, c));
  await origemA.sincronizarAgora();
  await origemB.sincronizarAgora();
  await origemB.editar((doc, c) => definirAcesso(doc, 'conv1', { somenteLeitura: false, perms: ['livre'] }, c));
  await origemB.sincronizarAgora();
  await equipes.sincronizarTodas();

  assert.deepEqual(equipes.permissoes(), ['montar', 'livre', 'widget']);
  assert.equal(equipes.ehSomenteLeitura(predial.id), false, 'a Predial passou de consulta a participa');
  assert.deepEqual(equipes.permissoes(predial.id), ['livre']);
  assert.deepEqual(equipes.porId(predial.id).permissoes, ['livre'], 'porId e todas mostram o acesso que vale');
  assert.equal(equipes.todas.find((entrada) => entrada.id === predial.id).somenteLeitura, false);

  await origemA.editar((doc, c) => definirAcesso(doc, 'conv1', { somenteLeitura: true, perms: [] }, c));
  await origemA.sincronizarAgora();
  await equipes.sincronizarTodas();
  assert.equal(equipes.ehSomenteLeitura(), true, 'e volta a consulta');
  assert.equal(equipes.rebaixariaAcesso({ ...origemA.conexao, perms: ['widget'] }), false,
    'abrir um convite com mais do que a consulta de agora não é rebaixar');

  const recarregado = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date(4000) });
  await recarregado.carregar();
  assert.equal(recarregado.ehSomenteLeitura(), true, 'o acesso vem da cópia guardada da escala, ao reabrir');

  equipes.superAdmin = true;
  assert.equal(equipes.permissoes(), null);
  assert.equal(equipes.ehSomenteLeitura(), false);
  assert.equal(equipes.ativa.permissoes, null, 'todas, ativa e porId também mostram o acesso total do Super administrador');
  assert.equal(equipes.ativa.somenteLeitura, false);
  assert.equal(equipes.porId(predial.id).permissoes, null);
  assert.ok(equipes.todas.every((entrada) => entrada.permissoes === null && entrada.somenteLeitura === false));
});

// ---------------------------------------------------------------- Pessoas em mais de uma equipe (formato 8)

/** Um aparelho com Eletrônica e Predial ligadas ao mesmo GitHub falso, e a mesma pessoa (id `bruno`) nas duas. */
async function duasEquipesComBruno({ armazem = new ArmazemNaMemoria(), github = criarGitHubFalso() } = {}) {
  const equipes = new Equipes({ armazem, fetch: github.fetch, relogio: () => new Date('2026-12-03T12:00:00') });
  await equipes.carregar();
  await equipes.renomear('principal', 'Eletrônica');
  await equipes.estado.editar((doc, c) => salvarPessoa(doc, 'bruno', { nome: 'Bruno Reis', telefone: '' }, c));
  await equipes.estado.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');
  const eletronica = equipes.ativa;
  const predial = await equipes.criar('Predial');
  await equipes.estado.editar((doc, c) => salvarPessoa(doc, 'bruno', { nome: 'Bruno R.', telefone: '' }, c));
  await equipes.estado.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');
  return { equipes, github, armazem, eletronica: equipes.porId(eletronica.id), predial: equipes.porId(predial.id) };
}

// Controles negativos: devolver a cópia local mesmo depois de uma rodada que não conseguiu lê-la (falha aberta), ou
// tratar a falta de rede como ilegível (sem rede, nada com a outra equipe poderia ser montado).
test('Equipes: as escalas de fora são as outras equipes ligadas, e a que não se conseguiu ler vem sem documento', async () => {
  const { equipes, github, eletronica, predial } = await duasEquipesComBruno();
  const local = await equipes.criar('Sem GitHub');
  const escalas = equipes.escalasDeFora(eletronica.id);
  assert.deepEqual(escalas.map(({ equipe, nome }) => ({ equipe, nome })),
    [{ equipe: `${github.dados.dono}/${github.dados.repo}/predial.json`, nome: 'Predial' }], 'nem a própria, nem a que não está ligada');
  assert.equal(escalas[0].documento, predial.estado.documento);
  assert.equal(equipes.escalasDeFora(local.id).length, 2);
  for (const tipo of ['rede', 'limite', 'conflito', 'inesperado']) {
    predial.estado.sincronia = { ...predial.estado.sincronia, erro: { tipo, mensagem: tipo } };
    assert.equal(equipes.escalasDeFora(eletronica.id)[0].documento, predial.estado.documento, `${tipo}: passa sozinho, e vale a última leitura boa`);
  }
  for (const tipo of ['ErroDeCifra', 'ErroDeFormato', 'token', 'permissao', 'nao-encontrado', 'revogado', 'ErroDeConviteUsado']) {
    predial.estado.sincronia = { ...predial.estado.sincronia, erro: { tipo, mensagem: tipo } };
    assert.equal(equipes.escalasDeFora(eletronica.id)[0].documento, null, tipo);
  }
});

// Controles negativos: não reconciliar depois da sincronia (as marcas só viriam com a tela de adicionar), ou reconciliar
// gravando de novo a marca que já está (cada sincronia carimbaria as marcas outra vez).
// O laço da reconciliação é impedido em `estado.editar` (a edição que não muda nada não avisa; tests/estado.test.mjs); o
// limite de tempo segura o runner se ele voltar.
test('Equipes: a sincronia grava a marca de quem está nas duas escalas, nos dois documentos, uma vez só', { timeout: 10_000 }, async () => {
  const { equipes, github, eletronica, predial } = await duasEquipesComBruno();
  const [arquivoE, arquivoP] = ['eletronica.json', 'predial.json'].map((caminho) => `${github.dados.dono}/${github.dados.repo}/${caminho}`);
  await equipes.sincronizarTodas();
  assert.deepEqual(eletronica.estado.documento.vinculos[`bruno/${arquivoP}`], {
    nome: 'Predial', pessoa: 'bruno', ativo: true, t: eletronica.estado.documento.vinculos[`bruno/${arquivoP}`].t,
    por: eletronica.estado.aparelho.id,
  });
  assert.equal(predial.estado.documento.vinculos[`bruno/${arquivoE}`].pessoa, 'bruno');
  assert.equal(predial.estado.documento.vinculos[`bruno/${arquivoE}`].nome, 'Eletrônica');
  const [antesE, antesP] = [eletronica.estado.documento, predial.estado.documento];
  await equipes.reconciliarVinculos();
  assert.equal(eletronica.estado.documento, antesE, 'nada a gravar na segunda vez');
  assert.equal(predial.estado.documento, antesP);
});

// Controles negativos: preencher o "eu" do Super administrador (ele não fica preso a uma pessoa), não travar quando a
// origem é travada, ou deixar travado o "eu" vazio de quem passou de consulta a participa.
test('Equipes: quem usa o aparelho numa equipe passa a ser a mesma pessoa na outra, e a consulta que vira participa destrava', async () => {
  const { equipes, eletronica, predial } = await duasEquipesComBruno();
  await eletronica.estado.definirEu('bruno', { travar: true });
  assert.equal(predial.estado.aparelho.eu, null);
  equipes.superAdmin = true;
  await equipes.ajustarIdentidades();
  assert.equal(predial.estado.aparelho.eu, null, 'o Super administrador não fica preso a uma pessoa');
  equipes.superAdmin = false;
  await equipes.ajustarIdentidades();
  assert.equal(predial.estado.aparelho.eu, 'bruno');
  assert.equal(predial.estado.aparelho.euTravado, true, 'travado, porque na Eletrônica é travado');

  const github = criarGitHubFalso();
  const origemA = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(1000) });
  await origemA.carregar();
  await origemA.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');
  const origemB = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(2000) });
  await origemB.carregar();
  await origemB.editar((doc, c) => salvarPessoa(doc, 'p1', { nome: 'Diego Alves', telefone: '' }, c));
  await origemB.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');
  const convidado = new Equipes({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(3000) });
  await convidado.carregar();
  await convidado.entrarComConvite({ ...origemA.conexao, id: 'conv1', equipe: 'Eletrônica', ver: [{ ...origemB.conexao, equipe: 'Predial' }] });
  const consulta = convidado.todas.find((entrada) => entrada.nome === 'Predial');
  assert.deepEqual([consulta.estado.aparelho.eu, consulta.estado.aparelho.euTravado], [null, true], 'a consulta entra travada');
  await origemB.sincronizarAgora();
  await origemB.editar((doc, c) => definirAcesso(doc, 'conv1', { somenteLeitura: false, perms: [] }, c));
  await origemB.sincronizarAgora();
  await convidado.sincronizarTodas();
  assert.equal(convidado.ehSomenteLeitura(consulta.id), false);
  assert.deepEqual([consulta.estado.aparelho.eu, consulta.estado.aparelho.euTravado], [null, false], 'participa: escolhe quem usa');
});

// Controle negativo: sincronizarOutras que não sincroniza a outra equipe (a decisão conferiria uma cópia velha de lá).
test('Equipes: sincronizar as outras traz a escala nova de lá antes de decidir aqui', async () => {
  const { equipes, github, eletronica, predial } = await duasEquipesComBruno();
  await equipes.sincronizarTodas();
  const outroAparelho = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date('2026-12-03T13:00:00') });
  await outroAparelho.carregar();
  await outroAparelho.entrarComConvite({ ...predial.estado.conexao, app: 'https://ex.test/app/' });
  await outroAparelho.editar((doc, c) => salvarPessoa(doc, 'nova', { nome: 'Nova Pessoa', telefone: '' }, c));
  await outroAparelho.sincronizarAgora();
  assert.equal(Object.hasOwn(predial.estado.documento.pessoas, 'nova'), false);
  await equipes.sincronizarOutras(eletronica.id);
  assert.equal(Object.hasOwn(predial.estado.documento.pessoas, 'nova'), true);
});

// ---------------------------------------------------------------- Quem usa o aparelho de cada convite (formato 10)

/**
 * A Eletrônica (Ana Lima e Bruno Reis) e a Predial (Diego Alves e o mesmo Bruno, com o id dele), cada uma num
 * aparelho de quem convida, ligadas ao mesmo GitHub falso, e o aparelho do convidado, ainda vazio.
 */
async function licencaComDuasEquipes() {
  const github = criarGitHubFalso();
  const origemA = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(1000) });
  await origemA.carregar();
  await origemA.editar((doc, c) => salvarPessoa(doc, 'e1', { nome: 'Ana Lima', telefone: '' }, c));
  await origemA.editar((doc, c) => salvarPessoa(doc, 'e2', { nome: 'Bruno Reis', telefone: '' }, c));
  await origemA.conectar({ ...github.dados, caminho: 'eletronica.json' }, 'https://ex.test/app/');
  const origemB = new Estado({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(2000) });
  await origemB.carregar();
  await origemB.editar((doc, c) => salvarPessoa(doc, 'p1', { nome: 'Diego Alves', telefone: '' }, c));
  await origemB.editar((doc, c) => salvarPessoa(doc, 'e2', { nome: 'Bruno Reis', telefone: '' }, c));
  await origemB.conectar({ ...github.dados, caminho: 'predial.json' }, 'https://ex.test/app/');
  const convidado = new Equipes({ armazem: new ArmazemNaMemoria(), fetch: github.fetch, relogio: () => new Date(3000) });
  await convidado.carregar();
  const entrar = (partes) => convidado.entrarComConvite({
    ...origemA.conexao, id: 'conv1', equipe: 'Eletrônica', ver: [{ ...origemB.conexao, equipe: 'Predial' }], ...partes,
  });
  const quem = (nome) => {
    const { estado } = convidado.todas.find((entrada) => entrada.nome === nome);
    return [estado.aparelho.eu, estado.aparelho.euTravado];
  };
  /** O emissor muda a pessoa do convite na Eletrônica, a principal, e o convidado sincroniza. */
  const mudarPessoa = async (identidade) => {
    await origemA.sincronizarAgora();
    await origemA.editar((doc, c) => definirIdentidade(doc, 'conv1', identidade, c));
    await origemA.sincronizarAgora();
    await convidado.sincronizarTodas();
  };
  return { github, origemA, origemB, convidado, entrar, quem, mudarPessoa };
}

// Controles negativos: a correspondência ou o destravar da consulta que vira participa (a regra da 0.6.0) passando por
// cima do "ninguém em especial".
test('Equipes: o convite "ninguém em especial" trava sem pessoa a principal e a extra, mesmo com a extra participando', async () => {
  const { origemB, convidado, entrar, quem } = await licencaComDuasEquipes();
  await entrar({ ninguem: true });
  assert.deepEqual(quem('Eletrônica'), [null, true]);
  assert.deepEqual(quem('Predial'), [null, true]);
  const predial = convidado.todas.find((entrada) => entrada.nome === 'Predial');
  assert.equal(predial.estado.documento.convites.conv1.ninguem, true, 'o uso grava o ninguém também na extra');
  await origemB.sincronizarAgora();
  await origemB.editar((doc, c) => definirAcesso(doc, 'conv1', { somenteLeitura: false, perms: [] }, c));
  await origemB.sincronizarAgora();
  await convidado.sincronizarTodas();
  assert.equal(convidado.ehSomenteLeitura(predial.id), false, 'a Predial passou a participa');
  assert.deepEqual(quem('Predial'), [null, true], 'e continua sem pessoa e travada');
});

// Controles negativos: não seguir o registro da principal, manter a correspondência velha na extra, zerar quem usa ao
// destravar, ou destravar quando a pessoa sai da escala.
test('Equipes: a pessoa mudada pelo emissor chega ao convidado, na principal e na pessoa correspondente da extra', async () => {
  const { origemA, entrar, quem, mudarPessoa, convidado } = await licencaComDuasEquipes();
  await entrar({ pessoa: 'e1', pessoaNome: 'Ana Lima' });
  assert.deepEqual(quem('Eletrônica'), ['e1', true]);
  assert.deepEqual(quem('Predial'), [null, true], 'Ana não está na Predial');

  await mudarPessoa({ pessoa: 'e2', ninguem: false });
  assert.deepEqual(quem('Eletrônica'), ['e2', true], 'a principal fica em Bruno');
  assert.deepEqual(quem('Predial'), ['e2', true], 'e a Predial no Bruno de lá');

  await mudarPessoa({ pessoa: null, ninguem: false });
  assert.deepEqual(quem('Eletrônica'), ['e2', false], 'qualquer pessoa: destrava e mantém quem estava');
  assert.deepEqual(quem('Predial'), [null, true], 'a Predial, só de consulta, fica sem pessoa');

  await mudarPessoa({ pessoa: null, ninguem: true });
  assert.deepEqual(quem('Eletrônica'), [null, true]);
  assert.deepEqual(quem('Predial'), [null, true]);

  await mudarPessoa({ pessoa: 'e2', ninguem: false });
  await origemA.editar((doc, c) => removerPessoa(doc, 'e2', c));
  await origemA.sincronizarAgora();
  await convidado.sincronizarTodas();
  assert.deepEqual(quem('Eletrônica'), [null, true], 'a pessoa saiu da escala: sem pessoa, e travado');
});

// Controles negativos: aplicar qualquer registro de identidade da escala (o de um convite que o aparelho emitiu mudaria
// quem usa o próprio aparelho), ou aplicar a regra só na sincronia seguinte à entrada.
test('Equipes: o registro vale já na entrada, e o de outro convite não muda quem usa o aparelho', async () => {
  const { origemA, convidado, entrar, quem } = await licencaComDuasEquipes();
  // Um aparelho que já tem uma escala: a entrada cria equipes novas, que ainda não são ouvidas durante ela.
  await convidado.estado.editar((doc, c) => salvarPessoa(doc, 'x1', { nome: 'Xavier', telefone: '' }, c));
  await origemA.editar((doc, c) => registrarConvite(doc, 'conv1', { pessoa: 'e1', nome: 'Ana Lima', criadoEm: 900 }, c));
  await origemA.editar((doc, c) => definirIdentidade(doc, 'conv1', { pessoa: 'e2', ninguem: false }, c));
  await origemA.sincronizarAgora();
  await entrar({ pessoa: 'e1', pessoaNome: 'Ana Lima' });
  assert.deepEqual(quem('Eletrônica'), ['e2', true], 'o link dizia Ana, mas o registro, já mudado, diz Bruno');

  const eletronica = convidado.todas.find((entrada) => entrada.nome === 'Eletrônica');
  await eletronica.estado.editar((doc, c) => definirIdentidade(doc, 'outro-convite', { pessoa: 'e1', ninguem: false }, c));
  await convidado.ajustarIdentidades();
  assert.deepEqual(quem('Eletrônica'), ['e2', true], 'o registro de outro convite não conta');
});

// Controle negativo: o aviso que não conta o "ninguém em especial" como trava (entrar por ele tiraria a pessoa calado).
test('Equipes: abrir um convite "ninguém em especial" num aparelho com pessoa ou destravado é rebaixar', async () => {
  const { origemA, convidado, entrar } = await licencaComDuasEquipes();
  await entrar({});
  assert.equal(convidado.rebaixariaAcesso({ ...origemA.conexao, ninguem: true }), true, 'destravado, passaria a travado');
  await entrar({ id: 'conv2', pessoa: 'e1', pessoaNome: 'Ana Lima' });
  assert.equal(convidado.rebaixariaAcesso({ ...origemA.conexao, ninguem: true }), true, 'com pessoa, passaria a ninguém');
  assert.equal(convidado.rebaixariaAcesso({ ...origemA.conexao, pessoa: 'e1' }), false, 'a mesma pessoa não é rebaixar');
});

// Controle negativo: a correspondência que trava a equipe de um convite "Qualquer pessoa" (quem usa o aparelho não
// poderia trocar o nome que veio de outra equipe, e o convite diz que ele escolhe).
test('Equipes: no convite "Qualquer pessoa", a pessoa que vem de outra equipe entra sem trava', async () => {
  const { origemA, origemB, convidado, quem } = await licencaComDuasEquipes();
  await convidado.entrarComConvite({ ...origemA.conexao, id: 'conv-a', equipe: 'Eletrônica', pessoa: 'e2', pessoaNome: 'Bruno Reis' });
  assert.deepEqual(quem('Eletrônica'), ['e2', true]);
  // Logo depois da entrada, que acerta quem usa o aparelho uma vez: a primeira passada já sai sem trava, e a tela não
  // mostra uma trava passageira até a passada seguinte.
  await convidado.entrarComConvite({ ...origemB.conexao, id: 'conv-b', equipe: 'Predial' });
  assert.deepEqual(quem('Predial'), ['e2', false], 'o mesmo Bruno, que ele pode trocar');
});

// Controles negativos: sem a regra, a equipe caía no caminho antigo, que destrava o "eu" vazio de quem participa. A trava
// se soltaria enquanto a escala que decide não se lê (o token, a chave, o arquivo), e a pessoa poderia escolher-se.
test('Equipes: a trava fica como está enquanto a escala que decide não se lê', async () => {
  const { origemB, convidado, entrar, quem } = await licencaComDuasEquipes();
  await entrar({ pessoa: 'e1', pessoaNome: 'Ana Lima' });
  await origemB.sincronizarAgora();
  await origemB.editar((doc, c) => definirAcesso(doc, 'conv1', { somenteLeitura: false, perms: [] }, c));
  await origemB.sincronizarAgora();
  await convidado.sincronizarTodas();
  const eletronica = convidado.todas.find((entrada) => entrada.nome === 'Eletrônica');
  const predial = convidado.todas.find((entrada) => entrada.nome === 'Predial');
  assert.equal(convidado.ehSomenteLeitura(predial.id), false, 'a Predial participa');
  assert.deepEqual(quem('Predial'), [null, true], 'Ana não está na Predial: sem pessoa, e travada');

  const falhar = (entrada) => {
    entrada.estado.sincronia = { ...entrada.estado.sincronia, erro: { tipo: 'chave', mensagem: 'chave trocada' } };
  };
  const ler = (entrada) => {
    entrada.estado.sincronia = { ...entrada.estado.sincronia, erro: null };
  };
  falhar(eletronica);
  await convidado.ajustarIdentidades();
  assert.deepEqual(quem('Predial'), [null, true], 'a principal não se lê: a extra continua travada');
  assert.deepEqual(quem('Eletrônica'), ['e1', true], 'e a principal continua com Ana');
  ler(eletronica);
  falhar(predial);
  await convidado.ajustarIdentidades();
  assert.deepEqual(quem('Predial'), [null, true], 'a própria extra não se lê: continua travada');
  ler(predial);
  await convidado.ajustarIdentidades();
  assert.deepEqual(quem('Predial'), [null, true], 'as duas se leem: a regra decide, e decide o mesmo');
});

// Controle negativo: ler a licença no item da lista antes da conexão. Na entrada por um convite novo numa equipe que já
// existe, a conexão muda antes do item, e o ajuste que roda no meio aplicaria a regra do convite velho: o Super
// administrador voltaria travado na pessoa do convite pessoal de antes.
test('Equipes: o convite de Super administrador num aparelho travado numa pessoa o deixa sem pessoa e sem trava', async () => {
  const { origemA, convidado, entrar, quem } = await licencaComDuasEquipes();
  await entrar({ pessoa: 'e1', pessoaNome: 'Ana Lima' });
  assert.deepEqual(quem('Eletrônica'), ['e1', true]);
  await origemA.sincronizarAgora();
  await origemA.editar((doc, c) => registrarConvite(doc, 'super1', { nome: 'Super administrador', superAdmin: true, criadoEm: 900 }, c));
  await origemA.sincronizarAgora();
  // Quem usa o aparelho demora a se gravar, como no IndexedDB: o ajuste que a entrada agendou roda enquanto ela espera,
  // antes de o item da lista receber o convite novo.
  const { armazem } = convidado;
  const gravar = armazem.gravar.bind(armazem);
  armazem.gravar = async (chave, valor) => {
    if (chave === 'aparelho' || chave.endsWith(':eu')) await new Promise((pronto) => setTimeout(pronto, 20));
    return gravar(chave, valor);
  };
  await convidado.entrarComConvite({ ...origemA.conexao, id: 'super1', equipe: 'Eletrônica', superAdmin: true });
  assert.equal(convidado.ehSuperAdmin, true);
  assert.deepEqual(quem('Eletrônica'), [null, false], 'o Super administrador não fica preso a ninguém');
});

// Controle negativo: sem regra quando a principal sai do aparelho. O caminho antigo destravaria a extra, e o convidado
// escolheria qualquer pessoa dela sem o convite mudar (achado do revisor, 2026-12-10).
test('Equipes: tirar a escala principal do aparelho não solta a trava das outras equipes da licença', async () => {
  for (const tirar of ['remover', 'sair']) {
    const { origemB, convidado, entrar, quem } = await licencaComDuasEquipes();
    await entrar({ pessoa: 'e1', pessoaNome: 'Ana Lima' });
    await origemB.sincronizarAgora();
    await origemB.editar((doc, c) => definirAcesso(doc, 'conv1', { somenteLeitura: false, perms: [] }, c));
    await origemB.sincronizarAgora();
    await convidado.sincronizarTodas();
    assert.deepEqual(quem('Predial'), [null, true], `${tirar}: a Predial participa, sem Ana, travada`);
    const eletronica = convidado.todas.find((entrada) => entrada.nome === 'Eletrônica');
    if (tirar === 'remover') {
      await convidado.selecionar(convidado.todas.find((entrada) => entrada.nome === 'Predial').id);
      await convidado.remover(eletronica.id);
    } else {
      await eletronica.estado.sair();
      assert.deepEqual(quem('Eletrônica'), [null, false], 'quem sai da escala sai sem pessoa e sem trava');
    }
    await convidado.ajustarIdentidades();
    assert.deepEqual(quem('Predial'), [null, true], `${tirar}: a Predial continua sem pessoa e travada`);
  }
});

// Controle negativo: ler a licença no item da lista, que guarda o id velho depois de "Sair da escala". A escala que o
// aparelho liga depois nesse lugar ficaria presa ao convite de antes, sem deixar escolher a pessoa.
test('Equipes: a equipe que sai da escala e liga outra deixa de seguir o convite de antes', async () => {
  const { github, convidado, entrar, quem } = await licencaComDuasEquipes();
  await entrar({ pessoa: 'e1', pessoaNome: 'Ana Lima' });
  assert.deepEqual(quem('Predial'), [null, true], 'Ana não está na Predial');
  const predial = convidado.todas.find((entrada) => entrada.nome === 'Predial');
  await predial.estado.sair();
  await predial.estado.editar((doc, c) => salvarPessoa(doc, 'z1', { nome: 'Zeca', telefone: '' }, c));
  await predial.estado.conectar({ ...github.dados, caminho: 'propria.json' }, 'https://ex.test/app/');
  await convidado.ajustarIdentidades();
  assert.deepEqual(quem('Predial'), [null, false], 'a escala nova é deste aparelho: sem trava');
  assert.deepEqual(quem('Eletrônica'), ['e1', true], 'e a Eletrônica continua com Ana');
});
