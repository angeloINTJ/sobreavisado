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
 *      chega com EXIF e é guardada sem ele; o formulário tem uma região viva
 *      só, que vazia não afasta a foto do Nome;
 *   2. a proposta do mês: o aparelho A monta a escala do mês do dia de
 *      plantão e a do próximo com a semana modelo (escolhendo quem usa o
 *      aparelho ali mesmo), e os dias continuam sem ninguém na escala aceita;
 *      Mês e Agora dizem quem falta aceitar; substituir a proposta pede
 *      confirmação; o segundo mês continua o rodízio sem regravar o modelo;
 *   3. ligar ao GitHub: no arquivo só há cifra; o formulário e o de trocar o
 *      token têm uma região viva só, sem alerta dentro; "Pedir aceite" abre o
 *      WhatsApp de Bruno com o endereço da proposta e sem o convite, e diz
 *      que Carla não tem WhatsApp;
 *   4. o convite leva a escala ao aparelho B; B aceita como Bruno, com os
 *      dias que a tela mostrou, e passa o aparelho a Carla; A edita um dia de
 *      Bruno, e só o aceite dele cai; Carla aceita com a tela de antes da
 *      edição e ouve que a proposta mudou, a tela se redesenha, ela aceita;
 *      Bruno aceita de novo: as escalas dos dois meses passam a valer;
 *   5. só então, com dias aceitos: a tela Agora mostra quem o domínio diz que
 *      está de sobreaviso, com o link do WhatsApp; a folha do dia não escolhe
 *      mais a pessoa: no dia de outra pessoa, "Mandar mensagem" (sem "!"); no
 *      dia de Ana, escolhida ali mesmo como quem usa o aparelho, "Passar este
 *      dia" e "Trocar com outro dia"; o dia que passou é só leitura;
 *   5p. pedidos: A pede uma troca no mês (o segundo toque num dia que não
 *      serve diz por quê, e a falha ao guardar deixa o modo de troca ligado),
 *      e a tela do pedido manda pelo WhatsApp com o link do pedido, sem o
 *      convite; B abre o link, a tela pergunta quem usa o aparelho, diz que o
 *      pedido é para Bruno enquanto está com Carla, e Bruno aceita: os dois
 *      dias trocam, e A vê o resultado; "Passar este dia" abre Passar já com
 *      o dia, e o pedido se cancela, com confirmação; a lista de pedidos e o
 *      acesso em Mês;
 *   5a. edições simultâneas, com pedido e ausência, convergem; um pedido
 *      criado sem rede espera para subir, e B o vê "ainda não chegou" até ele
 *      subir; B o vê em "Esperando você"; uma decisão sem rede não muda nada
 *      e diz isso; com rede, Bruno recusa e avisa Ana; o pedido que não pode
 *      ser aceito (Bruno ausente no dia) não oferece "Aceitar" e diz por quê,
 *      e para Ana "Mandar pedido" deixa de ser o primário; Ana o cancela, e a
 *      recusa de B, feita com a cópia velha, traz a cópia nova sem sincronia
 *      pedida à mão;
 *   5b. ausências: no aparelho B, quem usa o aparelho é escolhido no próprio
 *      formulário (o foco vai para o primeiro campo) e cada campo erra por si;
 *      o formulário tem uma região viva só, a 24 px do último campo e do botão,
 *      e a falha ao guardar entra nela; as férias de Bruno chegam ao aparelho A
 *      (ponto e nomes no dia do calendário, "Ausentes neste dia" na folha); a
 *      ausência de Ana que se cruza com a dele é aviso, não bloqueio: o aviso
 *      sai e volta com as datas, e o Fim acompanha um Início que passou dele;
 *      o aviso de sobreaviso em dia de ausência leva a Passar já com os dias;
 *      a de outra pessoa abre só para leitura; cancelar pede confirmação, e o
 *      endereço da cancelada diz "cancelada"; as passadas ficam recolhidas e
 *      abrem só para leitura; "constructor" na URL, e a ausência de quem a
 *      escala não conhece, abrem "não encontrada" (a proposta de um mês que
 *      não existe e o pedido de id herdado ou malformado também); um endereço
 *      mal codificado abre "Página não encontrada", sem exceção;
 *   5c. a prévia do modelo diz quem fica no lugar de quem está de férias; a
 *      folha da proposta mostra quem está ausente desabilitado, com o motivo;
 *      Ana fica com um dia vazio (por decisão, e a folha diz o que a proposta
 *      põe nele), e a proposta fica para trás: ela não se aceita nem pede
 *      aceite, e "Refazer a proposta" é o primário; ela se refaz e mostra o
 *      choque; descartar pede confirmação, desistir não grava nada, e a
 *      descartada não muda a escala aceita;
 *   5d. tirar do revezamento é uma decisão: os dias que ainda vêm ficam sem
 *      ninguém, no aparelho e no GitHub;
 *   5e. sem GitHub, no aparelho C: com um só envolvido, a escala que ele
 *      monta passa a valer na hora; a proposta pronta que ainda não vale
 *      passa a valer por "Fazer a escala valer";
 *   6. o link do widget (aparelho Android) e o app abrindo sem rede;
 *   7. nenhuma exceção, nenhum erro de console, nenhuma violação de CSP, e
 *      o único 409 do GitHub é o das edições simultâneas.
 * Depois de cada ação que tira o botão tocado da tela (aceitar, recusar,
 * cancelar, descartar, refazer, fazer valer, escolher o dia na proposta,
 * ficar com o dia), o foco vai para o título ou para os dias de quem usa o
 * aparelho, e não cai no <body>.
 *
 * Grava capturas de tela dos dois temas em tests/e2e/saida/ (fora do git),
 * para a revisão visual do checklist do ANGULO.md §8.
 *
 * O RELÓGIO
 * ---------
 * O teste roda num "agora" só, o AGORA: por padrão quinta, 3 de dezembro de
 * 2026, às 12:00, na hora local. E2E_AGORA="AAAA-MM-DDTHH:MM" troca o AGORA,
 * para provar que o fluxo não depende da data (o dia 1 de madrugada, antes da
 * passagem; o último dia do mês, quando só um dia dele ainda não acabou; 29
 * de fevereiro). O mesmo AGORA vale:
 *   - nas páginas: o relógio de cada aparelho fica parado nele
 *     (clock.setFixedTime, antes da primeira página), no fuso do Node;
 *   - no Node: as contas do domínio que o teste faz (o dia de plantão, quem
 *     está de sobreaviso, o que já passou) usam o AGORA, e não o relógio da
 *     máquina.
 * setFixedTime, e não install: os temporizadores do app continuam no tempo
 * real (a rodada agendada depois de uma edição, o limite de cada chamada ao
 * GitHub, o aviso passageiro), e só a data fica parada; o redesenho de cada
 * minuto acontece e não muda nada. Com install, a data andaria a partir do
 * AGORA, e as contas do Node deixariam de ser as da página. Os dias que o
 * teste escolhe saem do AGORA, por data (o primeiro dia de Ana depois de
 * hoje), nunca pela posição no calendário.
 *
 * USO
 * ---
 *   NODE_PATH=<um node_modules com o playwright> npm run e2e
 *   E2E_AGORA=2027-01-01T05:00 NODE_PATH=<...> npm run e2e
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
import { proximoCarimbo } from '../../app/js/dominio/edicao.js';
import { ajustesDe, maiorCarimbo, ordemDoRodizio } from '../../app/js/dominio/escala.js';
import { mensagemDaResposta, mensagemDoAceiteDoMes, mensagemDoPedido } from '../../app/js/dominio/mensagens.js';
import { canonico } from '../../app/js/dominio/mesclagem.js';
import { diaDePlantao, diaEncerrado, plantaoAgora } from '../../app/js/dominio/plantao.js';
import { envolvidos, propostaDoModelo, salvarProposta, situacaoDaProposta } from '../../app/js/dominio/propostas.js';
import {
  agruparDias, diaCurto, diaLongo, fraseDeQuemFalta, intervaloDeDias, listarDias, maiuscula, tituloDoMes,
} from '../../app/js/dominio/textos.js';

const { chromium } = createRequire(import.meta.url)('playwright');

const AQUI = dirname(fileURLToPath(import.meta.url));
const SAIDA = join(AQUI, 'saida');
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const SEGREDO_DO_EXIF = 'GPS-LOCAL-SECRETO';

/** O AGORA padrão (veja O RELÓGIO, no começo do arquivo): uma quinta, ao meio-dia. */
const AGORA_PADRAO = '2026-12-03T12:00';

/**
 * O AGORA do teste, de "AAAA-MM-DDTHH:MM" na hora local. Uma data ou hora que
 * não existe (2027-02-29, a hora que o horário de verão pula) é recusada, em
 * vez de virar outra calada.
 * @param {string} texto
 * @returns {Date}
 */
function lerAgora(texto) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(texto)?.slice(1).map(Number);
  const data = partes ? new Date(partes[0], partes[1] - 1, partes[2], partes[3], partes[4]) : null;
  const confere = data && chaveDe(data) === texto.slice(0, 10) && data.getHours() === partes[3] && data.getMinutes() === partes[4];
  if (!confere) throw new Error(`E2E_AGORA="${texto}" não é uma data e hora local que existe, no formato AAAA-MM-DDTHH:MM.`);
  return data;
}

