#!/usr/bin/env node
/**
 * prova.e2e.mjs — a página de prova da passkey (app/prova/) num Chromium
 * real, com o autenticador virtual do DevTools Protocol no lugar do celular.
 *
 * O QUE CONFERE
 * -------------
 *   1. a página abre com o service worker do app já no controle da origem, e
 *      é ela, e não o index.html do app; nada de prova/ vai para o cache;
 *   2. os oito passos, com os estímulos que o Chromium consegue dar:
 *        - o autenticador virtual (ctap2, interno, com UV) no lugar da digital;
 *        - uma aba nova, com as credenciais copiadas para outro autenticador,
 *          no lugar de fechar e abrir o navegador;
 *        - context.setOffline no lugar do modo avião;
 *        - WebAuthn.setUserVerified(false) no lugar de quem cancela;
 *        - a página aberta direto pelo link de exemplo, no lugar da volta
 *          pelo WhatsApp (e um link cortado, que tem de falhar);
 *      e termina com "Todas as provas passaram.";
 *   3. o controle negativo: com setUserVerified(false), a prova da assinatura
 *      (item 4) falha, e o resumo deixa de dizer que todas passaram;
 *   4. o relatório copiado tem o navegador, o modo e os 13 itens;
 *   5. num aparelho novo, o primeiro toque do passo 2 (o desafio calculado no
 *      toque) falha, o seguinte usa o desafio pronto, e o item 7 diz as duas
 *      coisas e falha: é o caminho de um celular que perde o gesto;
 *   6. nenhum pedido sai da origem nem é outra coisa além de GET, e não há
 *      exceção, erro de console nem violação de CSP.
 *
 * O endereço é prova.localhost, e não localhost: o Chromium o trata como
 * contexto seguro, e ele tem domínio de cima (localhost), que o item 3 tem de
 * ver recusado, como github.io no celular.
 *
 * O que fica só para os celulares: a digital de verdade, o getPublicKey e as
 * bandeiras BE e BS de cada sistema, o gesto que o Safari exige, a passkey
 * que sobrevive ao navegador fechado de verdade, o modo avião, o nome do erro
 * de quem cancela, o WhatsApp e a tela de início.
 *
 * USO
 * ---
 *   NODE_PATH=<um node_modules com o playwright> node tests/e2e/prova.e2e.mjs
 */
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { criarServidor } from '../../tools/servir.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

const AQUI = dirname(fileURLToPath(import.meta.url));
const SAIDA = join(AQUI, 'saida', 'prova');
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const AUTENTICADOR = {
  protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
};

/** As páginas abertas, para a captura de tela de quando um passo falha. */
let paginaAtual = null;

async function passo(nome, trabalho) {
  process.stdout.write(`- ${nome} ... `);
  try {
    await trabalho();
  } catch (erro) {
    if (paginaAtual) {
      await paginaAtual.screenshot({ path: join(SAIDA, 'falha.png'), fullPage: true }).catch(() => {});
      writeFileSync(join(SAIDA, 'falha.txt'), `${paginaAtual.url()}\n\n${await paginaAtual.locator('body').innerText().catch(() => '')}`);
    }
    throw erro;
  }
  console.log('feito');
}

/** Espera uma condição sobre a página, conferindo de novo até dar certo. */
async function esperarAte(condicao, descricao, limite = 15_000) {
  const fim = Date.now() + limite;
  for (;;) {
    if (await condicao()) return;
    if (Date.now() > fim) throw new Error(`não aconteceu: ${descricao}`);
    await new Promise((resolver) => { setTimeout(resolver, 100); });
  }
}

/** O selo e o detalhe de um item da lista de resultados. */
async function item(pagina, numero) {
  const linha = pagina.locator('#prova .lista-simples > li').nth(numero - 1);
  return {
    estado: (await linha.locator('.selo').innerText()).trim(),
    detalhe: (await linha.locator('.item-apoio').innerText().catch(() => '')).trim(),
  };
}

/** Espera os itens saírem de "falta" (ou chegarem ao estado pedido) e os devolve. */
async function esperarItens(pagina, numeros, estado = null) {
  const lidos = {};
  await esperarAte(async () => {
    for (const numero of numeros) lidos[numero] = await item(pagina, numero);
    return numeros.every((numero) => (estado ? lidos[numero].estado === estado : lidos[numero].estado !== 'falta'));
  }, `itens ${numeros.join(', ')} ${estado ?? 'resolvidos'}`);
  return lidos;
}

