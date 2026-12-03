#!/usr/bin/env node
/**
 * fluxo.e2e.mjs — o caminho do revezamento de ponta a ponta, num Chromium
 * real, com dois "aparelhos" e o GitHub falso (tests/apoio/github_falso.mjs).
 *
 * O QUE CONFERE
 * -------------
 * O que os testes de unidade não alcançam: o app de verdade, com IndexedDB,
 * WebCrypto, service worker e a política de segurança de conteúdo ligados.
 *
 *   1. primeira abertura vazia; cadastro de três pessoas, uma com foto que
 *      chega com EXIF e é guardada sem ele;
 *   2. a proposta do mês: o aparelho A monta a escala deste mês e a do
 *      próximo com a semana modelo (escolhendo quem usa o aparelho ali
 *      mesmo), e os dias continuam sem ninguém na escala aceita; Mês e Agora
 *      dizem quem falta aceitar; substituir a proposta pede confirmação; o
 *      segundo mês continua o rodízio sem regravar o modelo;
 *   3. ligar ao GitHub: no arquivo só há cifra; "Pedir aceite" abre o
 *      WhatsApp de Bruno com o endereço da proposta e sem o convite, e diz
 *      que Carla não tem WhatsApp;
 *   4. o convite leva a escala ao aparelho B; B aceita como Bruno, com os
 *      dias que a tela mostrou, e passa o aparelho a Carla; A edita um dia de
 *      Bruno, e só o aceite dele cai; Carla aceita com a tela de antes da
 *      edição e ouve que a proposta mudou, a tela se redesenha, ela aceita;
 *      Bruno aceita de novo: as escalas dos dois meses passam a valer;
 *   5. só então, com dias aceitos: a tela Agora mostra quem o domínio diz que
 *      está de sobreaviso, com o link do WhatsApp; a folha do dia troca a
 *      pessoa; "Trocar com outro dia" troca dois dias (as edições diretas
 *      viram pedidos no passo 9 do plano);
 *   5a. edições simultâneas dos dois aparelhos convergem; uma edição sem rede
 *      sobe quando a rede volta;
 *   5b. ausências: no aparelho B, quem usa o aparelho é escolhido no próprio
 *      formulário (o foco vai para o primeiro campo) e cada campo erra por si;
 *      o formulário tem uma região viva só, a 24 px do último campo e do botão,
 *      e a falha ao guardar entra nela; as férias de Bruno chegam ao aparelho A
 *      (ponto e nomes no dia do calendário, "Ausentes neste dia" na folha); a
 *      ausência de Ana que se cruza com a dele é aviso, não bloqueio: o aviso
 *      sai e volta com as datas, e o Fim acompanha um Início que passou dele;
 *      a de outra pessoa abre só para leitura; cancelar pede confirmação, e o
 *      endereço da cancelada diz "cancelada"; as passadas ficam recolhidas e
 *      abrem só para leitura; "constructor" na URL, e a ausência de quem a
 *      escala não conhece, abrem "não encontrada" (a proposta de um mês que
 *      não existe também); um endereço mal codificado abre "Página não
 *      encontrada", sem exceção;
 *   5c. a prévia do modelo diz quem fica no lugar de quem está de férias; a
 *      folha da proposta mostra quem está ausente desabilitado, com o motivo;
 *      a proposta que a escala deixou para trás se refaz e mostra o choque;
 *   6. o link do widget (aparelho Android) e o app abrindo sem rede;
 *   7. nenhuma exceção, nenhum erro de console, nenhuma violação de CSP.
 *
 * Grava capturas de tela dos dois temas em tests/e2e/saida/ (fora do git),
 * para a revisão visual do checklist do ANGULO.md §8.
 *
 * USO
 * ---
 *   NODE_PATH=<um node_modules com o playwright> npm run e2e
 */
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { criarServidor } from '../../tools/servir.mjs';
import { criarGitHubFalso } from '../apoio/github_falso.mjs';
import { decifrar } from '../../app/js/dados/cripto.js';
import { deBase64Url } from '../../app/js/dominio/base64.js';
import { linkDoWhatsApp } from '../../app/js/dominio/contatos.js';
import { linkDoConvite } from '../../app/js/dominio/convite.js';
import { chaveDe, diasDoMes, somarDias } from '../../app/js/dominio/datas.js';
import { ajustesDe, ordemDoRodizio } from '../../app/js/dominio/escala.js';
import { mensagemDoAceiteDoMes } from '../../app/js/dominio/mensagens.js';
import { canonico } from '../../app/js/dominio/mesclagem.js';
import { diaDePlantao, diaEncerrado, plantaoAgora } from '../../app/js/dominio/plantao.js';
import { propostaDoModelo, situacaoDaProposta } from '../../app/js/dominio/propostas.js';
import {
  agruparDias, diaCurto, diaLongo, fraseDeQuemFalta, intervaloDeDias, listarDias, maiuscula, tituloDoMes,
} from '../../app/js/dominio/textos.js';

const { chromium } = createRequire(import.meta.url)('playwright');

const AQUI = dirname(fileURLToPath(import.meta.url));
const SAIDA = join(AQUI, 'saida');
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const SEGREDO_DO_EXIF = 'GPS-LOCAL-SECRETO';

/** As páginas abertas, para a captura de tela de quando um passo falha. */
const PAGINAS = new Map();

/**
 * Um passo nomeado: o log diz onde o fluxo parou quando algo falha, e cada
 * aparelho deixa uma captura da tela daquele momento em tests/e2e/saida/.
 */
async function passo(nome, trabalho) {
  process.stdout.write(`- ${nome} ... `);
  try {
    await trabalho();
  } catch (erro) {
    for (const [aparelho, pagina] of PAGINAS) {
      await pagina.screenshot({ path: join(SAIDA, `falha-${aparelho}.png`), fullPage: true }).catch(() => {});
      writeFileSync(join(SAIDA, `falha-${aparelho}.txt`), `${pagina.url()}\n\n${await pagina.locator('body').innerText().catch(() => '')}`);
    }
    throw erro;
  }
  console.log('feito');
}

/** Um JPEG de verdade (gerado pelo Chromium) com um bloco EXIF plantado logo depois do SOI. */
async function jpegComExif(pagina) {
  const base64 = await pagina.evaluate(() => {
    const tela = document.createElement('canvas');
    tela.width = 300;
    tela.height = 400;
    const pincel = tela.getContext('2d');
    pincel.fillStyle = 'gray';
    pincel.fillRect(0, 0, 300, 400);
    return tela.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  const jpeg = Buffer.from(base64, 'base64');
  const carga = Buffer.concat([Buffer.from('Exif\0\0'), Buffer.from(SEGREDO_DO_EXIF)]);
  const tamanho = Buffer.alloc(2);
  tamanho.writeUInt16BE(carga.length + 2);
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1]), tamanho, carga, jpeg.subarray(2)]);
}

/** Lê uma chave do IndexedDB do app, na página. */
function lerDoArmazem(pagina, chave) {
  return pagina.evaluate((nome) => new Promise((resolver, rejeitar) => {
    const pedido = indexedDB.open('sobreavisado', 1);
    pedido.onerror = () => rejeitar(pedido.error);
    pedido.onsuccess = () => {
      const leitura = pedido.result.transaction('chaves').objectStore('chaves').get(nome);
      leitura.onsuccess = () => resolver(leitura.result);
      leitura.onerror = () => rejeitar(leitura.error);
    };
  }), chave);
}

/** Grava uma chave no IndexedDB do app, na página: para um estado que a tela não cria. */
function gravarNoArmazem(pagina, chave, valor) {
  return pagina.evaluate(([nome, dado]) => new Promise((resolver, rejeitar) => {
    const pedido = indexedDB.open('sobreavisado', 1);
    pedido.onerror = () => rejeitar(pedido.error);
    pedido.onsuccess = () => {
      const escrita = pedido.result.transaction('chaves', 'readwrite').objectStore('chaves').put(dado, nome);
      escrita.onsuccess = () => resolver();
      escrita.onerror = () => rejeitar(escrita.error);
    };
  }), [chave, valor]);
}

/** Espera uma condição sobre a página, conferindo de novo até dar certo. */
async function esperarAte(condicao, descricao, limite = 10_000) {
  const fim = Date.now() + limite;
  for (;;) {
    if (await condicao()) return;
    if (Date.now() > fim) throw new Error(`não aconteceu: ${descricao}`);
    await new Promise((resolver) => { setTimeout(resolver, 100); });
  }
}