const AGORA = lerAgora(process.env.E2E_AGORA || AGORA_PADRAO);
/** O fuso de quem roda o teste: as páginas usam o mesmo, para a hora local delas ser a do Node. */
const FUSO = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** As páginas abertas, para a captura de tela de quando um passo falha. */
const PAGINAS = new Map();

/** O registro de pedidos do GitHub falso (github_falso.mjs), quando ele existe: cada passo conta os 409 que deu. */
let pedidosAoGitHub = [];
/** Os passos que levaram um 409 do GitHub falso, e quantos. */
const CONFLITOS_POR_PASSO = new Map();
/** O único passo em que um 409 é esperado: duas rodadas gravam ao mesmo tempo, e a que leva o 409 relê e grava. */
const PASSO_DAS_EDICOES_SIMULTANEAS = 'edições simultâneas, com um pedido e uma ausência, convergem';

/**
 * Um passo nomeado: o log diz onde o fluxo parou quando algo falha, e cada
 * aparelho deixa uma captura da tela daquele momento em tests/e2e/saida/.
 * Os 409 que o GitHub falso deu durante o passo ficam contados nele.
 */
async function passo(nome, trabalho) {
  process.stdout.write(`- ${nome} ... `);
  const antes = pedidosAoGitHub.length;
  try {
    await trabalho();
  } catch (erro) {
    for (const [aparelho, pagina] of PAGINAS) {
      await pagina.screenshot({ path: join(SAIDA, `falha-${aparelho}.png`), fullPage: true }).catch(() => {});
      writeFileSync(join(SAIDA, `falha-${aparelho}.txt`), `${pagina.url()}\n\n${await pagina.locator('body').innerText().catch(() => '')}`);
    }
    throw erro;
  } finally {
    const conflitos = pedidosAoGitHub.slice(antes).filter((pedido) => pedido.status === 409).length;
    if (conflitos) CONFLITOS_POR_PASSO.set(nome, conflitos);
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

/**
 * A próxima gravação de `chave` no IndexedDB da página falha, como num aparelho
 * sem espaço; as seguintes, e as de outras chaves, não.
 */
function falharProximaGravacao(pagina, chave) {
  return pagina.evaluate((alvo) => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function talvezFalhar(valor, chaveDaGravacao) {
      if (chaveDaGravacao !== alvo) return original.call(this, valor, chaveDaGravacao);
      IDBObjectStore.prototype.put = original;
      throw new Error('e2e: sem espaço no armazém');
    };
  }, chave);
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

/**
 * Abre um aparelho: contexto próprio, apontado para o GitHub falso, vigiado, no
 * fuso do Node e com o relógio parado no AGORA (veja O RELÓGIO, no começo).
 */
async function abrirAparelho(navegador, base, problemas, { nome, android = false, tema = 'light' } = {}) {
  const contexto = await navegador.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    colorScheme: tema, userAgent: android ? UA_ANDROID : undefined, serviceWorkers: 'allow', timezoneId: FUSO,
  });
  await contexto.clock.setFixedTime(AGORA);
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

  console.log(`Agora do teste: ${chaveDe(AGORA)} às ${String(AGORA.getHours()).padStart(2, '0')}:${String(AGORA.getMinutes()).padStart(2, '0')} (${FUSO})\n`);
  const github = criarGitHubFalso();
  pedidosAoGitHub = github.pedidos;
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
    // Onde está o foco: o id do elemento, ou a tag quando ele não tem id ("H1"); "BODY" é o foco que caiu.
    const focoEm = (pagina) => pagina.evaluate(() => document.activeElement?.id || document.activeElement?.tagName || '');
    /** Espera o foco chegar a `alvo` depois de uma ação; sem isso, a falha diz onde ele ficou. */
    const esperarFoco = async (pagina, alvo, quando) => {
      let onde = '';
      try {
        await esperarAte(async () => (onde = await focoEm(pagina)) === alvo, `o foco em ${alvo} ${quando}`);
      } catch (erro) {
        throw new Error(`${erro.message}: ele ficou em ${onde || 'lugar nenhum'}`);
      }
    };

    // ---- os pedidos
    const pedidos = {};
    /** Os dias da pessoa depois de `desde` (sem ele), em ordem. */
    const diasDe = (documento, pessoa, desde) => Object.keys(documento.dias).filter((dia) => dia > desde && documento.dias[dia].p === pessoa).sort();
    /** O dia de plantão do AGORA: o primeiro dia que ainda não acabou. */
    const hojeDe = (documento) => diaDePlantao(AGORA, ajustesDe(documento).horaPassagem);
    /** Toca num dia do calendário, indo antes ao mês dele (o modo de troca continua de um mês para outro). */
    const tocarNoDia = async (pagina, dia) => {
      if (new URL(pagina.url()).hash !== `#/mes/${dia.slice(0, 7)}`) await pagina.goto(`${base}#/mes/${dia.slice(0, 7)}`).catch(() => {});
      await pagina.locator(`.calendario-dia:not([data-fora])[aria-label^="${rotuloDoDia(dia)}"]`).click();
    };
    /** O id do pedido aberto na tela. */
    const idDoPedido = (pagina) => decodeURIComponent(new URL(pagina.url()).hash.replace('#/pedido/', ''));
    /** O pedido sem o carimbo, para comparar. */
    const semCarimbo = ({ de, para, entrega, recebe, estado }) => ({ de, para, entrega, recebe, estado });
    /** O texto da mensagem de um link do WhatsApp. */
    const textoDoLink = async (link) => new URL(await link.getAttribute('href')).searchParams.get('text');
    /** O que o GitHub falso guarda, decifrado. */
    const noGitHub = async () => decifrar(deBase64Url(conexao.chave), JSON.parse(github.arquivos.get('escala.json').conteudo));
    /** Sincroniza os dois aparelhos até terem a mesma escala, os mesmos pedidos e as mesmas ausências, sem nada esperando para subir. */
    const convergir = (descricao) => esperarAte(async () => {
      await sincronizar(a);
      await sincronizar(b);
      const [docA, docB] = [await lerDoArmazem(a, 'documento'), await lerDoArmazem(b, 'documento')];
      const [sincA, sincB] = [await lerDoArmazem(a, 'sincronia'), await lerDoArmazem(b, 'sincronia')];
      return ['dias', 'pedidos', 'ausencias'].every((colecao) => canonico(docA[colecao]) === canonico(docB[colecao]))
        && !sincA.pendente && !sincB.pendente;
    }, descricao, 20_000);

    // ---- a proposta do mês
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

    await passo('primeira abertura: estado vazio que diz o que fazer; a página vê o AGORA do teste, na hora local do Node', async () => {
      // O instrumento antes do alvo: o relógio da página é o AGORA, e a hora local dela é a do Node.
      const relogio = await a.evaluate(() => {
        const data = new Date();
        return [Date.now(), data.getFullYear(), data.getMonth(), data.getDate(), data.getHours(), data.getMinutes()];
      });
      assert.deepEqual(relogio, [AGORA.getTime(), AGORA.getFullYear(), AGORA.getMonth(), AGORA.getDate(), AGORA.getHours(), AGORA.getMinutes()],
        'a página vê o AGORA do teste');
      await a.getByText('Ninguém no revezamento ainda').waitFor();
      await capturar(a, '01-vazio');
    });

    await passo('cadastrar três pessoas; a foto chega com EXIF e é guardada sem ele', async () => {
      const foto = await jpegComExif(a);
      writeFileSync(join(SAIDA, 'foto-com-exif.jpg'), foto);
      assert.ok(foto.includes(SEGREDO_DO_EXIF), 'o teste planta o EXIF');
      const cadastrar = async (nome, telefone, comFoto = false) => {
        await a.goto(`${base}#/pessoas/nova`);
        if (comFoto) {
          // Uma região viva só, sem outra dentro, fora da grade: vazia, ela não abre outra folga entre a foto e o Nome.
          assert.deepEqual(await regioesVivas(a), UMA_REGIAO_VIVA, 'o cadastro tem uma região viva só');
          assert.equal(await vaoEntre(a, '.foto-pessoa', '[data-campo="nome"]'), 24, 'da foto ao Nome, só a folga da grade');
        }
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
      // O mês do dia de plantão do AGORA (o primeiro que o modelo oferece, e o da faixa da tela Agora) e o seguinte:
      // aceitos os dois, há alguém de sobreaviso agora e dias de sobra daqui para a frente. No dia 1, antes da
      // passagem, é o mês que está acabando; no último dia, depois da passagem, só um dia dele ainda não acabou.
      const inicial = await lerDoArmazem(a, 'documento');
      const mesA = hojeDe(inicial).slice(0, 7);
      const mesB = mesSeguinte(mesA);
      const abertos = diasDoMes(mesA).filter((dia) => !diaEncerrado(dia, AGORA, ajustesDe(inicial).horaPassagem));
      Object.assign(proposta, { mesA, mesB });

      await a.goto(`${base}#/mes/${mesA}`);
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
      // Num mês sem escala aceita, muda cada dia que ainda não acabou (o modelo põe alguém em todos): um só, no último dia do mês.
      await a.getByText(`${abertos.length === 1 ? 'Muda 1 dia' : `Mudam ${abertos.length} dias`} em relação à escala aceita de ${nomeDoMes(mesA)}.`).waitFor();
      assert.equal(await a.locator('.previa .calendario-dia[data-muda]').count(), 0, 'num mês sem escala aceita, o destaque não pinta o mês inteiro');
      await capturar(a, '04-modelo');

      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesA)}` }).click();
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesA).toLocaleLowerCase('pt-BR')}` }).waitFor();
      const documento = await lerDoArmazem(a, 'documento');
      const [ana, bruno, carla] = ['Ana Lima', 'Bruno Reis', 'Carla Dias'].map((nome) => idDe(documento, nome));
      Object.assign(proposta, { ana, bruno, carla });
      assert.equal((await lerDoArmazem(a, 'aparelho')).eu, ana, 'a escolha fica guardada neste aparelho');
      assert.equal(documento.propostas[mesA].autor, ana);
      assert.ok(documento.aceites[`${mesA}/${ana}`], 'quem monta conta como tendo aceitado');
      assert.deepEqual(abertos.filter((dia) => documento.propostas[mesA].dias[dia] === null), [], 'o modelo põe alguém em cada dia que ainda não acabou');
      assert.equal(documento.modelo.girar, true);
      assert.equal(documento.modelo.ancora, `${mesA}-01`, 'sem modelo gravado, o rodízio começa no dia 1 do mês');

      // Com um dia só por acabar, ele pode ser de quem montou: aí ninguém mais precisa aceitar, e a escala vale na
      // hora, sem GitHub (ui/proposta.js, FAZER VALER SEM GITHUB). Quem está envolvido não muda com a proposta
      // valendo, porque os dias dela viram os da escala aceita: a pergunta tem a mesma resposta antes e depois.
      proposta.soQuemMontou = envolvidos(documento, mesA).every((id) => id === ana);
      if (proposta.soQuemMontou) {
        await a.getByText(`A escala de ${nomeDoMes(mesA)} já vale: todos aceitaram a proposta.`).waitFor();
        const valendo = await lerDoArmazem(a, 'documento');
        assert.equal(valendo.propostas[mesA].estado, 'efetiva', 'só quem montou tem dia: a proposta vale na hora');
        assert.deepEqual(abertos.filter((dia) => valendo.dias[dia]?.p !== ana), [], 'os dias que ainda não acabaram são de Ana na escala aceita');
        return;
      }
      assert.equal(documento.propostas[mesA].estado, 'pendente');
      assert.deepEqual(Object.keys(documento.dias).filter((dia) => dia.startsWith(mesA) && documento.dias[dia].p !== null), [],
        'a proposta não grava na escala aceita: os dias continuam sem ninguém');

      // A tela Mês continua com a escala aceita (ninguém) e diz quem falta aceitar.
      const { faltam } = situacaoDaProposta(documento, mesA, AGORA);
      await a.goto(`${base}#/mes/${mesA}`);
      await a.getByText(fraseDeQuemFalta(faltam.map((id) => documento.pessoas[id].nome.split(' ')[0]), nomeDoMes(mesA))).waitFor();
      const rotulos = await a.locator('.calendario-dia:not([data-fora])').evaluateAll((dias) => dias.map((dia) => dia.getAttribute('aria-label')));
      assert.ok(rotulos.length >= 28 && rotulos.every((rotulo) => rotulo.endsWith(': ninguém')), 'no calendário, os dias do mês continuam sem ninguém');
    });

    await passo('a proposta do mês seguinte continua o rodízio sem regravar o modelo; substituí-la pede confirmação; Mês e Agora dizem quem falta aceitar', async () => {
      const { mesB } = proposta;
      const antes = await lerDoArmazem(a, 'documento');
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

      // Montar de novo um mês que já tem proposta esperando aceite: o aviso vem antes, a confirmação depois, e desistir não grava nada.
      await a.goto(`${base}#/modelo/${mesB}`);
      await a.getByText(`${maiuscula(nomeDoMes(mesB))} já tem uma proposta esperando aceite.`).waitFor();
      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesB)}` }).click();
      const dialogo = a.locator('dialog.dialogo');
      await dialogo.getByRole('heading', { name: `Substituir a proposta de ${nomeDoMes(mesB)}?` }).waitFor();
      await capturar(a, '04b-modelo-substituir');
      await dialogo.getByRole('button', { name: 'Cancelar' }).click();
      await dialogo.waitFor({ state: 'detached' });
      assert.deepEqual(await lerDoArmazem(a, 'documento'), depois, 'desistir não grava nada');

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
      assert.deepEqual(await regioesVivas(a), UMA_REGIAO_VIVA, 'ligar ao GitHub tem uma região viva só');
      assert.equal(await vaoEntre(a, '#conectar-token-ajuda', 'form button[type="submit"]'), 24, 'vazia, a região não afasta o botão do último campo');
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
      assert.deepEqual(await regioesVivasEm(a, 'dialog.folha'), UMA_REGIAO_VIVA, 'com a falha na tela, uma região viva só, sem um alerta dentro dela');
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
      assert.deepEqual(await regioesVivas(b), UMA_REGIAO_VIVA, 'entrar na escala tem uma região viva só');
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
      // O botão sai da tela com o aceite: o foco vai para os dias de Bruno, junto do aviso, e não cai no <body>.
      await esperarFoco(b, 'proposta-meus-dias', 'depois de aceitar');
      const depois = await lerDoArmazem(b, 'documento');
      assert.deepEqual(depois.aceites[`${mesB}/${bruno}`].dias, dias, 'o aceite leva os dias que a tela mostrou');
      assert.deepEqual(situacaoDaProposta(depois, mesB, AGORA).faltam, [carla]);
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
      // O dia tocado foi redesenhado com Carla: o foco vai para os dias de Ana, e não cai no <body>.
      await esperarFoco(a, 'proposta-meus-dias', 'depois de escolher o dia na folha da proposta');
      const depois = await lerDoArmazem(a, 'documento');
      const situacao = situacaoDaProposta(depois, mesB, AGORA);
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
      await esperarFoco(b, 'proposta-meus-dias', 'depois do aceite recusado, com os dias novos na tela');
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
      await esperarFoco(b, 'proposta-meus-dias', 'depois de Carla aceitar');
      assert.deepEqual(situacaoDaProposta(await lerDoArmazem(b, 'documento'), mesB, AGORA).faltam, [bruno], 'falta só Bruno, que teve o dia mudado');

      await usarComo(b, 'Bruno Reis');
      await b.goto(`${base}#/proposta/${mesB}`);
      await b.getByRole('button', { name: `Aceitar a escala de ${nomeDoMes(mesB)}` }).click();
      await b.getByText(`A escala de ${nomeDoMes(mesB)} passou a valer.`).waitFor();
      await b.getByText(`A escala de ${nomeDoMes(mesB)} já vale: todos aceitaram a proposta.`).waitFor();
      // A tela da proposta virou a da escala que vale, sem os dias de Bruno: o foco vai para o título.
      await esperarFoco(b, 'H1', 'depois do aceite que fez a escala valer');
      await capturar(b, '13e-proposta-efetiva');

      // O mês de agora: cada um que ainda falta aceita com o aparelho na mão (no fim do mês, alguém pode não ter dia).
      for (const [id, rotulo] of [[bruno, 'Bruno Reis'], [carla, 'Carla Dias']]) {
        if (!situacaoDaProposta(await lerDoArmazem(b, 'documento'), mesA, AGORA).faltam.includes(id)) continue;
        await usarComo(b, rotulo);
        await b.goto(`${base}#/proposta/${mesA}`);
        await b.getByRole('button', { name: `Aceitar a escala de ${nomeDoMes(mesA)}` }).click();
        await esperarAte(async () => Boolean((await lerDoArmazem(b, 'documento')).aceites[`${mesA}/${id}`]), `o aceite de ${rotulo} ficou guardado`);
      }

      const documento = await lerDoArmazem(b, 'documento');
      const { horaPassagem } = ajustesDe(documento);
      for (const mes of [mesA, mesB]) {
        assert.equal(documento.propostas[mes].estado, 'efetiva', `a proposta de ${mes} vale`);
        for (const dia of diasDoMes(mes).filter((chave) => !diaEncerrado(chave, AGORA, horaPassagem))) {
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
      const esperado = plantaoAgora(documento, AGORA, { horaPassagem: ajustesDe(documento).horaPassagem });
      const nome = documento.pessoas[esperado.pessoa].nome;
      await a.getByRole('heading', { level: 1, name: nome }).waitFor();
      const telefone = documento.pessoas[esperado.pessoa].telefone;
      if (telefone) {
        const href = await a.getByRole('link', { name: 'Mandar mensagem no WhatsApp' }).getAttribute('href');
        assert.equal(href, `https://wa.me/${telefone}`);
      }
      await capturar(a, '06-agora');
    });

    await passo('a folha do dia: no dia de outra pessoa, "Mandar mensagem"; no dia de Ana, escolhida ali mesmo, "Passar" e "Trocar"; o dia que passou é só leitura', async () => {
      const documento = await lerDoArmazem(a, 'documento');
      const { ana, bruno } = proposta;
      const hoje = hojeDe(documento);
      const [diaDeAna] = diasDe(documento, ana, hoje);
      const [diaDeBruno] = diasDe(documento, bruno, hoje);
      Object.assign(pedidos, { diaDeAna, diaDeBruno });
      const folha = a.locator('dialog.folha');

      // O dia de Bruno: a mensagem para ele, sem "!", e a lista de quem fica com o celular não existe mais.
      await tocarNoDia(a, diaDeBruno);
      const mensagem = folha.getByRole('link', { name: 'Mandar mensagem para Bruno' });
      assert.equal(await textoDoLink(mensagem), `Oi, Bruno. Sobre o sobreaviso de ${diaLongo(diaDeBruno)}: `);
      assert.equal(await folha.getByText('Quem fica com o celular').count(), 0, 'a folha não escolhe mais quem fica com o dia');
      assert.equal(await folha.getByRole('button', { name: /Bruno Reis|Carla Dias|Ana Lima/ }).count(), 0, 'nem oferece as pessoas');
      await capturar(a, '07-folha-dia-de-outra-pessoa');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });

      // O dia de Ana: sem saber quem usa o aparelho, a folha pergunta; com Ana, ela se redesenha com as ações do dono do dia.
      await tocarNoDia(a, diaDeAna);
      await folha.getByLabel('Quem usa este aparelho').selectOption({ label: 'Ana Lima' });
      await folha.getByRole('button', { name: 'Passar este dia' }).waitFor();
      await folha.getByRole('button', { name: 'Trocar com outro dia' }).waitFor();
      assert.equal((await lerDoArmazem(a, 'aparelho')).eu, ana, 'a escolha fica guardada neste aparelho');
      await esperarAte(() => a.evaluate(() => document.activeElement?.textContent?.trim() === 'Passar este dia'), 'o foco foi para a primeira ação da folha');
      assert.equal(await folha.getByRole('link', { name: /Mandar mensagem/ }).count(), 0, 'no próprio dia, nada de mensagem para si');
      await capturar(a, '07b-folha-dia-meu');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });

      // O dia que já passou: só leitura.
      const ontem = somarDias(hoje, -1);
      await tocarNoDia(a, ontem);
      await folha.getByText('Este dia já passou, e fica como está na escala.').waitFor();
      assert.equal(await folha.locator('.acoes').count(), 0, 'o dia que passou não tem ação');
      assert.equal(await folha.getByLabel('Quem usa este aparelho').count(), 0);
      await capturar(a, '07c-folha-dia-passado');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });
    });

    await passo('A pede uma troca no mês: o dia que não serve diz por quê, a falha ao guardar deixa o modo ligado, e o pedido abre para ir pelo WhatsApp, sem o convite', async () => {
      const antes = await lerDoArmazem(a, 'documento');
      const { ana, bruno } = proposta;
      const { diaDeAna, diaDeBruno } = pedidos;
      await tocarNoDia(a, diaDeAna);
      await a.locator('dialog.folha').getByRole('button', { name: 'Trocar com outro dia' }).click();
      await a.getByText(`Toque no dia de outra pessoa que vai trocar com ${diaCurto(diaDeAna)}.`).waitFor();
      // Outro dia de Ana não serve: a faixa diz por quê, e o modo continua.
      const outroDeAna = diasDe(antes, ana, diaDeAna)[0];
      await tocarNoDia(a, outroDeAna);
      await a.locator('#troca-motivo').getByText(`${maiuscula(diaCurto(outroDeAna))} também é seu. Toque num dia de outra pessoa.`).waitFor();
      await capturar(a, '08-troca-dia-que-nao-serve');
      assert.equal(canonico((await lerDoArmazem(a, 'documento')).pedidos), canonico(antes.pedidos), 'o dia que não serve não cria pedido');

      // O dia de Bruno, com o aparelho sem espaço: a faixa diz que não guardou, e o modo continua para tocar de novo.
      await falharProximaGravacao(a, 'documento');
      await tocarNoDia(a, diaDeBruno);
      await a.locator('#troca-motivo').getByText('Não foi possível guardar o pedido neste aparelho.').waitFor();
      await a.getByText(`Toque no dia de outra pessoa que vai trocar com ${diaCurto(diaDeAna)}.`).waitFor();
      assert.equal(canonico((await lerDoArmazem(a, 'documento')).pedidos), canonico(antes.pedidos), 'sem espaço, nada é gravado');

      // O dia de Bruno de novo: o pedido é gravado, e a tela dele abre.
      await tocarNoDia(a, diaDeBruno);
      await a.getByRole('heading', { level: 1, name: 'Pedido de troca' }).waitFor();
      const id = idDoPedido(a);
      pedidos.troca = id;
      const depois = await lerDoArmazem(a, 'documento');
      assert.deepEqual(semCarimbo(depois.pedidos[id]), { de: ana, para: bruno, entrega: [diaDeAna], recebe: [diaDeBruno], estado: 'pendente' });
      assert.equal(canonico(depois.dias), canonico(antes.dias), 'pedir não muda a escala aceita');
      assert.equal(await a.locator('nav a[aria-current="page"]').innerText(), 'Mês', 'a rota do pedido acende o destino Mês');
      const mandar = a.getByRole('link', { name: 'Mandar pedido no WhatsApp' });
      const href = await mandar.getAttribute('href');
      assert.equal(href, linkDoWhatsApp(depois.pessoas[bruno].telefone, mensagemDoPedido(depois, id, base)));
      assert.equal(await mandar.getAttribute('target'), '_blank', 'o WhatsApp abre fora do app');
      const texto = await textoDoLink(mandar);
      assert.ok(texto.endsWith(`Abra o pedido para aceitar ou recusar: ${base}#/pedido/${id}`), 'a mensagem leva ao pedido');
      assert.equal(texto.includes('#convite='), false, 'a mensagem nunca leva o convite');
      assert.equal(href.includes(conexao.chave), false, 'nem a chave da escala');
      assert.equal(texto.includes('!'), false, 'nem exclamação');
      await a.getByRole('button', { name: 'Cancelar o pedido' }).waitFor();
      assert.deepEqual(await regioesDaProposta(a), UMA_REGIAO_VIVA, 'a tela do pedido tem uma região viva só');
      await capturar(a, '08b-pedido-de-quem-pediu');
      await esperarAte(async () => (await lerDoArmazem(a, 'sincronia')).pendente === false, 'o pedido subiu', 15_000);
    });

    await passo('B abre o link: a tela pergunta quem usa o aparelho, diz que o pedido é para Bruno, e Bruno aceita; A vê a troca feita', async () => {
      const { ana, bruno } = proposta;
      const { troca: id, diaDeAna, diaDeBruno } = pedidos;
      await b.goto(`${base}#/pedido/${id}`);
      // B ainda não tinha o pedido: a tela sincroniza e o acha.
      await b.getByRole('heading', { level: 1, name: 'Pedido de troca' }).waitFor({ timeout: 15_000 });
      await b.getByLabel('Quem usa este aparelho').selectOption({ label: 'Carla Dias' });
      await b.getByText('Este pedido é para Bruno. Neste aparelho está Carla.').waitFor();
      assert.equal(await b.getByRole('button', { name: /^Aceitar/ }).count(), 0, 'com Carla no aparelho, ninguém aceita por Bruno');
      await capturar(b, '08c-pedido-para-outra-pessoa');
      await b.getByLabel('Quem usa este aparelho').selectOption({ label: 'Bruno Reis' });
      const aceitar = b.getByRole('button', { name: 'Aceitar a troca' });
      await aceitar.waitFor();
      await b.getByRole('button', { name: 'Recusar a troca' }).waitFor();
      await b.locator('#pedido-dias').getByText(maiuscula(diaCurto(diaDeAna))).waitFor();
      await capturar(b, '08d-pedido-para-quem-recebe');

      await aceitar.click();
      await b.getByText('Bruno aceitou, e a escala já mudou.').waitFor();
      // "Aceitar" e "Recusar" saem da tela com a decisão: o foco vai para o título, e não cai no <body>.
      await esperarFoco(b, 'H1', 'depois de aceitar o pedido');
      const docB = await lerDoArmazem(b, 'documento');
      assert.equal(docB.pedidos[id].estado, 'aceito');
      assert.deepEqual([docB.dias[diaDeAna].p, docB.dias[diaDeBruno].p], [bruno, ana], 'os dois dias trocaram');
      const lá = await noGitHub();
      assert.deepEqual([lá.pedidos[id].estado, lá.dias[diaDeAna].p, lá.dias[diaDeBruno].p], ['aceito', bruno, ana], 'o aceite subiu pelo GitHub');
      const avisarAna = b.getByRole('link', { name: 'Avisar Ana no WhatsApp' });
      assert.equal(await avisarAna.getAttribute('href'), linkDoWhatsApp(docB.pessoas[ana].telefone, mensagemDaResposta(docB, id, base)));
      assert.equal(await textoDoLink(avisarAna), `Ana, aceitei a troca: ${diaCurto(diaDeAna)} fica comigo e ${diaCurto(diaDeBruno)} fica com você.`);
      await capturar(b, '08e-pedido-aceito');

      // A vê o resultado na tela do pedido, que se redesenha quando a sincronia o traz.
      await a.goto(`${base}#/pedido/${id}`);
      await esperarAte(async () => {
        await sincronizar(a);
        return (await lerDoArmazem(a, 'documento')).pedidos[id]?.estado === 'aceito';
      }, 'o aceite chegou ao aparelho A', 20_000);
      await a.getByText('Bruno aceitou, e a escala já mudou.').waitFor();
      assert.equal(await a.getByRole('button', { name: 'Cancelar o pedido' }).count(), 0, 'o pedido aceito não se cancela');
      assert.equal(await a.getByRole('link', { name: /^Avisar/ }).count(), 0, 'quem avisa é quem decidiu');
      await capturar(a, '08f-pedido-aceito-visto-por-quem-pediu');
    });

    await passo('"Passar este dia" abre Passar já com o dia; o pedido de passar se cancela, com confirmação, e quem pediu avisa', async () => {
      const documento = await lerDoArmazem(a, 'documento');
      const { ana, bruno } = proposta;
      const hoje = hojeDe(documento);
      const [dia] = diasDe(documento, ana, hoje);
      await tocarNoDia(a, dia);
      await a.locator('dialog.folha').getByRole('button', { name: 'Passar este dia' }).click();
      await a.getByRole('heading', { level: 1, name: 'Passar dias para outra pessoa' }).waitFor();
      assert.deepEqual(await a.locator('#passar-dias li > span:first-child').allInnerTexts(), [maiuscula(diaCurto(dia))], 'os dias vêm escolhidos');
      assert.deepEqual(await a.getByLabel('Passam para').locator('option').allInnerTexts(), ['Bruno Reis', 'Carla Dias'], 'só as outras pessoas, sem "Ninguém"');
      await a.getByLabel('Passam para').selectOption({ label: 'Bruno Reis' });
      await a.getByText(`Bruno fica com 1 dia de Ana: ${diaCurto(dia)}.`).waitFor();
      assert.deepEqual(await regioesVivas(a), UMA_REGIAO_VIVA, 'Passar tem uma região viva só');
      await capturar(a, '08g-passar-com-o-dia');
      await a.getByRole('button', { name: 'Pedir para passar 1 dia' }).click();
      await a.getByRole('heading', { level: 1, name: 'Pedido para passar dias' }).waitFor();
      const id = idDoPedido(a);
      assert.deepEqual(semCarimbo((await lerDoArmazem(a, 'documento')).pedidos[id]), { de: ana, para: bruno, entrega: [dia], recebe: [], estado: 'pendente' });

      await a.getByRole('button', { name: 'Cancelar o pedido' }).click();
      const dialogo = a.locator('dialog.dialogo');
      await dialogo.getByRole('heading', { name: 'Cancelar este pedido?' }).waitFor();
      await capturar(a, '08h-cancelar-pedido');
      await dialogo.getByRole('button', { name: 'Manter o pedido' }).click();
      await dialogo.waitFor({ state: 'detached' });
      assert.equal((await lerDoArmazem(a, 'documento')).pedidos[id].estado, 'pendente', 'desistir não muda nada');
      await a.getByRole('button', { name: 'Cancelar o pedido' }).click();
      await dialogo.getByRole('button', { name: 'Cancelar o pedido' }).click();
      await a.getByText('Ana cancelou o pedido. A escala não mudou.').waitFor();
      await esperarFoco(a, 'H1', 'depois de cancelar o pedido');
      const depois = await lerDoArmazem(a, 'documento');
      assert.equal(depois.pedidos[id].estado, 'cancelado');
      assert.equal(depois.dias[dia].p, ana, 'cancelar não muda a escala');
      const avisarBruno = a.getByRole('link', { name: 'Avisar Bruno no WhatsApp' });
      assert.equal(await textoDoLink(avisarBruno), `Bruno, cancelei o pedido de ${diaCurto(dia)}.`);
      await capturar(a, '08i-pedido-cancelado');

      // A lista: os dois pedidos de Ana, e o acesso a ela em Mês.
      await a.goto(`${base}#/pedidos`);
      const meus = a.locator('section', { has: a.getByRole('heading', { name: 'Pedidos de Ana' }) });
      await meus.waitFor();
      assert.equal(await meus.locator('li').count(), 2);
      await capturar(a, '08j-pedidos');
      await a.goto(`${base}#/mes`);
      await a.getByRole('link', { name: /Pedidos de troca/ }).getByText('Nenhum esperando você').waitFor();

      // Os passos das ausências escolhem quem usa cada aparelho no próprio formulário: os dois voltam a "ninguém",
      // com a mesma escala (chegando no meio deles, a troca mudaria os dias de Bruno).
      await convergir('os dois aparelhos com a troca e os pedidos');
      await usarComo(b, 'Ninguém em especial');
      await usarComo(a, 'Ninguém em especial');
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
      const hoje = hojeDe(docB);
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
      // O atalho do aviso abre Passar já com esses dias (sem pedir nada ainda).
      await b.getByRole('link', { name: 'Pedir para passar esses dias' }).click();
      await b.getByRole('heading', { level: 1, name: 'Passar dias para outra pessoa' }).waitFor();
      assert.deepEqual(await b.locator('#passar-dias li > span:first-child').allInnerTexts(),
        agruparDias(diasDeBruno.slice(0, 2)).map((bloco) => maiuscula(intervaloDeDias(bloco.inicio, bloco.fim))), 'os dias do conflito vêm escolhidos');
      await capturar(b, '12f2-passar-dias-da-ausencia');
      await b.getByRole('link', { name: 'Cancelar' }).click();

      await sincronizar(b);
      await esperarAte(async () => (await lerDoArmazem(b, 'sincronia')).pendente === false, 'as férias subiram ao GitHub', 15_000);
    });

    await passo('ausências, aparelho A: as férias de B chegam, com o ponto e os nomes no dia e na folha do dia', async () => {
      // O mês do primeiro dia das férias: no dia 1 de madrugada, ele é o mês que está acabando, que a tela Mês não abre sozinha.
      await a.goto(`${base}#/mes/${ferias.hoje.slice(0, 7)}`);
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
        ['pedido/constructor', 'Pedido não encontrado', 'Este pedido não foi encontrado'],
        ['pedido/__proto__', 'Pedido não encontrado', 'Este pedido não foi encontrado'],
        ['pedido/com%20espa%C3%A7o', 'Pedido não encontrado', 'Este pedido não foi encontrado'],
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
      for (const rota of ['pessoas/%E0%A4%A', 'ausencias/%E0%A4%A', 'proposta/%E0%A4%A', 'pedido/%E0%A4%A']) {
        await a.goto(`${base}#/${rota}`);
        await a.getByText('Esta página não existe no app').waitFor({ timeout: 5000 });
      }
      assert.deepEqual(problemas.slice(antes).filter((texto) => texto.includes('exceção')), [], 'decodeURIComponent não pode lançar com o endereço');
    });

    await passo(PASSO_DAS_EDICOES_SIMULTANEAS, async () => {
      // A (Ana) pede para passar os dias da semana a Carla enquanto B (Bruno) marca uma ausência num dia dele, mais adiante.
      const documento = await lerDoArmazem(a, 'documento');
      const { ana, bruno, carla } = proposta;
      const hoje = hojeDe(documento);
      const diaDeBruno = diasDe(documento, bruno, somarDias(hoje, 20))[0];
      const pedirEmA = async () => {
        await a.goto(`${base}#/passar`);
        await a.getByLabel('Passam para').selectOption({ label: 'Carla Dias' });
        await a.getByRole('button', { name: /^Pedir para passar \d+ dias?$/ }).click();
        await a.getByRole('heading', { level: 1, name: 'Pedido para passar dias' }).waitFor();
        return idDoPedido(a);
      };
      const marcarEmB = async () => {
        await b.goto(`${base}#/ausencias/nova`);
        await b.getByLabel('Indisponível').check();
        await b.getByLabel('Início').fill(diaDeBruno);
        await b.getByLabel('Fim', { exact: true }).fill(diaDeBruno);
        await b.getByRole('button', { name: 'Salvar ausência' }).click();
        await b.getByRole('heading', { level: 1, name: 'Ausências' }).waitFor();
      };
      const [id] = await Promise.all([pedirEmA(), marcarEmB()]);
      pedidos.paraCarla = id;
      await convergir('os dois aparelhos com o pedido e a ausência');
      const [docA, docB] = [await lerDoArmazem(a, 'documento'), await lerDoArmazem(b, 'documento')];
      assert.deepEqual(semCarimbo(docB.pedidos[id]), { de: ana, para: carla, entrega: docA.pedidos[id].entrega, recebe: [], estado: 'pendente' }, 'o pedido de A chegou a B');
      assert.ok(Object.values(docA.ausencias).some((x) => x.pessoa === bruno && x.inicio === diaDeBruno && !x.removida), 'a ausência de B chegou a A');
      assert.equal(canonico(docA.dias), canonico(documento.dias), 'nem o pedido nem a ausência mudam a escala aceita');
    });

    await passo('um pedido criado sem rede espera para subir, e B o vê "ainda não chegou" até ele subir; depois, em "Esperando você"', async () => {
      const documento = await lerDoArmazem(a, 'documento');
      const { ana } = proposta;
      const hoje = hojeDe(documento);
      // Um dia de Ana fora do pedido para Carla, que ocupa a semana.
      const dia = diasDe(documento, ana, somarDias(hoje, 7))[0];
      await contextoA.setOffline(true);
      await tocarNoDia(a, dia);
      await a.locator('dialog.folha').getByRole('button', { name: 'Passar este dia' }).click();
      await a.getByLabel('Passam para').selectOption({ label: 'Bruno Reis' });
      await a.getByRole('button', { name: 'Pedir para passar 1 dia' }).click();
      await a.getByRole('heading', { level: 1, name: 'Pedido para passar dias' }).waitFor();
      const id = idDoPedido(a);
      pedidos.semRede = { id, dia };
      await a.getByText('Este pedido ainda não subiu: Bruno só o vê depois da próxima sincronia').waitFor();
      assert.equal((await lerDoArmazem(a, 'sincronia')).pendente, true, 'o pedido espera para subir');
      assert.equal((await noGitHub()).pedidos[id], undefined, 'e o GitHub ainda não o tem');
      await capturar(a, '14a-pedido-sem-rede');

      // B abre o link: a tela procura, e o pedido ainda não chegou.
      await b.goto(`${base}#/pedido/${id}`);
      await b.getByText('Este pedido ainda não chegou a este aparelho.').waitFor({ timeout: 15_000 });
      await b.getByText('Ele aparece quando quem fez o pedido sincronizar; peça para essa pessoa abrir o app.').waitFor();
      await capturar(b, '14b-pedido-ainda-nao-chegou');

      // A volta à rede: o pedido sobe e, sincronizando, chega a B.
      await contextoA.setOffline(false);
      await a.evaluate(() => window.dispatchEvent(new Event('online')));
      await esperarAte(async () => (await lerDoArmazem(a, 'sincronia')).pendente === false, 'o pedido subiu', 15_000);
      await b.locator('main').getByRole('button', { name: 'Sincronizar agora' }).click();
      await b.getByRole('button', { name: 'Aceitar o pedido' }).waitFor({ timeout: 15_000 });
      await b.goto(base);
      const esperando = b.locator('section', { has: b.getByRole('heading', { name: 'Esperando você' }) });
      await esperando.getByRole('link', { name: new RegExp(`^Ana passa ${diaCurto(dia)} para você`) }).waitFor();
      await capturar(b, '14c-agora-esperando-voce');
      await esperando.getByRole('link', { name: new RegExp(`^Ana passa ${diaCurto(dia)} para você`) }).click();
      await b.getByRole('heading', { level: 1, name: 'Pedido para passar dias' }).waitFor();
      assert.equal(idDoPedido(b), id, '"Esperando você" leva ao pedido');
    });

    await passo('uma decisão sem rede não muda nada e diz isso; com rede, Bruno recusa e avisa Ana', async () => {
      const { ana } = proposta;
      const { id, dia } = pedidos.semRede;
      const antes = await lerDoArmazem(b, 'documento');
      await contextoB.setOffline(true);
      await b.getByRole('button', { name: 'Aceitar o pedido' }).click();
      await b.locator('#pedido-avisos').getByText('Não deu para confirmar sem conexão. Tente de novo com rede.').waitFor();
      await esperarFoco(b, 'H1', 'depois da decisão recusada');
      const depois = await lerDoArmazem(b, 'documento');
      assert.equal(depois.pedidos[id].estado, 'pendente', 'o pedido continua esperando');
      assert.equal(canonico(depois.dias), canonico(antes.dias), 'e a escala não muda');
      assert.equal((await noGitHub()).pedidos[id].estado, 'pendente', 'nem no GitHub');
      assert.equal(await b.getByRole('button', { name: 'Aceitar o pedido' }).isEnabled(), true, 'o botão volta, para tentar de novo');
      await capturar(b, '14d-decisao-sem-rede');

      await contextoB.setOffline(false);
      await b.evaluate(() => window.dispatchEvent(new Event('online')));
      await b.getByRole('button', { name: 'Recusar o pedido' }).click();
      await b.getByText('Bruno recusou o pedido. A escala não mudou.').waitFor();
      await esperarFoco(b, 'H1', 'depois de recusar o pedido');
      const docB = await lerDoArmazem(b, 'documento');
      assert.equal(docB.pedidos[id].estado, 'recusado');
      assert.equal(docB.dias[dia].p, ana, 'recusar não muda a escala');
      assert.equal(await textoDoLink(b.getByRole('link', { name: 'Avisar Ana no WhatsApp' })), `Ana, recusei o pedido de ${diaCurto(dia)}.`);
      await capturar(b, '14e-pedido-recusado');
      await convergir('A recebeu a recusa');
    });

    await passo('o pedido que não pode ser aceito não oferece "Aceitar" e diz por quê, e para quem pediu "Mandar pedido" deixa de ser o primário; Ana o cancela, e a recusa de B com a cópia velha traz a nova sem sincronia à mão', async () => {
      const { ana, bruno } = proposta;
      const documento = await lerDoArmazem(a, 'documento');
      // Um dia de Ana fora dos pedidos de antes (a semana do pedido para Carla e o dia do pedido sem rede).
      const dia = diasDe(documento, ana, somarDias(hojeDe(documento), 14))[0];
      await tocarNoDia(a, dia);
      await a.locator('dialog.folha').getByRole('button', { name: 'Passar este dia' }).click();
      await a.getByLabel('Passam para').selectOption({ label: 'Bruno Reis' });
      await a.getByRole('button', { name: 'Pedir para passar 1 dia' }).click();
      await a.getByRole('heading', { level: 1, name: 'Pedido para passar dias' }).waitFor();
      const id = idDoPedido(a);
      await esperarAte(async () => (await lerDoArmazem(a, 'sincronia')).pendente === false, 'o pedido subiu', 15_000);

      // Bruno marca que está indisponível no dia: a rodada que sobe a ausência traz o pedido para B.
      await b.goto(`${base}#/ausencias/nova`);
      await b.getByLabel('Indisponível').check();
      await b.getByLabel('Início').fill(dia);
      await b.getByLabel('Fim', { exact: true }).fill(dia);
      await b.getByRole('button', { name: 'Salvar ausência' }).click();
      await b.getByRole('heading', { level: 1, name: 'Ausências' }).waitFor();
      await esperarAte(async () => Boolean((await lerDoArmazem(b, 'documento')).pedidos[id]) && (await lerDoArmazem(b, 'sincronia')).pendente === false,
        'a ausência subiu, e o pedido chegou a B', 15_000);

      // Para Bruno, o pedido não pode ser aceito: a tela diz por quê, falando com ele, e só oferece recusar.
      await b.goto(`${base}#/pedido/${id}`);
      await b.getByText('Este pedido ainda não pode ser aceito.').waitFor();
      await b.getByText(`Você marcou que está indisponível em ${diaCurto(dia)}. Cancele a ausência ou recuse o pedido.`).waitFor();
      assert.equal(await b.getByRole('button', { name: /^Aceitar/ }).count(), 0, 'com motivo, o pedido não oferece "Aceitar"');
      await b.getByRole('button', { name: 'Recusar o pedido' }).waitFor();
      await capturar(b, '14f-pedido-com-motivo');

      // Para Ana, o motivo na voz de quem lê o pedido dela; mandar o pedido continua, mas não é mais a ação da tela.
      await esperarAte(async () => {
        await sincronizar(a);
        return Object.values((await lerDoArmazem(a, 'documento')).ausencias).some((x) => x.pessoa === bruno && x.inicio === dia && !x.removida);
      }, 'a ausência de Bruno chegou ao aparelho A', 20_000);
      await a.getByText(`Bruno Reis marcou que está indisponível em ${diaCurto(dia)}.`).waitFor();
      assert.match(await a.getByRole('link', { name: 'Mandar pedido no WhatsApp' }).getAttribute('class'), /\bbotao-secundario\b/,
        'com motivo, mandar o pedido não é o primário');
      assert.equal(await a.locator('main .botao-primario').count(), 0, 'e a tela não tem outro primário');
      await capturar(a, '14g-pedido-com-motivo-de-quem-pediu');

      // Ana cancela. B não sincroniza: a cópia dele ainda tem o pedido esperando resposta.
      await a.getByRole('button', { name: 'Cancelar o pedido' }).click();
      await a.locator('dialog.dialogo').getByRole('button', { name: 'Cancelar o pedido' }).click();
      await a.getByText('Ana cancelou o pedido. A escala não mudou.').waitFor();
      assert.equal((await noGitHub()).pedidos[id].estado, 'cancelado', 'o cancelamento subiu');
      assert.equal((await lerDoArmazem(b, 'documento')).pedidos[id].estado, 'pendente', 'a cópia de B ainda é a de antes');

      // Bruno recusa com a cópia velha: a decisão lê o GitHub, o domínio recusa, e a tela pede a sincronia que traz
      // a cópia nova. B passa a ver o pedido cancelado sem ninguém sincronizar à mão.
      await b.getByRole('button', { name: 'Recusar o pedido' }).click();
      await b.locator('#pedido-avisos').getByText('Este pedido já foi cancelado.').waitFor();
      await esperarAte(async () => (await lerDoArmazem(b, 'documento')).pedidos[id].estado === 'cancelado',
        'a cópia de B alcançou o GitHub depois da recusa', 15_000);
      await b.getByText('Ana cancelou o pedido. A escala não mudou.').waitFor();
      assert.equal(await b.getByRole('button', { name: 'Recusar o pedido' }).count(), 0, 'o pedido cancelado não oferece mais nada');
      assert.equal(canonico((await lerDoArmazem(b, 'documento')).dias), canonico((await noGitHub()).dias), 'e a escala de B é a do GitHub');
      await capturar(b, '14h-recusa-com-copia-velha');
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

    await passo('o modelo diz quem fica no lugar de quem está de férias; a folha da proposta desabilita quem está ausente; Ana fica com um dia vazio, e a proposta que ficou para trás se refaz e mostra o choque', async () => {
      const { ana, bruno } = proposta;
      // O mês depois do seguinte: sem escala aceita, e as férias de Ana numa semana inteira dele (ela tem dia em toda semana).
      const mesC = mesSeguinte(proposta.mesB);
      proposta.mesC = mesC;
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

      // A escala aceita do mês muda por fora da proposta: Ana fica com um dia vazio (uma decisão), que a proposta dá a outra
      // pessoa. A folha do dia diz o que a proposta põe nele, e a proposta fica para trás.
      const naPropostaDeC = (await lerDoArmazem(a, 'documento')).propostas[mesC].dias;
      const dia = diasDoMes(mesC).find((chave) => chave > fim && naPropostaDeC[chave] !== null && naPropostaDeC[chave] !== ana);
      const naProposta = naPropostaDeC[dia];
      await tocarNoDia(a, dia);
      const folhaDoDia = a.locator('dialog.folha');
      await folhaDoDia.getByText(`Na proposta de ${nomeDoMes(mesC)}, que espera aceite: ${documento.pessoas[naProposta].nome}.`).waitFor();
      assert.deepEqual(await regioesVivasEm(a, 'dialog.folha'), UMA_REGIAO_VIVA, 'a folha tem uma região viva só, para a falha da decisão');
      await capturar(a, '15b2-folha-dia-vazio');
      await folhaDoDia.getByRole('button', { name: 'Ficar com este dia' }).click();
      await folhaDoDia.waitFor({ state: 'detached' });
      await a.getByText(`Você ficou com ${diaCurto(dia)}.`).waitFor();
      // A decisão redesenhou o mês, e o dia que abriu a folha não existe mais: o foco vai para o título.
      await esperarFoco(a, 'H1', 'depois de ficar com o dia');
      assert.equal((await lerDoArmazem(a, 'documento')).dias[dia]?.p, ana, 'Ana ficou com o dia na escala aceita');
      assert.equal((await noGitHub()).dias[dia]?.p, ana, 'a decisão subiu pelo GitHub');
      // Mês não manda ninguém aceitar a proposta que ficou para trás: ela precisa ser refeita antes.
      await a.getByText(`A proposta de ${nomeDoMes(mesC)} precisa ser refeita para valer.`).waitFor();
      assert.equal(await a.getByText(/^Falta .* aceitar/).count(), 0, 'nem diz quem falta aceitar');
      await a.goto(`${base}#/proposta/${mesC}`);
      await a.getByText(`A escala de ${nomeDoMes(mesC)} mudou depois desta proposta.`).waitFor();
      assert.equal(await a.locator('button.calendario-dia').count(), 0, 'a proposta desatualizada não se edita');
      // Em destaque só o dia que muda de pessoa: os dias vazios na escala aceita que a proposta preenche não tiram o dia de ninguém.
      assert.deepEqual(await a.locator('.calendario-dia[data-muda] .sr-only').allInnerTexts(),
        [`${rotuloDoDia(dia)}: ${documento.pessoas[naProposta].nome}. Na escala aceita: Ana Lima`]);
      // Ela não vale até ser refeita: "Refazer a proposta" é o primário, o único da tela, e ninguém pede o aceite dela.
      assert.match(await a.getByRole('button', { name: 'Refazer a proposta' }).getAttribute('class'), /\bbotao-primario\b/, 'refazer é o primário');
      assert.equal(await a.locator('main .botao-primario').count(), 1, 'e o único primário da tela');
      assert.equal(await a.getByRole('link', { name: /^Pedir aceite/ }).count(), 0, 'a desatualizada não pede aceite');
      await a.getByText('Refaça a proposta antes de pedir o aceite: até lá, ela não vale.').waitFor();
      await capturar(a, '15c-proposta-desatualizada');

      // Para Bruno, que falta aceitar: no lugar de "Aceitar", o motivo, e "Refazer a proposta" é o primário.
      await esperarAte(async () => {
        await sincronizar(b);
        return (await lerDoArmazem(b, 'documento')).dias[dia]?.p === ana;
      }, 'a escala nova chegou ao aparelho B', 20_000);
      await b.goto(`${base}#/proposta/${mesC}`);
      await b.getByText(`A escala de ${nomeDoMes(mesC)} mudou depois desta proposta.`).waitFor();
      await b.getByText('Refaça a proposta antes de aceitar: até lá, ela não vale.').waitFor();
      assert.equal(await b.getByRole('button', { name: /^Aceitar a escala/ }).count(), 0, 'a desatualizada não se aceita');
      assert.match(await b.getByRole('button', { name: 'Refazer a proposta' }).getAttribute('class'), /\bbotao-primario\b/, 'refazer é o primário');
      assert.equal(await b.locator('main .botao-primario').count(), 1, 'e o único primário da tela');
      await capturar(b, '15c2-proposta-desatualizada-de-quem-falta');

      await a.getByRole('button', { name: 'Refazer a proposta' }).click();
      const regiao = a.locator('#proposta-avisos');
      await regiao.getByText('Proposta refeita com a escala aceita de agora.').waitFor();
      // O botão saiu da tela com a proposta em dia: o foco vai para os dias de Ana, junto do resultado.
      await esperarFoco(a, 'proposta-meus-dias', 'depois de refazer');
      const primeiro = (nome) => nome.split(' ')[0];
      await regiao.getByText(`${maiuscula(diaCurto(dia))} fica com Ana, como na escala aceita (a proposta tinha ${primeiro(documento.pessoas[naProposta].nome)}).`).waitFor();
      assert.deepEqual(await regioesDaProposta(a), UMA_REGIAO_VIVA, 'com o resultado na tela, ainda é uma região viva só');
      await capturar(a, '15d-proposta-refeita');
      const refeita = await lerDoArmazem(a, 'documento');
      assert.equal(refeita.propostas[mesC].dias[dia], ana, 'o dia mudado nos dois lados fica com a escala aceita');
      assert.equal(situacaoDaProposta(refeita, mesC, AGORA).desatualizada, false, 'refeita, a proposta volta a estar em dia');
      assert.equal(await a.locator('.calendario-dia[data-muda]').count(), 0, 'refeita, nenhum dia muda de pessoa');
      await a.getByRole('link', { name: 'Pedir aceite a Bruno' }).waitFor();
    });

    await passo('descartar a proposta pede confirmação, e desistir não grava nada; descartada, ela não muda a escala aceita, no aparelho e no GitHub', async () => {
      const { mesC } = proposta;
      // O que a decisão vai ler: a proposta refeita já subiu.
      await esperarAte(async () => (await lerDoArmazem(a, 'sincronia')).pendente === false, 'a proposta refeita subiu', 15_000);
      const antes = await lerDoArmazem(a, 'documento');
      assert.equal(antes.propostas[mesC].estado, 'pendente');
      const descartar = a.getByRole('button', { name: 'Descartar a proposta' });
      await descartar.click();
      const dialogo = a.locator('dialog.dialogo');
      await dialogo.getByRole('heading', { name: `Descartar a proposta de ${nomeDoMes(mesC)}?` }).waitFor();
      await capturar(a, '15e-descartar-proposta');
      await dialogo.getByRole('button', { name: 'Cancelar' }).click();
      await dialogo.waitFor({ state: 'detached' });
      assert.deepEqual(await lerDoArmazem(a, 'documento'), antes, 'desistir não grava nada');
      assert.equal((await noGitHub()).propostas[mesC].estado, 'pendente', 'nem no GitHub');

      await descartar.click();
      await dialogo.getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.getByText(`A proposta de ${nomeDoMes(mesC)} foi descartada. Para mudar ${nomeDoMes(mesC)}, monte outra proposta.`).waitFor();
      // A tela virou a da proposta descartada, sem o botão tocado: o foco vai para o título.
      await esperarFoco(a, 'H1', 'depois de descartar');
      for (const [onde, documento] of [['no aparelho', await lerDoArmazem(a, 'documento')], ['no GitHub', await noGitHub()]]) {
        assert.equal(documento.propostas[mesC].estado, 'descartada', `a proposta foi descartada ${onde}`);
        assert.deepEqual(documento.propostas[mesC].dias, antes.propostas[mesC].dias, `com os mesmos dias ${onde}`);
        assert.equal(canonico(documento.dias), canonico(antes.dias), `e a escala aceita não mudou ${onde}`);
      }
      await capturar(a, '15f-proposta-descartada');
    });

    await passo('tirar do revezamento é uma decisão: os dias de Carla que ainda vêm ficam sem ninguém, no aparelho e no GitHub', async () => {
      const { carla } = proposta;
      const antes = await lerDoArmazem(a, 'documento');
      const futuros = Object.keys(antes.dias).filter((dia) => antes.dias[dia].p === carla && !diaEncerrado(dia, AGORA, ajustesDe(antes).horaPassagem));
      assert.ok(futuros.length > 1, 'Carla tem dias pela frente');
      await a.goto(`${base}#/pessoas/${carla}`);
      await a.getByRole('button', { name: 'Tirar do revezamento' }).click();
      const dialogo = a.locator('dialog.dialogo');
      await dialogo.getByText(`Os ${futuros.length} dias de Carla que ainda não passaram ficam sem ninguém, para outra pessoa assumir.`).waitFor();
      await capturar(a, '16-tirar-do-revezamento');
      await dialogo.getByRole('button', { name: 'Tirar do revezamento' }).click();
      await a.getByRole('heading', { level: 1, name: 'Pessoas' }).waitFor();
      await a.getByText('Carla Dias saiu do revezamento.').waitFor();
      assert.equal(await a.locator('li.linha-pessoa', { hasText: 'Carla Dias' }).count(), 0, 'Carla sai da lista');
      for (const [onde, documento] of [['no aparelho', await lerDoArmazem(a, 'documento')], ['no GitHub', await noGitHub()]]) {
        assert.equal(documento.pessoas[carla].removida, true, `Carla saiu ${onde}`);
        assert.deepEqual(futuros.filter((dia) => documento.dias[dia].p !== null), [], `os dias dela que ainda vêm ficaram sem ninguém ${onde}`);
      }
    });

    // ---- sem GitHub: o aparelho C, de uma pessoa só
    const { contexto: contextoC, pagina: c } = await abrirAparelho(navegador, base, problemas, { nome: 'C' });
    await passo('sem GitHub, com um só envolvido, a escala que ele monta passa a valer na hora; a proposta pronta que ainda não vale passa a valer por "Fazer a escala valer", e o foco vai para o título', async () => {
      const { mesA, mesB } = proposta;
      await c.goto(`${base}#/pessoas/nova`);
      await c.getByLabel('Nome').fill('Dora Melo');
      await c.getByRole('button', { name: 'Salvar pessoa' }).click();
      await c.getByRole('heading', { name: 'Pessoas' }).waitFor();

      // Dora monta o mês sozinha: ninguém mais tem dia nele, e a escala vale sem esperar ninguém.
      await c.goto(`${base}#/modelo/${mesA}`);
      await c.getByLabel('Quem usa este aparelho').selectOption({ label: 'Dora Melo' });
      await c.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesA)}` }).click();
      await c.getByText(`A escala de ${nomeDoMes(mesA)} já vale: todos aceitaram a proposta.`).waitFor();
      const valendo = await lerDoArmazem(c, 'documento');
      const dora = idDe(valendo, 'Dora Melo');
      const { horaPassagem } = ajustesDe(valendo);
      assert.equal(valendo.propostas[mesA].estado, 'efetiva', 'um só envolvido: a proposta vale na hora');
      assert.deepEqual(diasDoMes(mesA).filter((dia) => !diaEncerrado(dia, AGORA, horaPassagem) && valendo.dias[dia]?.p !== dora), [],
        'os dias que ainda não acabaram são de Dora na escala aceita');
      await capturar(c, '17a-sem-github-vale-na-hora');

      // A proposta pronta que ainda não vale: sem GitHub, ela fica assim quando a decisão que a faria valer não
      // aconteceu (o app fechou entre a edição e a decisão, ou a ausência que era o último conflito foi cancelada
      // em outra tela). O estado entra direto no armazém, feito por salvarProposta, e a tela é que a faz valer.
      const comProposta = salvarProposta(valendo, mesB, Object.fromEntries(diasDoMes(mesB).map((dia) => [dia, dora])), dora, AGORA,
        proximoCarimbo(maiorCarimbo(valendo), AGORA.getTime(), 'e2e'));
      assert.equal(situacaoDaProposta(comProposta, mesB, AGORA).pronta, true, 'o estado plantado é o de uma proposta pronta');
      await gravarNoArmazem(c, 'documento', comProposta);
      await c.reload();
      await c.goto(`${base}#/`);
      await c.getByText(`Todos aceitaram a escala de ${nomeDoMes(mesB)}. Abra a proposta para ela passar a valer.`).waitFor();
      await c.getByRole('link', { name: `Ver a proposta de ${nomeDoMes(mesB)}` }).click();
      const fazerValer = c.getByRole('button', { name: `Fazer a escala de ${nomeDoMes(mesB)} valer` });
      await fazerValer.waitFor();
      assert.match(await fazerValer.getAttribute('class'), /\bbotao-primario\b/, 'fazer valer é o primário');
      await capturar(c, '17b-sem-github-pronta');
      await fazerValer.click();
      await c.getByText(`A escala de ${nomeDoMes(mesB)} passou a valer.`).waitFor();
      await c.getByText(`A escala de ${nomeDoMes(mesB)} já vale: todos aceitaram a proposta.`).waitFor();
      // O botão saiu da tela com a proposta: o foco vai para o título.
      await esperarFoco(c, 'H1', 'depois de fazer a escala valer');
      const depois = await lerDoArmazem(c, 'documento');
      assert.equal(depois.propostas[mesB].estado, 'efetiva');
      assert.deepEqual(diasDoMes(mesB).filter((dia) => depois.dias[dia]?.p !== dora), [], 'o mês inteiro é de Dora na escala aceita');
      await capturar(c, '17c-sem-github-valeu');
    });

    await passo('nenhuma exceção, nenhum erro de console, nenhuma violação de CSP; o único 409 é o das edições simultâneas; o relógio continuou parado', async () => {
      // Esperados: a falha de gravação que os passos provocam de propósito, os erros de rede
      // do modo sem rede, o 404 da primeira leitura do arquivo da escala, que ainda não
      // existe quando se liga ao GitHub (o app trata como "escala nova"), e o 401 do token
      // errado. O resto é defeito.
      const esperado = (texto) => /ERR_INTERNET_DISCONNECTED|Failed to fetch|net::ERR/.test(texto)
        || /status of 404 .*\/api-falsa\/repos\/[^/]+\/[^/]+\/contents\/escala\.json\)$/.test(texto)
        || /status of 401 .*\/api-falsa\/repos\/[^/]+\/[^/]+\)$/.test(texto)
        || /e2e: sem espaço no armazém/.test(texto);
      // O 409 é o compare-and-swap: duas rodadas gravam o arquivo ao mesmo tempo, e a que o leva lê de novo e
      // grava. No fluxo, isso só acontece nas edições simultâneas, e uma vez no máximo; em outro passo, ou mais
      // de uma vez, é uma rodada que não devia estar no ar. O registro do GitHub falso é a fonte, e cada 409
      // dele aparece uma vez no console.
      const conflito = (texto) => /status of 409 .*\/api-falsa\/repos\/[^/]+\/[^/]+\/contents\/escala\.json\)$/.test(texto);
      const reais = problemas.filter((texto) => !esperado(texto) && !conflito(texto));
      assert.deepEqual(reais, []);
      const conflitos = github.pedidos.filter((pedido) => pedido.status === 409).length;
      assert.ok(conflitos <= 1, `no máximo um 409, e houve ${conflitos}`);
      assert.deepEqual(Object.fromEntries(CONFLITOS_POR_PASSO), conflitos ? { [PASSO_DAS_EDICOES_SIMULTANEAS]: conflitos } : {},
        'o 409 só nas edições simultâneas');
      assert.equal(problemas.filter(conflito).length, conflitos, 'cada 409 do console é um 409 que o GitHub falso deu');
      // setFixedTime, e não install: em nenhum aparelho a data andou durante o fluxo.
      for (const [aparelho, pagina] of PAGINAS) {
        assert.equal(await pagina.evaluate(() => Date.now()), AGORA.getTime(), `o relógio do aparelho ${aparelho} continua no AGORA`);
      }
    });

    await contextoC.close();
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