/** O autenticador virtual numa página, com as credenciais dadas. */
async function ligarAutenticador(contexto, pagina, credenciais = []) {
  const cdp = await contexto.newCDPSession(pagina);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: AUTENTICADOR });
  for (const credential of credenciais) await cdp.send('WebAuthn.addCredential', { authenticatorId, credential });
  return {
    cdp,
    authenticatorId,
    verificar: (sim) => cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: sim }),
    credenciais: async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials,
  };
}

/** Vigia uma página: exceções, erros de console e cada pedido que ela faz. */
function vigiar(pagina, nome, problemas, pedidos) {
  pagina.on('pageerror', (erro) => problemas.push(`[${nome}] exceção: ${erro.message}`));
  pagina.on('console', (mensagem) => {
    if (mensagem.type() === 'error') problemas.push(`[${nome}] console: ${mensagem.text()}`);
  });
  pagina.on('request', (pedido) => pedidos.push({ metodo: pedido.method(), url: pedido.url() }));
}

async function principal() {
  rmSync(SAIDA, { recursive: true, force: true });
  mkdirSync(SAIDA, { recursive: true });

  const servidor = criarServidor();
  await new Promise((resolver) => { servidor.listen(0, resolver); });
  const origem = `http://prova.localhost:${servidor.address().port}`;
  const base = `${origem}/`;
  const enderecoDaProva = `${base}prova/`;
  const problemas = [];
  const pedidos = [];
  const navegador = await chromium.launch();

  try {
    const contexto = await navegador.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_ANDROID, serviceWorkers: 'allow',
    });
    await contexto.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: origem });
    let pagina = await contexto.newPage();
    paginaAtual = pagina;
    vigiar(pagina, 'aba 1', problemas, pedidos);
    let autenticador;

    await passo('o app instala o service worker, que passa a controlar a origem', async () => {
      await pagina.goto(base);
      await pagina.evaluate(() => navigator.serviceWorker.ready);
      await pagina.reload();
      await esperarAte(() => pagina.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'o service worker controla o app');
    });

    await passo('a página de prova abre com o service worker no controle, é ela (e não o app), e nada de prova/ vai para o cache', async () => {
      await pagina.goto(enderecoDaProva);
      await pagina.getByRole('heading', { level: 1, name: 'Prova da passkey' }).waitFor();
      assert.equal(await pagina.evaluate(() => Boolean(navigator.serviceWorker.controller)), true, 'a página está no escopo do service worker');
      assert.equal(await pagina.locator('#app').count(), 0, 'não é o index.html do app');
      await pagina.getByText('Aberta numa aba do navegador.', { exact: false }).waitFor();
      assert.equal(await pagina.locator('link[rel="manifest"]').getAttribute('href'), 'manifest.webmanifest', 'manifesto próprio da prova');
      const manifesto = await pagina.evaluate(async () => {
        const resposta = await fetch('./manifest.webmanifest');
        return { ok: resposta.ok, dados: await resposta.json() };
      });
      assert.equal(manifesto.ok, true, 'o manifesto responde');
      assert.equal(manifesto.dados.display, 'standalone');
      assert.equal(manifesto.dados.scope, './');
      assert.equal(manifesto.dados.start_url, './');
      assert.equal(manifesto.dados.id, './');
      const guardados = await pagina.evaluate(async () => {
        const urls = [];
        for (const nome of await caches.keys()) for (const pedido of await (await caches.open(nome)).keys()) urls.push(pedido.url);
        return urls;
      });
      assert.ok(guardados.some((url) => url.endsWith('/js/dominio/assinatura.js')), 'o módulo da assinatura está no cache do app');
      assert.deepEqual(guardados.filter((url) => url.includes('/prova/')), [], 'nada de prova/ no cache');
      const { estado } = await item(pagina, 1);
      assert.equal(estado, 'falta');
      assert.match(await pagina.locator('#resumo .faixa').innerText(), /^Faltam 13 itens: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 e 13\.$/);
      for (const rotulo of ['Assinar e conferir', 'Conferir depois de reabrir', 'Escolher a passkey na lista', 'Assinar em modo avião', 'Pedir a digital para cancelar']) {
        assert.equal(await pagina.getByRole('button', { name: rotulo }).isDisabled(), true, `${rotulo} espera o passo 1`);
      }
      assert.match(await pagina.getByRole('button', { name: 'Criar a passkey de teste' }).getAttribute('class'), /\bbotao-primario\b/);
      for (const tema of ['claro', 'escuro']) {
        await pagina.evaluate((valor) => { document.documentElement.dataset.theme = valor; }, tema);
        await pagina.screenshot({ path: join(SAIDA, `inicio-${tema}.png`), fullPage: true });
      }
      await pagina.evaluate(() => { document.documentElement.dataset.theme = 'claro'; });
    });

    await passo('passo 1: a passkey nasce em ES256, com SPKI de 91 bytes e UV, e o domínio de cima dá SecurityError', async () => {
      autenticador = await ligarAutenticador(contexto, pagina);
      await pagina.getByRole('button', { name: 'Criar a passkey de teste' }).click();
      // O item 11 fica em "falta" até a chave do IndexedDB ser relida numa abertura nova (passo 3).
      await pagina.getByText('Feito. O resultado de cada item está na lista de resultados.').waitFor();
      const itens = await esperarItens(pagina, [1, 2, 3, 10]);
      itens[11] = await item(pagina, 11);
      assert.equal(itens[1].estado, 'passou', itens[1].detalhe);
      assert.equal(itens[2].estado, 'passou', itens[2].detalhe);
      assert.match(itens[2].detalhe, /^alg -7; SPKI 91 B; UP 1, UV 1; BE 0, BS 0: presa a este aparelho; id 32 B \(43 caracteres\); transportes internal; rk true; anexo platform$/);
      assert.equal(itens[3].estado, 'passou', itens[3].detalhe);
      assert.match(itens[3].detalhe, /^rp\.id localhost deu SecurityError: /);
      assert.equal(itens[10].estado, 'passou', itens[10].detalhe);
      assert.equal(itens[11].estado, 'falta', itens[11].detalhe);
      assert.match(itens[11].detalhe, /d com x e y da SPKI: assina e confere; d com a SPKI de outra chave: a importação recusou \(DataError\); a chave não extraível não exporta \(InvalidAccessError\) e foi guardada no IndexedDB; falta relê-la depois de reabrir \(passo 3\)$/);
      assert.equal(await pagina.getByRole('button', { name: 'Conferir depois de reabrir' }).isDisabled(), true, 'o passo 3 espera reabrir');
      for (const numero of [3, 4]) {
        await pagina.locator(`#passo-${numero}`).getByText('Este botão fica disponível depois que você fechar o navegador e abrir esta página de novo.').waitFor();
      }
      assert.equal(await pagina.getByRole('button', { name: 'Escolher a passkey na lista' }).isDisabled(), true, 'o passo 4 também espera reabrir');
      assert.equal((await autenticador.credenciais()).length, 1, 'uma passkey, e não duas: a do domínio de cima não nasceu');
    });

    await passo('passo 2: a asserção traz UP e UV, confere no navegador e recusa um byte trocado; o get depois de 2 s também', async () => {
      await pagina.getByRole('button', { name: 'Assinar e conferir' }).click();
      await pagina.getByRole('button', { name: 'Assinando…' }).waitFor();
      const itens = await esperarItens(pagina, [4, 5, 7]);
      assert.equal(itens[4].estado, 'passou', itens[4].detalhe);
      assert.match(itens[4].detalhe, new RegExp(`^UP 1, UV 1; contador \\d+; BE 0, BS 0: presa a este aparelho; origin ${origem.replace(/[.]/g, '\\.')} \\(a desta página\\); type webauthn\\.get; clientDataJSON \\d+ B; assinatura \\d+ B em DER$`));
      assert.equal(itens[5].estado, 'passou', itens[5].detalhe);
      assert.equal(itens[5].detalhe, 'conferida com assinatura.js neste navegador: vale; com um byte trocado no contador: recusada (assinatura)');
      assert.equal(itens[7].estado, 'passou', itens[7].detalhe);
      assert.equal(itens[7].detalhe, 'com o desafio calculado no toque: funcionou; depois de um fetch (o fetch respondeu) e 2 s de espera: funcionou, e a assinatura confere');
      const doze = await item(pagina, 12);
      assert.equal(doze.estado, 'falta');
      assert.match(doze.detalhe, /^o link pessoal teria [\d.]+ caracteres; falta mandar o de exemplo pelo WhatsApp e tocar nele$/);
    });

    await passo('passos 3 e 4: numa aba nova (o navegador reaberto), o get com o id guardado e o descobrível acham a passkey, e a chave do IndexedDB assina', async () => {
      const credenciais = await autenticador.credenciais();
      await pagina.close();
      pagina = await contexto.newPage();
      paginaAtual = pagina;
      vigiar(pagina, 'aba 2', problemas, pedidos);
      await pagina.goto(enderecoDaProva);
      autenticador = await ligarAutenticador(contexto, pagina, credenciais);
      const botao = pagina.getByRole('button', { name: 'Conferir depois de reabrir' });
      assert.match(await botao.getAttribute('class'), /\bbotao-primario\b/, 'na abertura nova, o passo 3 é o primário');
      await botao.click();
      await esperarItens(pagina, [11], 'passou');
      const meio = await item(pagina, 6);
      assert.equal(meio.estado, 'falta', 'o item 6 espera o passo 4');
      assert.equal(meio.detalhe, 'aberta por navegação, numa sessão nova; o get com o id guardado: funcionou, e a assinatura confere; o get sem a lista (descobrível): falta (passo 4)');
      assert.match((await item(pagina, 11)).detalhe, /; a chave do IndexedDB, relida numa abertura nova, assina e confere$/);
      const lista = pagina.getByRole('button', { name: 'Escolher a passkey na lista' });
      assert.match(await lista.getAttribute('class'), /\bbotao-primario\b/, 'depois do passo 3, o 4 é o primário');
      await lista.click();
      const itens = await esperarItens(pagina, [6], 'passou');
      assert.equal(itens[6].detalhe, 'aberta por navegação, numa sessão nova; o get com o id guardado: funcionou, e a assinatura confere; o get sem a lista (descobrível): ofereceu a passkey de teste, e a assinatura confere');
    });

    await passo('passo 5: se a rede responde, nada é anotado; sem resposta da rede, a passkey assina, com navigator.onLine true ou false', async () => {
      const botao = pagina.getByRole('button', { name: 'Assinar em modo avião' });
      // Com a rede respondendo, a prova não vale. Controle negativo: tirar a conferência da rede anota "passou" aqui.
      await botao.click();
      await pagina.getByText('A rede respondeu durante a prova: o celular ainda estava conectado. Ligue o modo avião, desligue o Wi-Fi e toque de novo.').waitFor();
      assert.equal((await item(pagina, 8)).estado, 'falta');
      // O Android de 2026-12-04: navigator.onLine continua true, mas o servidor não responde. A prova vale pela rede.
      // Controle negativo: voltar a exigir navigator.onLine false recusa aqui.
      const semResposta = (rota) => rota.abort('internetdisconnected');
      await pagina.route('**/prova/?rede=*', semResposta);
      try {
        await botao.click();
        const itens = await esperarItens(pagina, [8]);
        assert.equal(itens[8].estado, 'passou', itens[8].detalhe);
        assert.equal(itens[8].detalhe, 'a rede não respondeu (navigator.onLine true); o get funcionou, e a assinatura confere');
        await pagina.getByText('Feito: a passkey assinou sem rede. Pode desligar o modo avião.').waitFor();
      } finally {
        await pagina.unroute('**/prova/?rede=*', semResposta);
      }
      // Sem rede de verdade (navigator.onLine false), também vale.
      await contexto.setOffline(true);
      try {
        await botao.click();
        await pagina.waitForFunction(() => /navigator\.onLine false/.test(document.body.textContent));
        const itens = await esperarItens(pagina, [8]);
        assert.equal(itens[8].estado, 'passou', itens[8].detalhe);
        assert.equal(itens[8].detalhe, 'a rede não respondeu (navigator.onLine false); o get funcionou, e a assinatura confere');
      } finally {
        await contexto.setOffline(false);
      }
    });

    await passo('passo 6: o cancelamento (aqui, a verificação recusada) fica anotado com o nome e a mensagem do erro', async () => {
      await autenticador.verificar(false);
      try {
        await pagina.getByRole('button', { name: 'Pedir a digital para cancelar' }).click();
        const itens = await esperarItens(pagina, [9]);
        assert.equal(itens[9].estado, 'passou', itens[9].detalhe);
        assert.match(itens[9].detalhe, /^o cancelamento deu NotAllowedError: /);
      } finally {
        await autenticador.verificar(true);
      }
    });

    await passo('passo 7: o link de exemplo vai para o WhatsApp; cortado, ele falha; inteiro, passa, e sai da barra de endereço', async () => {
      const link = pagina.getByRole('link', { name: 'Mandar o link de exemplo para mim no WhatsApp' });
      const destino = new URL(await link.getAttribute('href'));
      assert.equal(`${destino.origin}${destino.pathname}`, 'https://wa.me/');
      assert.equal(await link.getAttribute('target'), '_blank');
      const exemplo = destino.searchParams.get('text');
      assert.ok(exemplo.startsWith(`${enderecoDaProva}#exemplo=${exemplo.length}.`), exemplo.slice(0, 80));
      const tamanho = await pagina.locator('#passo-7 .apoio-texto').first().innerText();
      assert.match(tamanho, new RegExp(`^O link pessoal teria [\\d.]+ caracteres\\. O de exemplo tem ${exemplo.length.toLocaleString('pt-BR').replace('.', '\\.')}: leva também uma conferência\\.$`));
      const pessoal = Number(/teria ([\d.]+)/.exec(tamanho)[1].replace('.', ''));
      assert.ok(pessoal > 1000 && pessoal < exemplo.length && pessoal <= 4096, `o link pessoal tem ${pessoal} caracteres`);

      await pagina.goto(exemplo.slice(0, 1000));
      const cortado = await esperarItens(pagina, [12], 'falhou');
      assert.equal(cortado[12].detalhe, `o link de exemplo chegou cortado ou mudado: 1.000 caracteres, de ${exemplo.length.toLocaleString('pt-BR')}; o link pessoal teria ${pessoal.toLocaleString('pt-BR')} caracteres`);

      await pagina.goto(exemplo);
      const inteiro = await esperarItens(pagina, [12], 'passou');
      assert.equal(inteiro[12].detalhe, `o link de exemplo chegou inteiro, com ${exemplo.length.toLocaleString('pt-BR')} caracteres; o link pessoal teria ${pessoal.toLocaleString('pt-BR')} caracteres`);
      await pagina.getByText('O item 12 passou.', { exact: false }).waitFor();
      assert.equal(pagina.url(), enderecoDaProva, 'o exemplo sai da barra de endereço');
    });

    await passo('passo 8: copiar o resultado leva o navegador, o modo e os 13 itens, e todas as provas passaram', async () => {
      await pagina.getByRole('button', { name: 'Copiar o resultado' }).click();
      await esperarItens(pagina, [13], 'passou');
      await pagina.getByText('O resultado foi copiado. Cole no WhatsApp, na conversa com quem pediu a prova.').waitFor();
      const copiado = await pagina.evaluate(() => navigator.clipboard.readText());
      const linhas = copiado.split('\n');
      assert.equal(linhas[0], 'Prova da passkey do Sobreavisado');
      assert.ok(linhas.includes(`Navegador: ${UA_ANDROID}`), 'o user agent');
      const sistema = await pagina.evaluate(async () => {
        const dados = await navigator.userAgentData?.getHighEntropyValues?.(['platform', 'platformVersion', 'model']);
        return dados ? [dados.platform, dados.platformVersion, dados.model && `(${dados.model})`].filter(Boolean).join(' ') : '';
      });
      if (sistema) assert.ok(linhas.includes(`Sistema: ${sistema}`), `o sistema pelos Client Hints: ${sistema}`);
      assert.ok(linhas.includes(`Endereço: ${enderecoDaProva}`), 'o endereço, sem o fragmento');
      assert.ok(linhas.includes('Modo: aba do navegador (navigator.standalone: ausente; display-mode: browser)'), 'o modo');
      for (let numero = 1; numero <= 13; numero += 1) {
        assert.ok(linhas.some((linha) => linha.startsWith(`${numero} passou: `)), `o item ${numero}`);
      }
      assert.equal(linhas[linhas.length - 1], 'Resumo: Todas as provas passaram.');
      assert.ok(copiado.length < 4000, `o relatório é curto: ${copiado.length} caracteres`);
      assert.equal(await pagina.locator('#resumo .faixa-positivo').innerText(), 'Todas as provas passaram.');
      for (const tema of ['claro', 'escuro']) {
        await pagina.evaluate((valor) => { document.documentElement.dataset.theme = valor; }, tema);
        await pagina.screenshot({ path: join(SAIDA, `fim-${tema}.png`), fullPage: true });
      }
      await pagina.evaluate(() => { document.documentElement.dataset.theme = 'claro'; });
    });

    await passo('o controle negativo: sem a verificação do usuário, a prova da assinatura falha e o resumo diz isso', async () => {
      await autenticador.verificar(false);
      try {
        await pagina.getByRole('button', { name: 'Assinar e conferir' }).click();
        const itens = await esperarItens(pagina, [4], 'falhou');
        assert.match(itens[4].detalhe, /^o get deu NotAllowedError: /);
        await pagina.getByText('A digital não foi confirmada (NotAllowedError', { exact: false }).waitFor();
        assert.equal(await pagina.locator('#resumo .faixa-perigo').innerText(), 'Uma prova falhou: a do item 4.');
        assert.equal((await item(pagina, 7)).estado, 'passou', 'a recusa da verificação não diz nada do gesto, e o item 7 fica');
        assert.equal(await pagina.getByText('Todas as provas passaram.').count(), 0);
      } finally {
        await autenticador.verificar(true);
      }
    });

    await passo('num aparelho novo, o desafio calculado no toque falha, o pronto funciona, e o item 7 diz as duas coisas', async () => {
      const outro = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA_ANDROID });
      try {
        const nova = await outro.newPage();
        paginaAtual = nova;
        vigiar(nova, 'aparelho 2', problemas, pedidos);
        await nova.goto(enderecoDaProva);
        const virtual = await ligarAutenticador(outro, nova);
        await nova.getByRole('button', { name: 'Criar a passkey de teste' }).click();
        await esperarItens(nova, [2], 'passou');
        await virtual.verificar(false);
        await nova.getByRole('button', { name: 'Assinar e conferir' }).click();
        await nova.getByText('Toque de novo: desta vez o desafio fica pronto antes do toque.', { exact: false }).waitFor();
        await virtual.verificar(true);
        await nova.getByRole('button', { name: 'Assinar e conferir' }).click();
        // O item 7 só se completa depois do get que vem 2 s depois: o passo termina com a frase dele.
        await nova.locator('#passo-2').getByText('Terminou, mas o item 7 falhou', { exact: false }).waitFor();
        const itens = await esperarItens(nova, [4, 5, 7]);
        assert.equal(itens[4].estado, 'passou', itens[4].detalhe);
        assert.equal(itens[5].estado, 'passou', itens[5].detalhe);
        assert.equal(itens[7].estado, 'falhou', itens[7].detalhe);
        assert.match(itens[7].detalhe, /^com o desafio calculado no toque: falhou \(NotAllowedError: [^)]*\); com o desafio pronto antes do toque: funcionou; depois de um fetch \(o fetch respondeu\) e 2 s de espera: funcionou, e a assinatura confere$/);
      } finally {
        await outro.close();
      }
    });

    await passo('nada sai da origem, tudo é GET, e não há exceção, erro de console nem violação de CSP', async () => {
      // O registro não está vazio: ele viu a página, o módulo do domínio e os GET que conferem a rede.
      for (const trecho of ['/prova/prova.js', '/prova/manifest.webmanifest', '/js/dominio/assinatura.js', '/prova/?espera=', '/prova/?rede=']) {
        assert.ok(pedidos.some(({ url }) => url.includes(trecho)), `o pedido de ${trecho} foi visto`);
      }
      const deFora = pedidos.filter(({ url }) => !url.startsWith(origem));
      assert.deepEqual(deFora, [], 'nenhum pedido a outra origem');
      assert.deepEqual(pedidos.filter(({ metodo }) => metodo !== 'GET'), [], 'só GET');
      // Esperado: o GET que confere a rede no modo avião falha, e o Chromium o anota no console.
      const esperado = (texto) => /net::ERR_INTERNET_DISCONNECTED/.test(texto);
      assert.deepEqual(problemas.filter((texto) => !esperado(texto)), []);
    });

    await contexto.close();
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