/** Abre um aparelho: contexto próprio, apontado para o GitHub falso, vigiado. */
async function abrirAparelho(navegador, base, problemas, { nome, android = false, tema = 'light' } = {}) {
  const contexto = await navegador.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    colorScheme: tema, userAgent: android ? UA_ANDROID : undefined, serviceWorkers: 'allow',
  });
  await contexto.addInitScript(() => localStorage.setItem('sobreavisado:api', 'falsa'));
  const pagina = await contexto.newPage();
  PAGINAS.set(nome, pagina);
  pagina.on('pageerror', (erro) => problemas.push(`[${nome}] exceção: ${erro.message}`));
  pagina.on('console', (mensagem) => {
    if (mensagem.type() === 'error') problemas.push(`[${nome}] console: ${mensagem.text()} (${mensagem.location()?.url ?? ''})`);
  });
  await pagina.goto(base);
  return { contexto, pagina };
}

async function principal() {
  rmSync(SAIDA, { recursive: true, force: true });
  mkdirSync(SAIDA, { recursive: true });

  const github = criarGitHubFalso();
  const servidor = criarServidor({ apiFalsa: github.fetch });
  await new Promise((resolver) => { servidor.listen(0, resolver); });
  const base = `http://localhost:${servidor.address().port}/`;
  const problemas = [];
  const navegador = await chromium.launch();

  try {
    const { contexto: contextoA, pagina: a } = await abrirAparelho(navegador, base, problemas, { nome: 'A', android: true });
    const capturar = async (pagina, nome) => {
      for (const tema of ['claro', 'escuro']) {
        await pagina.evaluate((valor) => { document.documentElement.dataset.theme = valor; }, tema);
        await pagina.screenshot({ path: join(SAIDA, `${nome}-${tema}.png`), fullPage: true });
      }
      await pagina.evaluate(() => { document.documentElement.dataset.theme = 'claro'; });
    };
    const rotuloDoDia = (chave) => maiuscula(diaLongo(chave));
    const sincronizar = (pagina) => pagina.evaluate(() => document.querySelector('[aria-label="Sincronizar agora"]')?.click());
    // O vão vertical, em px, entre o pé de um elemento e o topo de outro. A folga da grade do formulário é de 24.
    const vaoEntre = async (pagina, acima, abaixo) => Math.round(await pagina.evaluate(([de, ate]) => (
      document.querySelector(ate).getBoundingClientRect().top - document.querySelector(de).getBoundingClientRect().bottom
    ), [acima, abaixo]));
    // As regiões vivas de um trecho da tela, e se alguma está dentro de outra: região dentro de região é lida duas vezes.
    const regioesVivasEm = (pagina, trecho) => pagina.evaluate((onde) => [...document.querySelectorAll(
      [`${onde} [aria-live]`, `${onde} [role="alert"]`, `${onde} [role="status"]`].join(', '),
    )].filter((regiao) => !regiao.matches('.linha-sincronia')).map((regiao) => ({
      viva: regiao.getAttribute('aria-live') ?? regiao.getAttribute('role'),
      dentroDeOutra: regiao.parentElement.closest('[aria-live], [role="alert"], [role="status"]') !== null,
    })), trecho);
    // As do formulário aberto; e as da tela da proposta, fora a linha de sincronia que toda tela principal tem.
    const regioesVivas = (pagina) => regioesVivasEm(pagina, 'form');
    const regioesDaProposta = (pagina) => regioesVivasEm(pagina, 'main');
    const UMA_REGIAO_VIVA = [{ viva: 'polite', dentroDeOutra: false }];

    // ---- a proposta do mês
    const agoraDe = async (pagina) => new Date(await pagina.evaluate(() => Date.now()));
    const mesSeguinte = (mes) => {
      const [ano, numero] = mes.split('-').map(Number);
      return numero === 12 ? `${ano + 1}-01` : `${ano}-${String(numero + 1).padStart(2, '0')}`;
    };
    const tituloDe = (mes) => tituloDoMes(...mes.split('-').map(Number));
    const nomeDoMes = (mes) => tituloDe(mes).split(' ')[0].toLocaleLowerCase('pt-BR');
    const idDe = (documento, nome) => Object.keys(documento.pessoas).find((id) => documento.pessoas[id].nome === nome);
    const seloDe = (pagina, nome, texto) => pagina.locator('li.linha-aceite', { hasText: nome }).getByText(texto, { exact: true });
    // Troca quem usa o aparelho em Ajustes, como a pessoa faz ao passar o celular para outra.
    const usarComo = async (pagina, rotulo) => {
      await pagina.goto(`${base}#/ajustes`);
      await pagina.getByLabel('Quem usa este aparelho').selectOption({ label: rotulo });
      const esperado = rotulo === 'Ninguém em especial' ? null : idDe(await lerDoArmazem(pagina, 'documento'), rotulo);
      await esperarAte(async () => (await lerDoArmazem(pagina, 'aparelho')).eu === esperado, `${rotulo} usa o aparelho`);
    };
    const proposta = {};

    await passo('primeira abertura: estado vazio que diz o que fazer', async () => {
      await a.getByText('Ninguém no revezamento ainda').waitFor();
      await capturar(a, '01-vazio');
    });

    await passo('cadastrar três pessoas; a foto chega com EXIF e é guardada sem ele', async () => {
      const foto = await jpegComExif(a);
      writeFileSync(join(SAIDA, 'foto-com-exif.jpg'), foto);
      assert.ok(foto.includes(SEGREDO_DO_EXIF), 'o teste planta o EXIF');
      const cadastrar = async (nome, telefone, comFoto = false) => {
        await a.goto(`${base}#/pessoas/nova`);
        await a.getByLabel('Nome').fill(nome);
        if (telefone) await a.getByLabel('WhatsApp').fill(telefone);
        if (comFoto) {
          await a.locator('input[type=file]').setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: foto });
          await a.getByText('Trocar foto').waitFor();
        }
        await a.getByRole('button', { name: 'Salvar pessoa' }).click();
        await a.getByRole('heading', { name: 'Pessoas' }).waitFor();
      };
      await cadastrar('Ana Lima', '(11) 99999-0001', true);
      await cadastrar('Bruno Reis', '+55 21 98888-0002');
      await cadastrar('Carla Dias', '');
      const documento = await lerDoArmazem(a, 'documento');
      const pessoas = Object.values(documento.pessoas);
      assert.deepEqual(pessoas.map((p) => p.nome).sort(), ['Ana Lima', 'Bruno Reis', 'Carla Dias']);
      const ana = pessoas.find((p) => p.nome === 'Ana Lima');
      assert.equal(ana.telefone, '5511999990001');
      assert.match(ana.foto, /^data:image\/jpeg;base64,/);
      assert.equal(Buffer.from(ana.foto.split(',')[1], 'base64').includes(SEGREDO_DO_EXIF), false, 'o EXIF não pode chegar à foto guardada');
      await capturar(a, '02-pessoas');
    });

    await passo('cadastro recusa um WhatsApp sem DDD, dizendo o que fazer', async () => {
      await a.goto(`${base}#/pessoas/nova`);
      await a.getByLabel('Nome').fill('Teste');
      await a.getByLabel('WhatsApp').fill('9999-0000');
      await a.getByRole('button', { name: 'Salvar pessoa' }).click();
      await a.getByText('Informe o número com DDD').waitFor();
      await capturar(a, '03-pessoa-erro');
      await a.getByRole('link', { name: 'Cancelar' }).click();
    });

    await passo('montar a escala do mês: quem usa o aparelho é escolhido ali mesmo, e a proposta não mexe na escala aceita', async () => {
      // O mês do calendário (o da tela Mês) e o seguinte: aceitos os dois, há dias de sobra daqui para a frente.
      const mesA = chaveDe(await agoraDe(a)).slice(0, 7);
      const mesB = mesSeguinte(mesA);
      Object.assign(proposta, { mesA, mesB });

      await a.goto(`${base}#/mes`);
      await a.getByText(`${maiuscula(nomeDoMes(mesA))} ainda não tem escala aceita.`).waitFor();
      await a.getByRole('link', { name: 'Montar a escala do mês' }).click();
      // Quem monta conta como tendo aceitado: sem saber quem usa o aparelho, a tela pergunta ali mesmo.
      await a.getByLabel('Quem usa este aparelho').selectOption({ label: 'Ana Lima' });
      const escolhaDoMes = a.getByLabel('Mês', { exact: true });
      await escolhaDoMes.waitFor();
      await esperarAte(() => a.evaluate(() => document.activeElement?.id === 'modelo-mes'), 'o foco foi para o Mês depois de escolher quem usa o aparelho');
      assert.equal(await escolhaDoMes.inputValue(), mesA, 'o modelo abre no mês da tela Mês');
      assert.equal(await a.locator('nav a[aria-current="page"]').innerText(), 'Mês');
      assert.deepEqual(await regioesVivas(a), UMA_REGIAO_VIVA, 'o formulário do modelo tem uma região viva só');
      await a.getByText(/^Mudam \d+ dias em relação à escala aceita/).waitFor();
      assert.equal(await a.locator('.previa .calendario-dia[data-muda]').count(), 0, 'num mês sem escala aceita, o destaque não pinta o mês inteiro');
      await capturar(a, '04-modelo');

      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesA)}` }).click();
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesA).toLocaleLowerCase('pt-BR')}` }).waitFor();
      const documento = await lerDoArmazem(a, 'documento');
      const [ana, bruno, carla] = ['Ana Lima', 'Bruno Reis', 'Carla Dias'].map((nome) => idDe(documento, nome));
      Object.assign(proposta, { ana, bruno, carla });
      assert.equal((await lerDoArmazem(a, 'aparelho')).eu, ana, 'a escolha fica guardada neste aparelho');
      assert.equal(documento.propostas[mesA].estado, 'pendente');
      assert.equal(documento.propostas[mesA].autor, ana);
      assert.ok(documento.aceites[`${mesA}/${ana}`], 'quem monta conta como tendo aceitado');
      assert.deepEqual(Object.keys(documento.dias).filter((dia) => dia.startsWith(mesA) && documento.dias[dia].p !== null), [],
        'a proposta não grava na escala aceita: os dias continuam sem ninguém');
      assert.equal(documento.modelo.girar, true);
      assert.equal(documento.modelo.ancora, `${mesA}-01`, 'sem modelo gravado, o rodízio começa no dia 1 do mês');

      // A tela Mês continua com a escala aceita (ninguém) e diz quem falta aceitar.
      const { faltam } = situacaoDaProposta(documento, mesA, await agoraDe(a));
      await a.goto(`${base}#/mes`);
      await a.getByText(fraseDeQuemFalta(faltam.map((id) => documento.pessoas[id].nome.split(' ')[0]), nomeDoMes(mesA))).waitFor();
      const rotulos = await a.locator('.calendario-dia:not([data-fora])').evaluateAll((dias) => dias.map((dia) => dia.getAttribute('aria-label')));
      assert.ok(rotulos.length >= 28 && rotulos.every((rotulo) => rotulo.endsWith(': ninguém')), 'no calendário, os dias do mês continuam sem ninguém');
    });

    await passo('substituir a proposta pede confirmação; a do mês seguinte continua o rodízio sem regravar o modelo; Mês e Agora dizem quem falta aceitar', async () => {
      const { mesA, mesB } = proposta;
      const antes = await lerDoArmazem(a, 'documento');
      // Montar de novo um mês que já tem proposta esperando aceite: o aviso vem antes, a confirmação depois, e desistir não grava nada.
      await a.goto(`${base}#/modelo/${mesA}`);
      await a.getByText(`${maiuscula(nomeDoMes(mesA))} já tem uma proposta esperando aceite.`).waitFor();
      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesA)}` }).click();
      const dialogo = a.locator('dialog.dialogo');
      await dialogo.getByRole('heading', { name: `Substituir a proposta de ${nomeDoMes(mesA)}?` }).waitFor();
      await capturar(a, '04b-modelo-substituir');
      await dialogo.getByRole('button', { name: 'Cancelar' }).click();
      await dialogo.waitFor({ state: 'detached' });
      assert.deepEqual(await lerDoArmazem(a, 'documento'), antes, 'desistir não grava nada');

      await a.goto(`${base}#/modelo/${mesB}`);
      assert.equal(await a.getByLabel('Mês', { exact: true }).inputValue(), mesB, 'o modelo abre no mês da rota');
      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesB)}` }).click();
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesB).toLocaleLowerCase('pt-BR')}` }).waitFor();
      const depois = await lerDoArmazem(a, 'documento');
      assert.deepEqual(depois.modelo, antes.modelo, 'a semana e a repetição não mudaram: o modelo, com a âncora, fica como estava');
      assert.deepEqual(depois.propostas[mesB].dias, propostaDoModelo(antes, antes.modelo, ordemDoRodizio(antes), mesB).dias,
        'os dias são os do modelo com a âncora gravada');

      // Sem GitHub, ninguém mais vê a proposta: a tela não oferece "Pedir aceite", e diz o que fazer.
      for (const [nome, texto] of [['Ana Lima', 'Aceitou'], ['Bruno Reis', 'Falta aceitar'], ['Carla Dias', 'Falta aceitar']]) {
        await seloDe(a, nome, texto).waitFor();
      }
      assert.equal(await a.getByRole('link', { name: /^Pedir aceite/ }).count(), 0, 'sem GitHub, não há como pedir o aceite');
      await a.getByText('Para os colegas aceitarem do celular deles, ligue a escala ao GitHub.').waitFor();
      assert.equal(await a.getByRole('button', { name: /^Aceitar a escala/ }).count(), 0, 'quem montou já aceitou');
      assert.equal(await a.locator('nav a[aria-current="page"]').innerText(), 'Mês', 'a rota da proposta acende o destino Mês');
      await capturar(a, '05-proposta');

      await a.goto(`${base}#/mes/${mesB}`);
      await a.getByText(`${maiuscula(nomeDoMes(mesB))} ainda não tem escala aceita.`).waitFor();
      await a.getByText(`Falta Bruno e Carla aceitarem a escala de ${nomeDoMes(mesB)}.`).waitFor();
      await capturar(a, '05b-mes-com-proposta');
      await a.goto(base);
      await a.getByText(`Falta Bruno e Carla aceitarem a escala de ${nomeDoMes(mesB)}.`).waitFor();
      await a.getByRole('link', { name: `Ver a proposta de ${nomeDoMes(mesB)}` }).waitFor();
      await capturar(a, '05c-agora-sem-escala');
    });

    let conexao;
    await passo('ligar ao GitHub: no arquivo do repositório só há cifra', async () => {
      await a.goto(`${base}#/conectar`);
      await a.getByLabel('Dono do repositório').fill(github.dados.dono);
      await a.getByLabel('Repositório', { exact: true }).fill(github.dados.repo);
      await a.getByLabel('Token do GitHub').fill(github.dados.token);
      await capturar(a, '09-conectar');
      await a.getByRole('button', { name: 'Ligar ao GitHub' }).click();
      await a.getByRole('heading', { name: 'Convidar colegas' }).waitFor();
      await capturar(a, '10-convite');
      conexao = await lerDoArmazem(a, 'conexao');
      const bruto = github.arquivos.get('escala.json').conteudo;
      // Nomes completos, com espaço: a cifra vai em base64, que não tem espaço, então
      // só um vazamento os produz. "Ana" sozinho aparecia na cifra por acaso, em
      // algumas rodadas, e o passo falhava sem defeito nenhum.
      for (const segredo of ['Ana Lima', 'Bruno Reis', '5511999990001', '2026-']) assert.equal(bruto.includes(segredo), false, `"${segredo}" às claras no GitHub`);
      const remoto = await decifrar(deBase64Url(conexao.chave), JSON.parse(bruto));
      assert.equal(Object.keys(remoto.pessoas).length, 3);
    });

    await passo('o aparelho Android oferece o link do widget com o convite', async () => {
      await a.goto(`${base}#/ajustes`);
      const href = await a.getByRole('link', { name: 'Configurar o widget' }).getAttribute('href');
      assert.match(href, /^intent:\/\/convite\/[A-Za-z0-9_-]+#Intent;scheme=sobreavisado;package=br\.com\.angelo\.sobreavisado;end$/);
      await capturar(a, '11-ajustes');
    });

    await passo('"Trocar o token" confere o token novo, mantém a chave e leva ao convite', async () => {
      await a.goto(`${base}#/ajustes`);
      await a.getByRole('button', { name: 'Trocar o token' }).click();
      const folha = a.locator('dialog.folha');
      await folha.getByLabel('Token novo do GitHub').fill('github_pat_ERRADO0123456789abcdefghij');
      await folha.getByRole('button', { name: 'Salvar token' }).click();
      await folha.getByText('O GitHub recusou o token').waitFor();
      await capturar(a, '11b-trocar-token');
      await folha.getByLabel('Token novo do GitHub').fill(github.dados.token);
      await folha.getByRole('button', { name: 'Salvar token' }).click();
      await a.getByRole('heading', { name: 'Convidar colegas' }).waitFor();
      assert.equal((await lerDoArmazem(a, 'conexao')).chave, conexao.chave, 'a chave fica');
    });

    await passo('"Pedir aceite" abre o WhatsApp de quem falta, com o endereço da proposta e sem o convite', async () => {
      const { mesB, bruno } = proposta;
      await a.goto(`${base}#/proposta/${mesB}`);
      const pedir = a.getByRole('link', { name: 'Pedir aceite a Bruno' });
      await pedir.waitFor();
      const documento = await lerDoArmazem(a, 'documento');
      const href = await pedir.getAttribute('href');
      assert.equal(href, linkDoWhatsApp(documento.pessoas[bruno].telefone, mensagemDoAceiteDoMes(documento, mesB, bruno, base)));
      assert.equal(await pedir.getAttribute('target'), '_blank', 'o WhatsApp abre fora do app');
      const texto = new URL(href).searchParams.get('text');
      assert.ok(texto.endsWith(`: ${base}#/proposta/${mesB}`), 'a mensagem leva à proposta');
      assert.equal(texto.includes('#convite='), false, 'a mensagem nunca leva o convite');
      assert.equal(href.includes(conexao.chave), false, 'nem a chave da escala');
      // Carla não tem WhatsApp: a tela diz isso no lugar do botão.
      await a.getByText('Carla não tem WhatsApp cadastrado.').waitFor();
      assert.equal(await a.getByRole('link', { name: 'Pedir aceite a Carla' }).count(), 0);
      await capturar(a, '11c-proposta-pedir-aceite');
    });

    const { contexto: contextoB, pagina: b } = await abrirAparelho(navegador, base, problemas, { nome: 'B', tema: 'dark' });
    await passo('o convite leva a escala ao aparelho B, e sai da barra de endereço', async () => {
      await b.goto(linkDoConvite(conexao));
      await b.getByRole('heading', { name: 'Entrar na escala' }).waitFor();
      assert.equal(new URL(b.url()).hash, '#/entrar', 'o convite não fica na URL');
      await capturar(b, '12-entrar');
      await b.getByRole('button', { name: 'Entrar na escala' }).click();
      await b.locator('.agora-nome').waitFor();
      const [docA, docB] = [await lerDoArmazem(a, 'documento'), await lerDoArmazem(b, 'documento')];
      assert.deepEqual(docB.dias, docA.dias);
      assert.deepEqual(docB.propostas, docA.propostas, 'as propostas chegam com a escala');
    });

    await passo('B abre a proposta, escolhe quem usa o aparelho ali mesmo, vê os dias de Bruno e aceita', async () => {
      const { mesB, bruno, carla } = proposta;
      await b.goto(`${base}#/proposta/${mesB}`);
      await b.getByLabel('Quem usa este aparelho').selectOption({ label: 'Bruno Reis' });
      const aceitar = b.getByRole('button', { name: `Aceitar a escala de ${nomeDoMes(mesB)}` });
      await aceitar.waitFor();
      await esperarAte(() => b.evaluate(() => document.activeElement?.id === 'proposta-aceitar'), 'o foco foi para "Aceitar" depois de escolher quem usa o aparelho');
      // Os dias que a tela mostra como de Bruno são os dele na proposta.
      const documento = await lerDoArmazem(b, 'documento');
      const dias = Object.keys(documento.propostas[mesB].dias).filter((dia) => documento.propostas[mesB].dias[dia] === bruno).sort();
      assert.ok(dias.length > 0, 'o modelo dá dias a Bruno no mês');
      assert.deepEqual(await b.locator('#proposta-meus-dias li > span:first-child').allInnerTexts(),
        agruparDias(dias).map((bloco) => maiuscula(intervaloDeDias(bloco.inicio, bloco.fim))));
      // Uma região viva só, sem outra dentro, e fora da grade: vazia, ela não afasta o botão da lista.
      assert.deepEqual(await regioesDaProposta(b), UMA_REGIAO_VIVA, 'a tela da proposta tem uma região viva só');
      assert.equal(await vaoEntre(b, '#proposta-meus-dias', '#proposta-aceitar'), 12, 'sem aviso, da lista ao botão há só a folga da seção');
      await capturar(b, '13a-proposta-aceitar');

      await aceitar.click();
      await b.getByText(`Você aceitou a escala de ${nomeDoMes(mesB)}.`).waitFor();
      await seloDe(b, 'Bruno Reis', 'Aceitou').waitFor();
      const depois = await lerDoArmazem(b, 'documento');
      assert.deepEqual(depois.aceites[`${mesB}/${bruno}`].dias, dias, 'o aceite leva os dias que a tela mostrou');
      assert.deepEqual(situacaoDaProposta(depois, mesB, await agoraDe(b)).faltam, [carla]);
      assert.deepEqual(depois.dias, documento.dias, 'falta Carla: a escala aceita não muda');
      await capturar(b, '13b-proposta-aceita');
      await b.goto(`${base}#/mes/${mesB}`);
      await b.getByText(`Falta Carla aceitar a escala de ${nomeDoMes(mesB)}.`).waitFor();

      // B passa o aparelho a Carla, que abre a proposta e ainda não aceita: a tela dela fica com os dias de agora.
      await usarComo(b, 'Carla Dias');
      await b.goto(`${base}#/proposta/${mesB}`);
      await b.getByRole('button', { name: `Aceitar a escala de ${nomeDoMes(mesB)}` }).waitFor();
      proposta.diasQueCarlaViu = await b.locator('#proposta-meus-dias li > span:first-child').allInnerTexts();
    });

    await passo('editar um dia da proposta zera só o aceite de quem teve o dia mudado; quem aceita com a tela de antes ouve que a proposta mudou', async () => {
      const { mesB, ana, bruno, carla } = proposta;
      await a.goto(`${base}#/proposta/${mesB}`);
      await esperarAte(async () => {
        await sincronizar(a);
        return Boolean((await lerDoArmazem(a, 'documento')).aceites[`${mesB}/${bruno}`]);
      }, 'o aceite de Bruno chegou ao aparelho A', 20_000);
      await seloDe(a, 'Bruno Reis', 'Aceitou').waitFor();
      const antes = await lerDoArmazem(a, 'documento');
      const diaDeBruno = Object.keys(antes.propostas[mesB].dias).sort().find((dia) => antes.propostas[mesB].dias[dia] === bruno);
      await a.locator(`.calendario-dia[aria-label^="${rotuloDoDia(diaDeBruno)}"]`).click();
      const folha = a.locator('dialog.folha');
      await folha.getByText('Na proposta: Bruno Reis. Na escala aceita: ninguém.').waitFor();
      await capturar(a, '13c-folha-da-proposta');
      await folha.getByRole('button', { name: /Carla Dias/ }).click();
      await folha.waitFor({ state: 'detached' });
      await esperarAte(async () => (await lerDoArmazem(a, 'documento')).propostas[mesB].dias[diaDeBruno] === carla, 'o dia passou para Carla na proposta');
      const depois = await lerDoArmazem(a, 'documento');
      const situacao = situacaoDaProposta(depois, mesB, await agoraDe(a));
      assert.deepEqual(situacao.faltam, [bruno, carla], 'Bruno teve um dia mudado e volta a faltar');
      assert.deepEqual(situacao.aceitaram, [ana], 'Ana não teve dia mudado e continua tendo aceitado');
      assert.deepEqual(depois.aceites[`${mesB}/${ana}`], antes.aceites[`${mesB}/${ana}`], 'o aceite de Ana é o mesmo registro: a edição não o regravou');
      assert.deepEqual(depois.dias, antes.dias, 'editar a proposta não muda a escala aceita');
      await seloDe(a, 'Bruno Reis', 'Falta aceitar').waitFor();
      await capturar(a, '13d-proposta-editada');
      await esperarAte(async () => (await lerDoArmazem(a, 'sincronia')).pendente === false, 'a edição subiu', 15_000);

      // Carla aceita com a tela de antes da edição (B não sincronizou): os dias que ela viu não são mais os dela, e nada é gravado.
      const diasDeCarla = Object.keys(depois.propostas[mesB].dias).filter((dia) => depois.propostas[mesB].dias[dia] === carla).sort();
      const blocosDeCarla = agruparDias(diasDeCarla).map((bloco) => maiuscula(intervaloDeDias(bloco.inicio, bloco.fim)));
      assert.notDeepEqual(proposta.diasQueCarlaViu, blocosDeCarla, 'a tela de B ainda mostra os dias de Carla de antes da edição');
      await b.getByRole('button', { name: `Aceitar a escala de ${nomeDoMes(mesB)}` }).click();
      const regiao = b.locator('#proposta-avisos');
      await regiao.locator('.faixa-alerta').getByText('A proposta mudou desde que você abriu. Confira os seus dias de novo.').waitFor();
      assert.equal((await lerDoArmazem(b, 'documento')).aceites[`${mesB}/${carla}`], undefined, 'o aceite recusado não fica guardado');
      // A tela pede uma sincronia e se redesenha com os dias novos de Carla; o aviso continua.
      await esperarAte(async () => JSON.stringify(await b.locator('#proposta-meus-dias li > span:first-child').allInnerTexts()) === JSON.stringify(blocosDeCarla),
        'a tela de B mostra os dias novos de Carla', 15_000);
      await regiao.getByText('A proposta mudou desde que você abriu.').waitFor();
      assert.deepEqual(await regioesDaProposta(b), UMA_REGIAO_VIVA, 'com o aviso na tela, ainda é uma região viva só');
      await capturar(b, '13d2-proposta-mudou');
      await esperarAte(async () => {
        await sincronizar(a);
        return (await lerDoArmazem(a, 'documento')).aceites[`${mesB}/${carla}`] === undefined && (await lerDoArmazem(a, 'sincronia')).pendente === false;
      }, 'nem o GitHub recebeu o aceite recusado');
    });

    await passo('Carla aceita com os dias novos e, trocando quem usa o aparelho, Bruno aceita de novo: as escalas dos dois meses passam a valer', async () => {
      const { mesA, mesB, bruno, carla } = proposta;
      await b.getByRole('button', { name: `Aceitar a escala de ${nomeDoMes(mesB)}` }).click();
      await b.getByText(`Você aceitou a escala de ${nomeDoMes(mesB)}.`).waitFor();
      await seloDe(b, 'Carla Dias', 'Aceitou').waitFor();
      assert.deepEqual(situacaoDaProposta(await lerDoArmazem(b, 'documento'), mesB, await agoraDe(b)).faltam, [bruno], 'falta só Bruno, que teve o dia mudado');

      await usarComo(b, 'Bruno Reis');
      await b.goto(`${base}#/proposta/${mesB}`);
      await b.getByRole('button', { name: `Aceitar a escala de ${nomeDoMes(mesB)}` }).click();
      await b.getByText(`A escala de ${nomeDoMes(mesB)} passou a valer.`).waitFor();
      await b.getByText(`A escala de ${nomeDoMes(mesB)} já vale: todos aceitaram a proposta.`).waitFor();
      await capturar(b, '13e-proposta-efetiva');

      // O mês de agora: cada um que ainda falta aceita com o aparelho na mão (no fim do mês, alguém pode não ter dia).
      for (const [id, rotulo] of [[bruno, 'Bruno Reis'], [carla, 'Carla Dias']]) {
        if (!situacaoDaProposta(await lerDoArmazem(b, 'documento'), mesA, await agoraDe(b)).faltam.includes(id)) continue;
        await usarComo(b, rotulo);
        await b.goto(`${base}#/proposta/${mesA}`);
        await b.getByRole('button', { name: `Aceitar a escala de ${nomeDoMes(mesA)}` }).click();
        await esperarAte(async () => Boolean((await lerDoArmazem(b, 'documento')).aceites[`${mesA}/${id}`]), `o aceite de ${rotulo} ficou guardado`);
      }

      const documento = await lerDoArmazem(b, 'documento');
      const agora = await agoraDe(b);
      const { horaPassagem } = ajustesDe(documento);
      for (const mes of [mesA, mesB]) {
        assert.equal(documento.propostas[mes].estado, 'efetiva', `a proposta de ${mes} vale`);
        for (const dia of diasDoMes(mes).filter((chave) => !diaEncerrado(chave, agora, horaPassagem))) {
          assert.equal(documento.dias[dia]?.p ?? null, documento.propostas[mes].dias[dia], `${dia}: a escala aceita é a da proposta`);
        }
      }

      // Os passos das ausências escolhem quem usa cada aparelho no próprio formulário: os dois voltam a "ninguém".
      await usarComo(b, 'Ninguém em especial');
      await usarComo(a, 'Ninguém em especial');
      await esperarAte(async () => {
        await sincronizar(a);
        // Pelo conteúdo, e não pelo texto: a efetivação acrescenta os dias no fim, e a mesclagem os põe em ordem.
        return canonico((await lerDoArmazem(a, 'documento')).dias) === canonico((await lerDoArmazem(b, 'documento')).dias);
      }, 'a escala aceita chegou ao aparelho A', 20_000);
      await a.goto(`${base}#/mes`);
      await a.locator('.calendario').waitFor();
      assert.equal(await a.getByText('ainda não tem escala aceita').count(), 0, 'o mês tem escala aceita');
      assert.equal(await a.getByText(/^Falta .* aceitar/).count(), 0, 'e ninguém falta aceitar');
      await capturar(a, '13f-mes-aceito');
    });

    await passo('a tela Agora mostra quem o domínio diz que está de sobreaviso, com o WhatsApp', async () => {
      await a.goto(base);
      const documento = await lerDoArmazem(a, 'documento');
      const agora = new Date(await a.evaluate(() => Date.now()));
      const esperado = plantaoAgora(documento, agora, { horaPassagem: ajustesDe(documento).horaPassagem });
      const nome = documento.pessoas[esperado.pessoa].nome;
      await a.getByRole('heading', { level: 1, name: nome }).waitFor();
      const telefone = documento.pessoas[esperado.pessoa].telefone;
      if (telefone) {
        const href = await a.getByRole('link', { name: 'Mandar mensagem no WhatsApp' }).getAttribute('href');
        assert.equal(href, `https://wa.me/${telefone}`);
      }
      await capturar(a, '06-agora');
    });

    await passo('a folha do dia troca a pessoa de um dia', async () => {
      await a.goto(`${base}#/mes`);
      const alvo = a.locator('.calendario-dia:not([data-fora])').nth(20);
      const rotulo = await alvo.getAttribute('aria-label');
      await alvo.click();
      await a.locator('dialog.folha').waitFor();
      await capturar(a, '07-folha-do-dia');
      const outra = rotulo.endsWith('Carla Dias') ? 'Ana Lima' : 'Carla Dias';
      await a.locator('dialog.folha').getByRole('button', { name: new RegExp(outra) }).click();
      await esperarAte(async () => (await a.locator('.calendario-dia:not([data-fora])').nth(20).getAttribute('aria-label')).endsWith(outra), 'o dia mudou de pessoa');
    });

    await passo('"Trocar com outro dia" troca as pessoas de dois dias', async () => {
      const dias = a.locator('.calendario-dia:not([data-fora])');
      // Dois dias seguidos de pessoas diferentes (o modelo garante que existem).
      let primeiro = -1;
      for (let indice = 0; indice < 27 && primeiro < 0; indice += 1) {
        const [x, y] = [await dias.nth(indice).getAttribute('aria-label'), await dias.nth(indice + 1).getAttribute('aria-label')];
        if (x.split(': ')[1] !== y.split(': ')[1]) primeiro = indice;
      }
      assert.ok(primeiro >= 0);
      const [antesA, antesB] = [(await dias.nth(primeiro).getAttribute('aria-label')).split(': ')[1], (await dias.nth(primeiro + 1).getAttribute('aria-label')).split(': ')[1]];
      await dias.nth(primeiro).click();
      await a.getByRole('button', { name: 'Trocar com outro dia' }).click();
      await a.getByText(/Toque no dia que vai trocar/).waitFor();
      await capturar(a, '08-troca');
      await a.locator('.calendario-dia:not([data-fora])').nth(primeiro + 1).click();
      await esperarAte(async () => (await dias.nth(primeiro).getAttribute('aria-label')).endsWith(antesB)
        && (await dias.nth(primeiro + 1).getAttribute('aria-label')).endsWith(antesA), 'os dois dias trocaram');
      // B recebe as duas edições antes dos passos dele: chegando no meio deles, mudariam os dias de Bruno.
      await esperarAte(async () => {
        await sincronizar(a);
        await sincronizar(b);
        const [docA, docB] = [await lerDoArmazem(a, 'documento'), await lerDoArmazem(b, 'documento')];
        return canonico(docA.dias) === canonico(docB.dias) && (await lerDoArmazem(a, 'sincronia')).pendente === false;
      }, 'os dois aparelhos com a mesma escala', 20_000);
    });

    // ---- ausências: no aparelho B quem usa é Bruno, e no A é Ana. Cada um escolhe no formulário, ali mesmo.
    const ferias = {};
    const ausenciasDe = async (pagina, pessoa) => Object.values((await lerDoArmazem(pagina, 'documento')).ausencias).filter((x) => x.pessoa === pessoa);

    await passo('ausências, aparelho B: escolhe quem o usa no formulário, vê o erro de cada campo e marca férias', async () => {
      await b.goto(`${base}#/pessoas`);
      const acesso = b.getByRole('link', { name: /Ausências/ });
      await acesso.getByText('Nenhuma marcada').waitFor();
      await capturar(b, '12a-pessoas-com-acesso');
      await acesso.click();
      await b.getByText('Nenhuma ausência marcada').waitFor();
      assert.equal(await b.locator('nav a[aria-current="page"]').innerText(), 'Pessoas', 'as rotas de ausência acendem o destino Pessoas');
      await capturar(b, '12b-ausencias-vazio');

      // Os dias de Bruno daqui para a frente: as férias cobrem dois deles.
      const docB = await lerDoArmazem(b, 'documento');
      const bruno = Object.keys(docB.pessoas).find((id) => docB.pessoas[id].nome === 'Bruno Reis');
      const hoje = diaDePlantao(new Date(await b.evaluate(() => Date.now())), ajustesDe(docB).horaPassagem);
      const diasDeBruno = Object.keys(docB.dias).filter((dia) => dia >= hoje && docB.dias[dia].p === bruno).sort();
      assert.ok(diasDeBruno.length >= 2, 'o modelo dá a Bruno pelo menos dois dias daqui para a frente');
      Object.assign(ferias, { bruno, hoje, fim: diasDeBruno[1] });

      await b.getByRole('link', { name: 'Marcar ausência' }).click();
      // Sem "quem usa este aparelho", o formulário pergunta ali mesmo.
      await b.getByLabel('Quem usa este aparelho').selectOption({ label: 'Bruno Reis' });
      await b.getByLabel('Início').waitFor();
      assert.equal((await lerDoArmazem(b, 'aparelho')).eu, bruno, 'a escolha fica guardada neste aparelho');
      assert.equal(await b.locator('nav a[aria-current="page"]').innerText(), 'Pessoas');
      // O seletor saiu da tela com a escolha: o foco não pode cair no <body>, vai para o primeiro campo.
      await esperarAte(() => b.evaluate(() => document.activeElement?.id === 'ausencia-inicio'), 'o foco foi para o Início depois de escolher quem usa o aparelho');
      // Uma região viva só, sem outra dentro, e fora da grade: da ajuda do Fim ao botão há uma folga (24 px), e a região vazia não abre outra.
      assert.deepEqual(await regioesVivas(b), UMA_REGIAO_VIVA, 'o formulário tem uma região viva só, e nenhuma dentro de outra');
      assert.equal(await vaoEntre(b, '#ausencia-fim-ajuda', 'form button[type="submit"]'), 24, 'sem aviso, da ajuda do Fim ao botão há só a folga da grade');
      await capturar(b, '12c-ausencia-nova');

      // Sem tipo e com o fim antes do início: um erro por campo, cada um dizendo o que fazer. Nada é gravado.
      await b.getByLabel('Fim', { exact: true }).fill(somarDias(hoje, -1));
      await b.getByRole('button', { name: 'Salvar ausência' }).click();
      await b.getByText('Escolha o tipo da ausência').waitFor();
      await b.getByText('O fim vem antes do início').waitFor();
      await capturar(b, '12d-ausencia-erro');
      assert.deepEqual(await ausenciasDe(b, bruno), [], 'com erro, nada é gravado');

      await b.getByLabel('Férias').check();
      await b.getByLabel('Fim', { exact: true }).fill(ferias.fim);

      // Sem espaço no aparelho, a tela diz isso e fica onde está. A primeira gravação do armazém falha de propósito, e a
      // seguinte é a de verdade. A falha entra na região viva que já existe, sem papel de alerta (seria uma dentro da outra).
      await b.evaluate(() => {
        const original = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function falhar() {
          IDBObjectStore.prototype.put = original;
          throw new Error('e2e: sem espaço no armazém');
        };
      });
      await b.getByRole('button', { name: 'Salvar ausência' }).click();
      await b.locator('form [aria-live] .faixa-perigo').getByText('Não foi possível guardar a ausência neste aparelho').waitFor();
      assert.deepEqual(await regioesVivas(b), UMA_REGIAO_VIVA, 'com a falha na tela, ainda é uma região viva só, e nenhuma dentro de outra');
      assert.equal(await vaoEntre(b, '#ausencia-fim-ajuda', 'form .faixa-perigo'), 24, 'a falha fica uma folga da grade abaixo do Fim');
      assert.equal(await vaoEntre(b, 'form .faixa-perigo', 'form button[type="submit"]'), 24, 'e uma folga da grade acima do botão');
      assert.equal(await b.getByRole('button', { name: 'Salvar ausência' }).isEnabled(), true, 'o botão volta, para tentar de novo');
      assert.deepEqual(await ausenciasDe(b, bruno), [], 'sem espaço, nada é gravado');
      await capturar(b, '12d2-ausencia-falha');

      await b.getByRole('button', { name: 'Salvar ausência' }).click();
      await b.getByRole('heading', { level: 1, name: 'Ausências' }).waitFor();
      const linhaDeBruno = b.locator('li.linha-ausencia', { hasText: 'Bruno Reis' });
      await linhaDeBruno.waitFor();
      assert.match(await linhaDeBruno.innerText(), /Férias/);
      assert.deepEqual((await ausenciasDe(b, bruno)).map((x) => [x.tipo, x.inicio, x.fim, x.removida]), [['ferias', hoje, ferias.fim, false]]);
      // Bruno está escalado em dois dos dias das férias: a lista e a tela Agora dizem isso, em texto neutro.
      await b.getByText('Você tem 2 dias de sobreaviso durante as suas ausências.').waitFor();
      await capturar(b, '12e-ausencias-lista');
      await b.goto(`${base}#/pessoas`);
      await b.getByRole('link', { name: /Ausências/ }).getByText('1 próxima').waitFor();
      await b.goto(base);
      await b.getByText('Você tem 2 dias de sobreaviso durante as suas ausências.').waitFor();
      await capturar(b, '12f-agora-com-conflito');

      await sincronizar(b);
      await esperarAte(async () => (await lerDoArmazem(b, 'sincronia')).pendente === false, 'as férias subiram ao GitHub', 15_000);
    });

    await passo('ausências, aparelho A: as férias de B chegam, com o ponto e os nomes no dia e na folha do dia', async () => {
      await a.goto(`${base}#/mes`);
      const celula = a.locator(`.calendario-dia[aria-label^="${rotuloDoDia(ferias.hoje)}"]`);
      await esperarAte(async () => {
        await sincronizar(a);
        return /Ausentes: Bruno Reis \(férias\)/.test(await celula.getAttribute('aria-label', { timeout: 2000 }).catch(() => ''));
      }, 'as férias de B chegaram ao aparelho A', 20_000);
      assert.notEqual(await celula.getAttribute('data-ausencia'), null, 'o dia das férias tem o ponto');
      // O dia anterior ao início, se está na grade, não tem o ponto.
      const antes = a.locator(`.calendario-dia[aria-label^="${rotuloDoDia(somarDias(ferias.hoje, -1))}"]`);
      if (await antes.count()) assert.equal(await antes.getAttribute('data-ausencia'), null, 'o dia antes das férias não tem o ponto');
      await a.getByText('O ponto marca um dia com alguém ausente').waitFor();
      await capturar(a, '12g-mes-com-ausente');

      await celula.click();
      const folha = a.locator('dialog.folha');
      await folha.getByText('Ausentes neste dia: Bruno Reis (férias).').waitFor();
      await capturar(a, '12h-folha-com-ausente');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });
    });

    await passo('ausências, aparelho A: uma ausência que se cruza com a de B é aviso, não bloqueio; a de B abre só para leitura', async () => {
      await a.goto(`${base}#/ausencias/nova`);
      await a.getByLabel('Quem usa este aparelho').selectOption({ label: 'Ana Lima' });
      await a.getByLabel('Indisponível').check();
      const [inicio, fim] = [a.getByLabel('Início'), a.getByLabel('Fim', { exact: true })];
      const aviso = a.locator('.faixa-alerta');
      const depois = somarDias(ferias.fim, 1);

      // Sem cruzamento, sem aviso. O Início e o Fim que o formulário traz (hoje) caem nas férias de Bruno, então o aviso
      // do primeiro desenho tem de sair quando as datas mudam: sem os ouvintes que recalculam, ele ficaria.
      await inicio.fill(depois);
      await fim.fill(depois);
      assert.equal(await aviso.count(), 0, 'datas depois das férias de Bruno não têm aviso');
      // O Fim acompanha um Início que passou dele (o caso comum é uma ausência de um dia só), e fica onde está quando o Início ainda vem antes.
      const maisTarde = somarDias(depois, 3);
      await inicio.fill(maisTarde);
      assert.equal(await fim.inputValue(), maisTarde, 'o Fim acompanha o Início que passou dele');
      await fim.fill(somarDias(maisTarde, 2));
      await inicio.fill(depois);
      assert.equal(await fim.inputValue(), somarDias(maisTarde, 2), 'o Fim fica onde está quando o Início ainda vem antes');
      assert.equal(await aviso.count(), 0, 'ainda sem cruzamento, ainda sem aviso');

      // Datas que cruzam com as de Bruno: o aviso entra, e salvar continua valendo.
      await inicio.fill(ferias.hoje);
      await aviso.getByText('Outra pessoa ausente nesses dias').waitFor();
      await fim.fill(ferias.hoje);
      await aviso.getByText('Bruno Reis').waitFor();
      assert.equal(await vaoEntre(a, '#ausencia-fim-ajuda', 'form .faixa-alerta'), 24, 'o aviso fica uma folga da grade abaixo do Fim');
      assert.equal(await vaoEntre(a, 'form .faixa-alerta', 'form button[type="submit"]'), 24, 'e uma folga da grade acima do botão');
      await capturar(a, '12i-ausencia-sobreposicao');
      await a.getByRole('button', { name: 'Salvar ausência' }).click();
      await a.getByRole('heading', { level: 1, name: 'Ausências' }).waitFor();
      assert.equal(await a.locator('li.linha-ausencia').count(), 2, 'a ausência que se cruza foi gravada, ao lado da de B');
      assert.equal(await a.locator('nav a[aria-current="page"]').innerText(), 'Pessoas');

      await a.locator('li.linha-ausencia', { hasText: 'Bruno Reis' }).locator('a').click();
      await a.getByText('Só Bruno muda ou cancela esta ausência.').waitFor();
      assert.equal(await a.getByRole('button', { name: 'Salvar ausência' }).count(), 0, 'a ausência de outra pessoa não abre para edição');
      await capturar(a, '12j-ausencia-leitura');
    });

    await passo('ausências, aparelho B: cancelar a própria ausência pede confirmação; desistir não grava nada', async () => {
      await b.goto(`${base}#/ausencias`);
      await b.locator('li.linha-ausencia', { hasText: 'Bruno Reis' }).locator('a').click();
      await b.getByRole('button', { name: 'Salvar ausência' }).waitFor();
      await b.getByRole('button', { name: 'Cancelar ausência' }).click();
      const dialogo = b.locator('dialog.dialogo');
      await dialogo.getByRole('heading', { name: 'Cancelar esta ausência?' }).waitFor();
      await capturar(b, '12k-cancelar-ausencia');
      await dialogo.getByRole('button', { name: 'Manter ausência' }).click();
      await dialogo.waitFor({ state: 'detached' });
      assert.deepEqual((await ausenciasDe(b, ferias.bruno)).map((x) => x.removida), [false], 'desistir não grava a lápide');
      await b.getByRole('button', { name: 'Cancelar ausência' }).click();
      await dialogo.getByRole('button', { name: 'Cancelar ausência' }).click();
      await b.getByRole('heading', { level: 1, name: 'Ausências' }).waitFor();
      assert.deepEqual((await ausenciasDe(b, ferias.bruno)).map((x) => x.removida), [true], 'cancelar grava a lápide, não apaga o registro');
      assert.equal(await b.locator('li.linha-ausencia', { hasText: 'Bruno Reis' }).count(), 0, 'a ausência cancelada sai da lista');

      // O endereço da cancelada diz que ela foi cancelada (o de uma que nunca existiu diz "não encontrada", mais adiante).
      const lapides = Object.entries((await lerDoArmazem(b, 'documento')).ausencias).filter(([, x]) => x.pessoa === ferias.bruno && x.removida).map(([id]) => id);
      assert.equal(lapides.length, 1, 'uma lápide, a das férias de Bruno');
      await b.goto(`${base}#/ausencias/${encodeURIComponent(lapides[0])}`);
      await b.getByRole('heading', { level: 1, name: 'Ausência cancelada' }).waitFor();
      await b.getByText('Esta ausência foi cancelada').waitFor();
      await capturar(b, '12k2-ausencia-cancelada');
      await b.goto(`${base}#/ausencias`);
    });

    await passo('ausências, aparelho B: as passadas ficam recolhidas e abrem num toque, só para leitura', async () => {
      // O fim de uma ausência nova não pode ter passado, então a passada entra direto no armazém,
      // com B sem nada esperando para subir (uma rodada em curso regravaria o documento).
      await esperarAte(async () => (await lerDoArmazem(b, 'sincronia')).pendente === false, 'B sem nada esperando para subir', 15_000);
      const documento = await lerDoArmazem(b, 'documento');
      const passada = { pessoa: ferias.bruno, inicio: somarDias(ferias.hoje, -10), fim: somarDias(ferias.hoje, -8), tipo: 'indisponivel', removida: false, t: 1, por: 'e2e' };
      // A de uma pessoa que o documento não conhece entra junto: a tela dela é a do passo seguinte.
      const fantasma = { pessoa: 'fantasma-e2e', inicio: ferias.hoje, fim: ferias.hoje, tipo: 'ferias', removida: false, t: 1, por: 'e2e' };
      await gravarNoArmazem(b, 'documento', { ...documento, ausencias: { ...documento.ausencias, 'passada-e2e': passada, 'fantasma-e2e': fantasma } });
      await b.reload();
      await b.getByRole('heading', { level: 1, name: 'Ausências' }).waitFor();
      const resumo = b.locator('details.recolher > summary', { hasText: 'Passadas (1)' });
      await resumo.waitFor();
      const linhaPassada = b.locator('details.recolher li.linha-ausencia').first();
      assert.equal(await linhaPassada.isVisible(), false, 'as passadas começam recolhidas');
      await resumo.click();
      await linhaPassada.waitFor();
      assert.match(await linhaPassada.innerText(), /Indisponível/);
      await capturar(b, '12l-ausencias-passadas');

      // A passada da própria pessoa abre só para leitura: salvar sempre erraria ("O fim já passou"), e não há mais o que cancelar.
      await linhaPassada.locator('a').click();
      await b.getByRole('heading', { level: 1, name: 'Indisponível de Bruno' }).waitFor();
      await b.getByText('Esta ausência já terminou').waitFor();
      assert.equal(await b.getByRole('button', { name: 'Salvar ausência' }).count(), 0, 'a passada não abre para edição');
      assert.equal(await b.getByRole('button', { name: 'Cancelar ausência' }).count(), 0, 'a passada não oferece cancelar');
      await capturar(b, '12l2-ausencia-passada-leitura');
    });

    await passo('ausências, aparelho B: a de quem a escala não conhece abre "não encontrada", não "Pessoa desconhecida"', async () => {
      await b.goto(`${base}#/ausencias/fantasma-e2e`);
      await b.getByRole('heading', { level: 1, name: 'Ausência não encontrada' }).waitFor();
      assert.equal(await b.getByText('Pessoa desconhecida').count(), 0, 'a tela não escreve o nome de quem não existe');
      assert.equal(await b.getByRole('button', { name: 'Cancelar ausência' }).count(), 0, 'e não oferece nada a fazer com ela');
      await capturar(b, '12l3-ausencia-de-ninguem');
    });

    await passo('um id herdado de Object.prototype na URL abre "não encontrada", não uma tela quebrada', async () => {
      for (const [rota, titulo, frase] of [
        ['pessoas/constructor', 'Pessoa não encontrada'], ['pessoas/__proto__', 'Pessoa não encontrada'],
        ['ausencias/constructor', 'Ausência não encontrada', 'Esta ausência não foi encontrada'],
        ['ausencias/__proto__', 'Ausência não encontrada', 'Esta ausência não foi encontrada'],
        ['proposta/constructor', 'Proposta não encontrada', 'Esta proposta não foi encontrada'],
        ['proposta/__proto__', 'Proposta não encontrada', 'Esta proposta não foi encontrada'],
        ['proposta/2027-13', 'Proposta não encontrada', 'Esta proposta não foi encontrada'],
      ]) {
        await a.goto(`${base}#/${rota}`);
        await a.getByRole('heading', { level: 1, name: titulo }).waitFor();
        // Um id que nunca existiu não "foi cancelado": só uma lápide diz isso.
        if (frase) {
          await a.getByText(frase).waitFor();
          assert.equal(await a.getByText('foi cancelada').count(), 0, `${rota}: nunca existiu, então não foi cancelada`);
        }
      }
      await capturar(a, '12m-ausencia-nao-encontrada');
    });

    await passo('um endereço mal codificado abre "Página não encontrada", sem exceção', async () => {
      const antes = problemas.length;
      for (const rota of ['pessoas/%E0%A4%A', 'ausencias/%E0%A4%A', 'proposta/%E0%A4%A']) {
        await a.goto(`${base}#/${rota}`);
        await a.getByText('Esta página não existe no app').waitFor({ timeout: 5000 });
      }
      assert.deepEqual(problemas.slice(antes).filter((texto) => texto.includes('exceção')), [], 'decodeURIComponent não pode lançar com o endereço');
    });

    await passo('edições simultâneas nos dois aparelhos convergem', async () => {
      const editarDia = async (pagina, indice, pessoa) => {
        await pagina.goto(`${base}#/mes`);
        await pagina.locator('.calendario-dia:not([data-fora])').nth(indice).click();
        await pagina.locator('dialog.folha').getByRole('button', { name: new RegExp(pessoa) }).click();
      };
      await Promise.all([editarDia(a, 3, 'Bruno Reis'), editarDia(b, 4, 'Carla Dias')]);
      // Cada um sincroniza depois da edição; uma segunda rodada traz a do outro.
      await esperarAte(async () => {
        await a.evaluate(() => document.querySelector('[aria-label="Sincronizar agora"]')?.click());
        await b.evaluate(() => document.querySelector('[aria-label="Sincronizar agora"]')?.click());
        const [docA, docB] = [await lerDoArmazem(a, 'documento'), await lerDoArmazem(b, 'documento')];
        return JSON.stringify(docA.dias) === JSON.stringify(docB.dias)
          && Object.values(docA.dias).some((dia) => docA.pessoas[dia.p]?.nome === 'Bruno Reis')
          && (await lerDoArmazem(a, 'sincronia')).pendente === false && (await lerDoArmazem(b, 'sincronia')).pendente === false;
      }, 'os dois aparelhos com as duas edições', 20_000);
    });

    await passo('sem rede, a edição espera; com rede, sobe e chega ao outro aparelho', async () => {
      await contextoB.setOffline(true);
      await b.goto(`${base}#/mes`).catch(() => {});
      await b.locator('.calendario-dia:not([data-fora])').nth(10).click();
      await b.locator('dialog.folha').getByRole('button', { name: /^Ninguém/ }).click();
      await esperarAte(async () => (await lerDoArmazem(b, 'sincronia')).pendente === true, 'a edição ficou pendente');
      await b.goto(`${base}#/`).catch(() => {});
      await b.getByText(/sem conexão|esperando para subir/i).first().waitFor();
      await capturar(b, '13-sem-rede');
      await contextoB.setOffline(false);
      await b.evaluate(() => window.dispatchEvent(new Event('online')));
      await esperarAte(async () => (await lerDoArmazem(b, 'sincronia')).pendente === false, 'a edição subiu', 15_000);
      await a.evaluate(() => document.querySelector('[aria-label="Sincronizar agora"]')?.click());
      await esperarAte(async () => {
        const [docA, docB] = [await lerDoArmazem(a, 'documento'), await lerDoArmazem(b, 'documento')];
        return JSON.stringify(docA.dias) === JSON.stringify(docB.dias);
      }, 'o aparelho A recebeu a edição feita sem rede');
    });

    await passo('o app abre sem rede, pelo service worker', async () => {
      await a.goto(base);
      await a.evaluate(() => navigator.serviceWorker.ready);
      await a.reload();
      await esperarAte(async () => a.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'o service worker controla a página');
      await contextoA.setOffline(true);
      await a.reload();
      await a.locator('.agora-nome').waitFor();
      await contextoA.setOffline(false);
    });

    await passo('o modelo diz quem fica no lugar de quem está de férias; a folha da proposta desabilita quem está ausente; refazer mostra o choque', async () => {
      const { ana, bruno } = proposta;
      // O mês depois do seguinte: sem escala aceita, e as férias de Ana numa semana inteira dele (ela tem dia em toda semana).
      const mesC = mesSeguinte(proposta.mesB);
      const [inicio, fim] = [`${mesC}-08`, `${mesC}-14`];
      assert.equal((await lerDoArmazem(a, 'aparelho')).eu, ana, 'o aparelho A ficou com Ana no passo das ausências');
      await a.goto(`${base}#/ausencias/nova`);
      await a.getByLabel('Férias').check();
      await a.getByLabel('Início').fill(inicio);
      await a.getByLabel('Fim', { exact: true }).fill(fim);
      await a.getByRole('button', { name: 'Salvar ausência' }).click();
      await a.getByRole('heading', { level: 1, name: 'Ausências' }).waitFor();

      // A prévia diz quem cede e quem fica, numa frase por par, com os dias juntos.
      const documento = await lerDoArmazem(a, 'documento');
      const { substituicoes } = propostaDoModelo(documento, documento.modelo, ordemDoRodizio(documento), mesC);
      const cedidos = substituicoes.map((troca) => troca.dia);
      assert.ok(cedidos.length > 0 && substituicoes.every((troca) => troca.de === ana && troca.para === bruno), 'Ana cede os dias dela a Bruno, o próximo da ordem');
      await a.goto(`${base}#/modelo/${mesC}`);
      await a.locator('.previa .faixa').getByText(`Ana está de férias: Bruno fica com ${listarDias(cedidos)}.`).waitFor();
      await capturar(a, '15a-modelo-com-ferias');
      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesC)}` }).click();
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesC).toLocaleLowerCase('pt-BR')}` }).waitFor();

      // Num dia das férias, Ana aparece desabilitada, com o motivo.
      await a.locator(`.calendario-dia[aria-label^="${rotuloDoDia(inicio)}"]`).click();
      const folha = a.locator('dialog.folha');
      await folha.getByText(`Ana Lima está de férias em ${diaCurto(inicio)}.`).waitFor();
      assert.equal(await folha.getByRole('button', { name: /Ana Lima/ }).isDisabled(), true, 'quem está ausente não pode ser escolhido');
      assert.equal(await folha.getByRole('button', { name: /Bruno Reis/ }).isDisabled(), false);
      await capturar(a, '15b-folha-com-ausente');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });

      // A escala aceita do mês muda por fora da proposta (a folha do dia do mês ainda grava direto): ela fica para trás.
      const dia = `${mesC}-20`;
      const naProposta = (await lerDoArmazem(a, 'documento')).propostas[mesC].dias[dia];
      const outra = ['Bruno Reis', 'Carla Dias', 'Ana Lima'].find((nome) => idDe(documento, nome) !== naProposta);
      await a.goto(`${base}#/mes/${mesC}`);
      await a.locator(`.calendario-dia[aria-label^="${rotuloDoDia(dia)}"]`).click();
      await a.locator('dialog.folha').getByRole('button', { name: new RegExp(outra) }).click();
      await esperarAte(async () => (await lerDoArmazem(a, 'documento')).dias[dia]?.p === idDe(documento, outra), 'o dia mudou na escala aceita');
      await a.goto(`${base}#/proposta/${mesC}`);
      await a.getByText(`A escala de ${nomeDoMes(mesC)} mudou depois desta proposta.`).waitFor();
      assert.equal(await a.locator('button.calendario-dia').count(), 0, 'a proposta desatualizada não se edita');
      // Em destaque só o dia que muda de pessoa: os dias vazios na escala aceita que a proposta preenche não tiram o dia de ninguém.
      assert.deepEqual(await a.locator('.calendario-dia[data-muda] .sr-only').allInnerTexts(),
        [`${rotuloDoDia(dia)}: ${naProposta === null ? 'ninguém' : documento.pessoas[naProposta].nome}. Na escala aceita: ${outra}`]);
      await capturar(a, '15c-proposta-desatualizada');

      await a.getByRole('button', { name: 'Refazer a proposta' }).click();
      const regiao = a.locator('#proposta-avisos');
      await regiao.getByText('Proposta refeita com a escala aceita de agora.').waitFor();
      const primeiro = (nome) => nome.split(' ')[0];
      const nomeNaProposta = naProposta === null ? null : documento.pessoas[naProposta].nome;
      const tinha = nomeNaProposta ? `a proposta tinha ${primeiro(nomeNaProposta)}` : 'a proposta não tinha ninguém';
      await regiao.getByText(`${maiuscula(diaCurto(dia))} fica com ${primeiro(outra)}, como na escala aceita (${tinha}).`).waitFor();
      assert.deepEqual(await regioesDaProposta(a), UMA_REGIAO_VIVA, 'com o resultado na tela, ainda é uma região viva só');
      await capturar(a, '15d-proposta-refeita');
      const refeita = await lerDoArmazem(a, 'documento');
      assert.equal(refeita.propostas[mesC].dias[dia], idDe(documento, outra), 'o dia mudado nos dois lados fica com a escala aceita');
      assert.equal(situacaoDaProposta(refeita, mesC, await agoraDe(a)).desatualizada, false, 'refeita, a proposta volta a estar em dia');
      assert.equal(await a.locator('.calendario-dia[data-muda]').count(), 0, 'refeita, nenhum dia muda de pessoa');
    });

    await passo('nenhuma exceção, nenhum erro de console, nenhuma violação de CSP', async () => {
      // Esperados: a falha de gravação que o passo das ausências provoca de propósito, os
      // erros de rede do modo sem rede, e o 404 da primeira leitura do arquivo da escala,
      // que ainda não existe quando se liga ao GitHub (o app trata como "escala nova"). O
      // resto é defeito.
      const esperado = (texto) => /ERR_INTERNET_DISCONNECTED|Failed to fetch|net::ERR/.test(texto)
        || /status of 404 .*\/api-falsa\/repos\/[^/]+\/[^/]+\/contents\/escala\.json\)$/.test(texto)
        || /status of 401 .*\/api-falsa\/repos\/[^/]+\/[^/]+\)$/.test(texto)
        || /e2e: sem espaço no armazém/.test(texto);
      const reais = problemas.filter((texto) => !esperado(texto));
      assert.deepEqual(reais, []);
    });

    await contextoB.close();
    await contextoA.close();
  } finally {
    await navegador.close();
    servidor.close();
  }
  console.log(`\nCapturas em ${SAIDA}`);
}

principal().catch((erro) => {
  console.error(`\nFALHOU: ${erro.stack ?? erro}`);
  process.exit(1);
});

