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
 *      plantão e a do próximo no construtor justo (escolhendo quem usa o
 *      aparelho ali mesmo), que abre com a sugestão do domínio, e os dias
 *      continuam sem ninguém na escala aceita; o segundo mês, aberto pelo
 *      apelido #/modelo, avisa que o anterior ainda espera aceite; a proposta
 *      mostra o painel do saldo do construtor, só de leitura, igual a
 *      balancoDoMes; Mês e Agora dizem quem falta aceitar; "Montar a escala de
 *      novo", na proposta, leva ao construtor, que começa por ela, e
 *      substituí-la pede confirmação;
 *   3. ligar ao GitHub: no arquivo só há cifra; o formulário e o de trocar o
 *      token têm uma região viva só, sem alerta dentro; "Pedir aceite" abre o
 *      WhatsApp de Bruno com o endereço da proposta e sem o convite, e diz
 *      que Carla não tem WhatsApp;
 *   4. o convite leva a escala ao aparelho B; B aceita como Bruno, com os
 *      dias que a tela mostrou, e passa o aparelho a Carla; A edita um dia de
 *      Bruno pela folha comum do construtor (sem "Soltar este dia"), e só o
 *      aceite dele cai; Carla aceita com a tela de antes da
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
 *   5c. o construtor deixa de fora quem está de férias; a proposta marca a
 *      ausência com o ponto e a frase da legenda do construtor, e a folha
 *      dela mostra quem está ausente desabilitado, com o motivo, e "Ausentes
 *      neste dia";
 *      Ana fica com um dia vazio (por decisão, e a folha diz o que a proposta
 *      põe nele), e a proposta fica para trás: ela não se aceita nem pede
 *      aceite, e "Refazer a proposta" é o primário; ela se refaz e mostra o
 *      choque; descartar pede confirmação, desistir não grava nada, e a
 *      descartada não muda a escala aceita;
 *   5g. o construtor justo, num mês sem nada (aparelho A, com B ao lado):
 *      #/modelo e #/montar abrem a mesma tela, e o seletor oferece 12 meses e
 *      troca o mês com o foco nele, cada mês com o seu rascunho; tocar num dia
 *      o fixa (o alfinete, o rótulo, o aviso e o foco, também com "Ninguém");
 *      Sugerir de novo mantém os fixos e refaz o resto igual ao domínio;
 *      soltar um dia e soltar todos; o painel bate com balancoDoMes e
 *      fraseDoSaldo, a cada escolha, e a faixa diz quem fica à frente; uma
 *      ausência marcada no aparelho B depois do rascunho faz o Propor recusar,
 *      com a frase do plano e sem gravar; sem espaço no aparelho, o Propor diz
 *      que não guardou, sem gravar nem avisar, e o foco volta ao botão; com
 *      espaço, grava, avisa e leva à proposta, e montar de novo começa por ela;
 *      o rascunho sobrevive a outra tela, com os fixos (o alfinete ao lado do
 *      número, sem cobrir nada) e as pessoas, e a versão nova da proposta que
 *      chega do aparelho B não o troca: a faixa diz só que há uma proposta
 *      esperando aceite; "Cancelar" o descarta, e montar de novo começa do
 *      zero, pela versão nova;
 *   5i. a proposta, só de leitura no painel: num mês proposto pela sugestão,
 *      escolher na folha quem já está no dia não grava, não avisa e não deixa
 *      nada para subir; os dias de Carla vão para Ana um a um pela folha
 *      comum, o painel acompanha balancoDoMes, e a faixa diz quem fica à
 *      frente sem falar de dias fixos nem de sugerir (e sem região viva a
 *      mais); "Montar a escala de novo" leva ao construtor com os mesmos dias,
 *      sem fixo, e o mesmo saldo; com um rascunho velho na memória (um dia
 *      fixo, e a proposta mudada depois), o construtor o mostra com a faixa e
 *      "Começar pela proposta", que recomeça pela proposta de agora, sem
 *      alfinete, com o foco no título; num mês que o construtor não monta (o
 *      que já passou, ou depois dos doze), a proposta vazia não oferece
 *      montar a escala;
 *   5d. tirar do revezamento é uma decisão: os dias que ainda vêm ficam sem
 *      ninguém, no aparelho e no GitHub; a proposta que ainda tem dias de quem
 *      saiu se refaz pela sugestão justa, e a frase diz quem fica com eles;
 *      uma troca aceita no aparelho B depois do rascunho de A faz o Propor de
 *      A recusar os dois dias, com a frase do plano e sem gravar; depois de
 *      "Sugerir de novo", o Propor grava, e a troca continua na proposta;
 *   5e. feriados (a escala já está de pé, e os aparelhos A e B sincronizam):
 *      Ajustes lista os feriados do ano de agora como o domínio os calcula,
 *      com o nome acessível de cada botão único (o Carnaval tem dois dias) e o
 *      seletor do ano; desligar um embutido do mês de agora (ou, sem nenhum, o
 *      próximo do ano) mostra o selo, o aviso e o foco, e tira o sublinhado do
 *      dia em Mês e a linha da folha do dia; a falha ao guardar diz isso, e
 *      ligar traz tudo de volta; marcar um feriado erra campo a campo, deixa a
 *      falha ao guardar na folha e, salvo, aparece como "Marcado por vocês",
 *      sublinhado em Mês, com o rótulo e a linha na folha do dia; o aparelho B
 *      vê o marcado depois da sincronia; remover leva o foco ao que vem depois
 *      (ou a "Marcar feriado", quando era o último) e B vê a remoção. A falha ao
 *      guardar chega como a de verdade (depois de um quadro, quando o navegador
 *      já tirou o foco do botão desabilitado): o foco volta ao botão, na linha
 *      e na folha, e a lista fica no ano de antes. A hora e o começo da semana
 *      digitados em Ajustes e não salvos sobrevivem ao redesenho de um feriado
 *      ligado ou desligado, e o que se salvou deixa de ser rascunho. O que se
 *      espera sai do AGORA e do domínio, nunca de datas escritas: cada relógio
 *      muda o ano, e com ele a Páscoa;
 *   5h. as frases de Pessoas (a ordem desempata a sugestão) e de Ajustes ("A
 *      semana começa" muda só o desenho); "Salvar ajustes da escala" sem
 *      espaço diz que não guardou, sem prometer salvo, nada muda, e o foco
 *      volta ao botão; salvo, o foco fica no botão novo;
 *   5f. sem GitHub, no aparelho C: com um só envolvido, a escala que ele
 *      monta passa a valer na hora; a proposta pronta que ainda não vale
 *      passa a valer por "Fazer a escala valer"; a proposta vazia do mês que
 *      já passou diz por quê e leva ao mês, sem montar; o rascunho que C monta na
 *      escala dele fica para trás quando ele entra pelo convite na de A e B;
 *   6. o link do widget (aparelho Android) e o app abrindo sem rede;
 *   6b. pessoas em duas equipes (a Eletrônica passa às 08:00, a Predial às
 *      18:00): Ana entra na Predial por "Adicionar de outra equipe", com o
 *      mesmo id e a marca nas duas escalas, gravadas e sincronizadas antes do
 *      aviso; com Ana de plantão na Predial em D (dado pelo aparelho B, pela
 *      Escala livre, com a folha do dia aberta em A), "Ficar com este dia" na
 *      Eletrônica é recusado em D, pela decisão, e em D+1, pela folha, com a
 *      frase do cruzamento, e vale em D+2; o aparelho C, que não lê a
 *      Predial, não dá dia a Ana (a folha e a escolha da Escala livre pedem a
 *      consulta) e trava o mês no construtor, com a frase junto dos botões e
 *      no painel do saldo; o plantão que cruza, gravado por outro aparelho,
 *      aparece na faixa de conflito em Mês e uma vez em Agora, em A e em B, e
 *      não em C; um aparelho que entra por um convite com a Escala livre
 *      publica o mês sem aceite (a proposta pendente é descartada) e, na
 *      edição do mês, não pinta o dia que já passou, e o toque no dia que
 *      já é da pessoa do pincel o deixa sem ninguém; sem a Escala livre, nada
 *      disso aparece; vincular dois cadastros feitos à mão grava a marca dos
 *      dois lados, e desfazer, com confirmação, desliga as duas;
 *   6c. a licença (o convite emitido): o convite dá à Predial, equipe extra,
 *      Participa com a Escala livre, num registro de acesso que sobe antes do
 *      convidado entrar; "Mudar acesso" põe a Eletrônica em consulta, tira a
 *      Escala livre da Predial e o Modo administrador das duas, e o aparelho
 *      do convidado segue na sincronia dele, com o modo administrador
 *      desligado; o item aberto da lista continua aberto quando a sincronia
 *      redesenha a lista;
 *   6d. a descrição do convite: digitá-la não troca o convite, ela não vai no
 *      link nem às claras para o GitHub, sobe cifrada nas duas escalas, e o
 *      campo fica vazio para o convite seguinte; fechado, o item mostra só a
 *      descrição; aberto, os botões ficam numa grade alinhada, sem o selo;
 *      "Editar descrição" troca e apaga o texto, e sem ele o item mostra o
 *      título e a data; o summary tem o anel de foco;
 *   7. nenhuma exceção, nenhum erro de console, nenhuma violação de CSP, e
 *      o único 409 do GitHub é o das edições simultâneas.
 * Depois de cada ação que tira o botão tocado da tela (aceitar, recusar,
 * cancelar, descartar, refazer, fazer valer, escolher o dia na proposta,
 * ficar com o dia, fixar e soltar o dia no construtor), o foco vai para o
 * título, para os dias de quem usa o aparelho ou para o dia tocado, e não cai
 * no <body>.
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
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { criarServidor } from '../../tools/servir.mjs';
import { criarGitHubFalso } from '../apoio/github_falso.mjs';
import { cifrar, decifrar } from '../../app/js/dados/cripto.js';
import { deBase64Url } from '../../app/js/dominio/base64.js';
import { linkDoWhatsApp } from '../../app/js/dominio/contatos.js';
import { lerConvite, linkDoConvite } from '../../app/js/dominio/convite.js';
import { chaveDe, diasDoMes, gradeDoMes, somarDias } from '../../app/js/dominio/datas.js';
import { atribuirDias, proximoCarimbo } from '../../app/js/dominio/edicao.js';
import { ajustesDe, maiorCarimbo } from '../../app/js/dominio/escala.js';
import { ausentesNoDia } from '../../app/js/dominio/ausencias.js';
import { ehFeriado, feriadosDoAno, feriadosEntre } from '../../app/js/dominio/feriados.js';
import { balancoDoMes, sugerirEscala } from '../../app/js/dominio/justica.js';
import { mensagemDaResposta, mensagemDoAceiteDoMes, mensagemDoPedido } from '../../app/js/dominio/mensagens.js';
import { canonico } from '../../app/js/dominio/mesclagem.js';
import { diaDePlantao, diaEncerrado, plantaoAgora } from '../../app/js/dominio/plantao.js';
import { envolvidos, salvarProposta, situacaoDaProposta } from '../../app/js/dominio/propostas.js';
import { comecarRascunho } from '../../app/js/dominio/rascunho.js';
import {
  agruparDias, diaCurto, diaLongo, fraseDeQuemFalta, fraseDoSaldo, intervaloDeDias, listarDias, maiuscula, quantosDias, tipoDeAusencia,
  tituloDoMes,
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
/** O ano de agora, o primeiro dos dois que a lista de feriados de Ajustes oferece. */
const ANO = AGORA.getFullYear();

/** O texto do grupo "Feriados" de Ajustes, conferido por inteiro: a frase da tela não é a do código, é a que se decidiu. */
const TEXTO_DOS_FERIADOS = 'Os nacionais, o do Rio Grande do Sul e os de Montenegro já vêm na lista. Um feriado na quinta ou na segunda emenda no fim de semana, e a mesma pessoa fica com tudo. Os feriados têm saldo à parte, para se dividirem entre todos. O que você muda aqui vale para todos.';
const FALHA_AO_GUARDAR_FERIADO = 'Não foi possível guardar o feriado neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';
/** Como cada tipo de feriado se lê na lista. */
const TIPOS_DE_FERIADO = { nacional: 'Nacional', estadual: 'Estadual (RS)', municipal: 'Municipal (Montenegro)', marcado: 'Marcado por vocês' };
const LEGENDA_DO_FERIADO = 'Número sublinhado: feriado.';
/** As frases do construtor e do painel do saldo que não dependem dos dados, como o plano as dá. */
const NOTA_DO_SALDO = 'O saldo compara os dias de cada um nos últimos 12 meses com a parte justa: cada dia se divide entre quem estava disponível nele. Férias e dias indisponíveis não contam contra ninguém.';
const LEGENDA_DO_CONSTRUTOR = 'Toque num dia para trocar a pessoa: o dia fica fixo, com o alfinete. Sugerir de novo refaz só os dias soltos.';
const FALHA_AO_GUARDAR_AJUSTES = 'Não foi possível guardar os ajustes neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';
/** As partes do documento do formato 10, escritas à mão: o que o app guarda, e nada além. */
const CHAVES_DO_FORMATO_10 = [
  'aceites', 'aceitesHora', 'acessos', 'ajustes', 'ausencias', 'convites', 'descricoes', 'dias', 'exportacao', 'feriados', 'formato',
  'identidades', 'leitura', 'pedidos', 'pessoas', 'propostaHora', 'propostas', 'vinculos',
];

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
 *
 * A falha chega como a de verdade: pelo `onerror` do pedido, numa tarefa à
 * parte, depois de passados dois quadros da página, e não por uma exceção
 * dentro do clique. A diferença esconde defeito: o navegador tira o foco de um
 * botão desabilitado no quadro seguinte (medido no Chromium e no WebKit pelo
 * revisor, 2026-12-04), e uma falha que chega na mesma tarefa do clique (um
 * `throw` no `put`) devolve o botão ao ar com o foco ainda nele, o que deixava
 * passar a falta de um `focus()` depois da falha. O pedido falso não grava
 * nada, e o `onerror` o rejeita pelo mesmo caminho de uma falha de cota.
 */
function falharProximaGravacao(pagina, chave) {
  return pagina.evaluate((alvo) => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function talvezFalhar(valor, chaveDaGravacao) {
      if (chaveDaGravacao !== alvo) return original.call(this, valor, chaveDaGravacao);
      IDBObjectStore.prototype.put = original;
      const pedido = { error: null, onsuccess: null, onerror: null };
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
        pedido.error = new DOMException('e2e: sem espaço no armazém', 'QuotaExceededError');
        pedido.onerror?.({ target: pedido });
      }, 50)));
      return pedido;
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
    // A captura espera as transições de CSS da troca de tema terminarem (o fundo do botão tem uma de 0,15 s): sem isso,
    // o tema escuro saía fotografado no meio dela, com o fundo cinza e o texto já claro. Só as transições, porque uma
    // animação sem fim nunca termina.
    /**
     * Captura a página inteira nos dois temas; com `elemento`, só ele, centrado na tela: na página inteira, o que é fixo
     * (a navegação do pé) fica onde estava na tela e cobre o que estiver embaixo.
     */
    const capturar = async (pagina, nome, elemento = null) => {
      if (elemento) await elemento.evaluate((alvo) => alvo.scrollIntoView({ block: 'center' }));
      for (const tema of ['claro', 'escuro']) {
        await pagina.evaluate(async (valor) => {
          document.documentElement.dataset.theme = valor;
          getComputedStyle(document.documentElement).color;
          await Promise.all(document.getAnimations()
            .filter((animacao) => animacao instanceof CSSTransition)
            .map((animacao) => animacao.finished.catch(() => {})));
        }, tema);
        const caminho = join(SAIDA, `${nome}-${tema}.png`);
        if (elemento) await elemento.screenshot({ path: caminho });
        else await pagina.screenshot({ path: caminho, fullPage: true });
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
    /** Sincroniza os dois aparelhos até terem a mesma escala, os mesmos pedidos, ausências, feriados e ajustes, sem nada esperando para subir. */
    const convergir = (descricao) => esperarAte(async () => {
      await sincronizar(a);
      await sincronizar(b);
      const [docA, docB] = [await lerDoArmazem(a, 'documento'), await lerDoArmazem(b, 'documento')];
      const [sincA, sincB] = [await lerDoArmazem(a, 'sincronia'), await lerDoArmazem(b, 'sincronia')];
      return ['dias', 'pedidos', 'ausencias', 'feriados', 'ajustes'].every((colecao) => canonico(docA[colecao]) === canonico(docB[colecao]))
        && !sincA.pendente && !sincB.pendente;
    }, descricao, 20_000);

    // ---- os feriados: o que a tela mostra, lido do DOM, e o que o domínio diz que ela deve mostrar
    const feriados = {};
    /** O verbo da ação da linha: desliga o embutido ligado, liga o desligado, remove o marcado. */
    const verboDoFeriado = (feriado) => {
      if (!feriado.embutido) return 'Remover';
      return feriado.ativo ? 'Desligar' : 'Ligar';
    };
    /** O nome acessível do botão da linha: leva o nome e o dia, e por isso é único ("Desligar o feriado Carnaval de seg, 8 de fev"). */
    const nomeDoBotaoDoFeriado = (feriado) => `${verboDoFeriado(feriado)} o feriado ${feriado.nome} de ${diaCurto(feriado.dia)}`;
    /** O que cada linha da lista de Ajustes mostra: o dia e o nome, o tipo, o selo e o botão. */
    const linhasDeFeriados = (pagina) => pagina.locator('.linha-feriado').evaluateAll((linhas) => linhas.map((linha) => ({
      titulo: linha.querySelector('.item-titulo').textContent,
      tipo: linha.querySelector('.item-apoio').textContent,
      selo: linha.querySelector('.selo')?.textContent ?? null,
      botao: { texto: linha.querySelector('button').textContent, nome: linha.querySelector('button').getAttribute('aria-label') },
    })));
    /** As linhas que a lista deve ter para estes feriados (feriadosDoAno). */
    const linhasEsperadas = (lista) => lista.map((feriado) => ({
      titulo: `${maiuscula(diaCurto(feriado.dia))} · ${feriado.nome}`,
      tipo: TIPOS_DE_FERIADO[feriado.tipo],
      selo: feriado.ativo ? null : 'Desligado',
      botao: { texto: verboDoFeriado(feriado), nome: nomeDoBotaoDoFeriado(feriado) },
    }));
    /**
     * Confere que o calendário à vista (Mês, ou a proposta) marca exatamente os feriados ativos do domínio, em todas as
     * células da grade: o número sublinhado, "Feriado: Nome" no rótulo do dia, e a legenda, que só aparece com um à
     * vista. O dia do calendário é um botão (rótulo no aria-label) ou, sem toque, um texto escondido. Os dias dos meses
     * vizinhos que a grade mostra são marcados em Mês e não na proposta, onde são só o número, fora do leitor de tela.
     */
    const conferirOsFeriadosDoCalendario = async (pagina, mes, { vizinhosMarcados = false } = {}) => {
      await pagina.locator('.calendario').waitFor();
      const documento = await lerDoArmazem(pagina, 'documento');
      const [ano, numero] = mes.split('-').map(Number);
      const grade = gradeDoMes(ano, numero, ajustesDe(documento).primeiroDia).flat();
      const ativos = feriadosEntre(documento, grade[0], grade.at(-1)).filter((feriado) => feriado.ativo);
      const celulas = await pagina.locator('.calendario-dia').evaluateAll((elementos) => elementos.map((celula) => ({
        fora: celula.hasAttribute('data-fora'),
        marcado: celula.hasAttribute('data-feriado'),
        sublinhado: getComputedStyle(celula.querySelector('.calendario-numero')).textDecorationLine,
        rotulo: celula.getAttribute('aria-label') ?? celula.querySelector('.sr-only')?.textContent ?? '',
      })));
      assert.equal(celulas.length, grade.length, `${mes}: uma célula para cada dia da grade`);
      grade.forEach((dia, indice) => {
        const { fora, marcado, sublinhado, rotulo } = celulas[indice];
        assert.equal(fora, !dia.startsWith(`${mes}-`), `${dia}: a célula ${fora ? 'é' : 'não é'} de fora do mês`);
        const feriado = fora && !vizinhosMarcados ? undefined : ativos.find((ativo) => ativo.dia === dia);
        assert.equal(marcado, Boolean(feriado), `${dia}: ${feriado ? `é feriado (${feriado.nome}) e a célula o marca` : 'não leva a marca de feriado'}`);
        assert.equal(sublinhado, feriado ? 'underline' : 'none', `${dia}: o número ${feriado ? 'é sublinhado' : 'não é sublinhado'}`);
        assert.equal(rotulo.includes('Feriado:'), Boolean(feriado), `${dia}: o rótulo ${feriado ? 'diz o feriado' : 'não fala de feriado'}: ${rotulo}`);
        if (feriado) assert.ok(rotulo.includes(`Feriado: ${feriado.nome}`), `${dia}: o rótulo leva "Feriado: ${feriado.nome}": ${rotulo}`);
      });
      const aVista = await pagina.locator('.calendario-dia[data-feriado]').count();
      assert.equal(await pagina.getByText(LEGENDA_DO_FERIADO).count(), aVista > 0 ? 1 : 0, 'a legenda do sublinhado só aparece com um feriado à vista');
    };
    /** Abre o mês de `dia` em Mês e confere os feriados dele (conferirOsFeriadosDoCalendario), com os dos dias vizinhos da grade. */
    const conferirOsFeriadosEmMes = async (pagina, dia) => {
      await pagina.goto(`${base}#/mes/${dia.slice(0, 7)}`);
      await conferirOsFeriadosDoCalendario(pagina, dia.slice(0, 7), { vizinhosMarcados: true });
    };
    /** Confere a folha aberta de um dia: "Feriado: Nome." quando o domínio diz que o dia é feriado ativo, e nenhuma linha de feriado nos outros. */
    const conferirALinhaDoFeriadoNaFolha = async (folha, documento, dia) => {
      const feriado = feriadosEntre(documento, dia, dia).find((candidato) => candidato.ativo);
      await folha.getByRole('heading', { name: rotuloDoDia(dia) }).waitFor();
      assert.equal(await folha.getByText(/^Feriado:/).count(), feriado ? 1 : 0, `${dia}: a folha ${feriado ? 'diz o feriado' : 'não fala de feriado'}`);
      if (feriado) await folha.getByText(`Feriado: ${feriado.nome}.`, { exact: true }).waitFor();
    };
    /** O botão da linha do feriado, pelo nome acessível. */
    const botaoDoFeriado = (pagina, feriado) => pagina.getByRole('button', { name: nomeDoBotaoDoFeriado(feriado), exact: true });
    /** O aviso passageiro com esta frase, inteira. */
    const avisoDe = (pagina, frase) => pagina.locator('#avisos').getByText(frase, { exact: true });
    /**
     * Passa a registrar, na página, todo aviso passageiro que aparece. O aviso some em 4 s, e só um registro prova o que
     * nunca foi dito: "Salve antes de anunciar" quer que a promessa de salvo não apareça quando o salvamento falha.
     */
    const vigiarAvisos = (pagina) => pagina.evaluate(() => {
      window.avisosVistos = [];
      // Um vigia por página: chamar de novo só zera o registro (dois vigias registrariam cada aviso duas vezes).
      if (window.vigiandoAvisos) return;
      window.vigiandoAvisos = true;
      new MutationObserver((mutacoes) => {
        for (const mutacao of mutacoes) for (const no of mutacao.addedNodes) window.avisosVistos.push(no.textContent);
      }).observe(document.getElementById('avisos'), { childList: true });
    });
    const avisosVistos = (pagina) => pagina.evaluate(() => window.avisosVistos);
    const idDaAcaoDoFeriado = (dia) => `feriado-acao-${dia}`;
    /** Espera a escala sem nada para subir: o que o teste planta depois (uma falha de gravação) não pode ser gasto por uma rodada. */
    const esperarSemPendencia = (pagina, descricao) => esperarAte(async () => (await lerDoArmazem(pagina, 'sincronia')).pendente === false, descricao, 15_000);

    // ---- a proposta do mês
    const mesSeguinte = (mes) => {
      const [ano, numero] = mes.split('-').map(Number);
      return numero === 12 ? `${ano + 1}-01` : `${ano}-${String(numero + 1).padStart(2, '0')}`;
    };
    const mesAnterior = (mes) => {
      const [ano, numero] = mes.split('-').map(Number);
      return numero === 1 ? `${ano - 1}-12` : `${ano}-${String(numero - 1).padStart(2, '0')}`;
    };
    const tituloDe = (mes) => tituloDoMes(...mes.split('-').map(Number));
    const nomeDoMes = (mes) => tituloDe(mes).split(' ')[0].toLocaleLowerCase('pt-BR');
    const idDe = (documento, nome) => Object.keys(documento.pessoas).find((id) => documento.pessoas[id].nome === nome);
    const seloDe = (pagina, nome, texto) => pagina.locator('li.linha-aceite', { hasText: nome }).getByText(texto, { exact: true });
    /**
     * Abre um item da lista de convites emitidos (um <details>), se ele ainda está fechado: um clique a mais o fecharia.
     * Fechado, o item mostra só o resumo; o selo, os detalhes e os botões aparecem quando ele abre.
     */
    const abrirConvite = async (linha) => {
      if (!(await linha.locator('details').evaluate((detalhes) => detalhes.open))) await linha.locator('summary').click();
      await linha.locator('.convite-acoes').waitFor();
    };
    // Troca quem usa o aparelho em Ajustes, como a pessoa faz ao passar o celular para outra.
    const usarComo = async (pagina, rotulo) => {
      await pagina.goto(`${base}#/ajustes/aparelho`);
      await pagina.getByLabel('Quem usa este aparelho').selectOption({ label: rotulo });
      const esperado = rotulo === 'Ninguém em especial' ? null : idDe(await lerDoArmazem(pagina, 'documento'), rotulo);
      await esperarAte(async () => (await lerDoArmazem(pagina, 'aparelho')).eu === esperado, `${rotulo} usa o aparelho`);
    };
    const proposta = {};

    // ---- o construtor: o que a tela mostra, lido do que o leitor de tela ouve, e o que o domínio diz que ela deve mostrar
    const construtor = {};
    /** A célula de um dia do mês no calendário à vista, pelo começo do rótulo ("Sexta, 8 de janeiro"). */
    const celulaDoDia = (pagina, dia) => pagina.locator(`.calendario-dia:not([data-fora])[aria-label^="${rotuloDoDia(dia)}"]`);
    /**
     * Quem o calendário à vista põe em cada dia do mês, lido do rótulo de cada dia (o do botão, ou o texto escondido do dia
     * que não se toca): "Sexta, 8 de janeiro: Carla Dias. Fixo" é de Carla. Devolve dia -> id, ou null para "ninguém".
     */
    const pessoasDoCalendario = async (pagina, documento, mes) => {
      await pagina.locator('.calendario').waitFor();
      const rotulos = await pagina.locator('.calendario-dia:not([data-fora])').evaluateAll((celulas) => celulas.map((celula) => (
        celula.getAttribute('aria-label') ?? celula.querySelector('.sr-only')?.textContent ?? '')));
      const dias = diasDoMes(mes);
      assert.equal(rotulos.length, dias.length, `${mes}: uma célula para cada dia do mês`);
      const porNome = new Map(Object.entries(documento.pessoas).map(([id, cadastro]) => [cadastro.nome, id]));
      return Object.fromEntries(dias.map((dia, indice) => {
        const rotulo = rotulos[indice];
        assert.ok(rotulo.startsWith(rotuloDoDia(dia)), `${dia}: o rótulo começa pelo dia: ${rotulo}`);
        const nome = rotulo.slice(rotulo.indexOf(': ') + 2).split('. ')[0];
        assert.ok(nome === 'ninguém' || porNome.has(nome), `${dia}: o rótulo diz uma pessoa da escala: ${rotulo}`);
        return [dia, nome === 'ninguém' ? null : porNome.get(nome)];
      }));
    };
    /**
     * Espera o construtor desenhar o calendário do mês. A troca de mês muda a rota, e a URL muda antes de a tela nova ser
     * desenhada (o hashchange vem depois): sem esperar o calendário do mês, o passo leria a tela de antes.
     */
    const esperarOMes = (pagina, mes) => pagina.getByRole('group', { name: `Rascunho da escala de ${nomeDoMes(mes)}`, exact: true }).waitFor();
    /** Diz se a pessoa está ausente no dia, pelo domínio. */
    const ausenteNoDia = (documento, pessoa, dia) => ausentesNoDia(documento, dia).some((ausente) => ausente.pessoa === pessoa);
    /** "1 dia", "2 dias": a contagem das linhas do painel. */
    const contagem = (quantos, um, varios) => (quantos === 1 ? `1 ${um}` : `${quantos} ${varios}`);
    /**
     * Confere o painel "Como fica o saldo" contra balancoDoMes com os dias que o calendário deve mostrar, cada saldo pela
     * fraseDoSaldo; devolve o balanço.
     */
    const conferirOPainel = async (pagina, documento, mes, dias) => {
      const balanco = balancoDoMes(documento, mes, dias);
      const doMes = nomeDoMes(mes);
      const linhas = await pagina.locator('.linha-saldo').evaluateAll((itens) => itens.map((item) => ({
        nome: item.querySelector('.linha-saldo-nome').textContent,
        dias: item.querySelector('.linha-saldo-dias').textContent,
        total: item.querySelector('.linha-saldo-total').textContent,
        feriados: item.querySelector('.linha-saldo-feriados').textContent,
      })));
      assert.deepEqual(linhas, balanco.pessoas.map((linha) => ({
        nome: documento.pessoas[linha.pessoa].nome,
        dias: `${linha.dias === 0 ? `Nenhum dia em ${doMes}` : `${contagem(linha.dias, 'dia', 'dias')} em ${doMes}`}${linha.feriados ? `, ${contagem(linha.feriados, 'feriado', 'feriados')}` : ''}`,
        total: `Saldo antes: ${fraseDoSaldo(linha.antes.total, balanco.unidade)}. Depois: ${fraseDoSaldo(linha.depois.total, balanco.unidade)}.`,
        feriados: `Feriados: ${fraseDoSaldo(linha.depois.feriados, balanco.unidade)}.`,
      })), `${mes}: o painel é o balanço do domínio, nas frases de fraseDoSaldo`);
      assert.equal(await pagina.getByText(NOTA_DO_SALDO, { exact: true }).count(), 1, 'a nota do painel é a do plano');
      return balanco;
    };
    /** A maior diferença entre os saldos "depois" de um balanço, e quem está à frente e atrás (o primeiro na ordem, no empate). */
    const diferencaDoBalanco = ({ pessoas }) => {
      let [frente, atras] = [pessoas[0], pessoas[0]];
      for (const linha of pessoas) {
        if (linha.depois.total > frente.depois.total) frente = linha;
        if (linha.depois.total < atras.depois.total) atras = linha;
      }
      return { frente: frente.pessoa, atras: atras.pessoa, diferenca: frente.depois.total - atras.depois.total };
    };
    /** O painel "Como fica o saldo" da tela à vista. */
    const painelDoSaldo = (pagina) => pagina.locator('section.secao', { has: pagina.getByRole('heading', { name: 'Como fica o saldo', exact: true }) });
    /**
     * A faixa que o painel da proposta, só de leitura, deve mostrar para um balanço: a frase do plano sem dias fixos,
     * sem mandar sugerir e sem dizer que é a sugestão; null quando a diferença não passa de 3 dias.
     */
    const faixaDaProposta = (documento, balanco) => {
      const { frente, atras, diferenca } = diferencaDoBalanco(balanco);
      if (diferenca <= 3 * balanco.unidade) return null;
      const [deFrente, deTras] = [documento.pessoas[frente].nome.split(' ')[0], documento.pessoas[atras].nome.split(' ')[0]];
      return `Com esta proposta, ${deFrente} fica ${quantosDias(diferenca, balanco.unidade)} à frente de ${deTras} neste mês. A diferença passa para o saldo dos próximos.`;
    };
    /** Faz a ação e espera o aviso passageiro com esta frase aparecer depois dela (o registro de vigiarAvisos), mesmo que repita o anterior. */
    const comAviso = async (pagina, frase, acao) => {
      const antes = (await avisosVistos(pagina)).length;
      await acao();
      await esperarAte(async () => (await avisosVistos(pagina)).slice(antes).includes(frase), `o aviso "${frase}"`);
    };
    /** Escolhe quem fica com um dia no construtor: toca no dia, escolhe na folha e espera o aviso. */
    const escolherNoConstrutor = async (pagina, documento, dia, pessoa) => {
      const folha = pagina.locator('dialog.folha');
      const nome = pessoa === null ? 'Ninguém' : documento.pessoas[pessoa].nome;
      const aviso = `${maiuscula(diaCurto(dia))} ${pessoa === null ? 'fica sem ninguém' : `fica com ${nome.split(' ')[0]}`}. O dia ficou fixo.`;
      await comAviso(pagina, aviso, async () => {
        await celulaDoDia(pagina, dia).click();
        await folha.getByRole('heading', { name: rotuloDoDia(dia) }).waitFor();
        await folha.getByRole('button', { name: new RegExp(`^${nome}`) }).click();
        await folha.waitFor({ state: 'detached' });
      });
    };
    /** Os dias fixos do calendário à vista, em ordem. */
    const fixosDoCalendario = (pagina) => pagina.locator('.calendario-dia[data-fixo]').evaluateAll((celulas) => (
      celulas.map((celula) => celula.id.replace('calendario-dia-', '')).sort()));
    /**
     * Confere o alfinete de um dia fixo: o ícone `fixo` ao lado do número, no alto da célula, de 16 px e na cor do texto
     * secundário (a do nome do dia), sem cruzar o número nem a foto e sem sair da célula; o ponto da ausência, quando há,
     * não encosta em nada (na foto, que é redonda, pela distância ao centro). Confere também o pior caso, no mesmo dia: o
     * número de hoje (o círculo de 24 px) com o ponto, pelos mesmos atributos que o calendário põe (e tira em seguida).
     */
    const conferirOAlfinete = async (pagina, dia) => {
      const celula = celulaDoDia(pagina, dia);
      assert.equal(await celula.locator('.calendario-topo svg use').getAttribute('href'), 'assets/icones.svg#i-fixo', `${dia}: o alfinete no alto`);
      const medir = () => celula.evaluate((no) => {
        const caixa = (elemento) => {
          const { left, top, right, bottom } = elemento.getBoundingClientRect();
          return { esquerda: left, topo: top, direita: right, base: bottom };
        };
        const quadro = caixa(no);
        const ponto = getComputedStyle(no, '::after');
        const comPonto = no.hasAttribute('data-ausencia');
        const direita = quadro.direita - parseFloat(ponto.right);
        const topo = quadro.topo + parseFloat(ponto.top);
        const alfinete = no.querySelector('.calendario-topo svg');
        return {
          celula: quadro,
          numero: caixa(no.querySelector('.calendario-numero')),
          alfinete: caixa(alfinete),
          foto: caixa(no.querySelector('.avatar')),
          ponto: comPonto ? { esquerda: direita - parseFloat(ponto.width), topo, direita, base: topo + parseFloat(ponto.height) } : null,
          cor: getComputedStyle(alfinete).color,
          corDoApoio: getComputedStyle(no.querySelector('.calendario-nome')).color,
        };
      });
      const cruzam = (p, q) => p.esquerda < q.direita && q.esquerda < p.direita && p.topo < q.base && q.topo < p.base;
      const dentro = (p, q) => p.esquerda >= q.esquerda && p.topo >= q.topo && p.direita <= q.direita && p.base <= q.base;
      const foraDoCirculo = (p, foto) => {
        const [cx, cy, raio] = [(foto.esquerda + foto.direita) / 2, (foto.topo + foto.base) / 2, (foto.direita - foto.esquerda) / 2];
        const [x, y] = [Math.min(Math.max(cx, p.esquerda), p.direita), Math.min(Math.max(cy, p.topo), p.base)];
        return Math.hypot(x - cx, y - cy) >= raio;
      };
      const conferir = (m, caso) => {
        assert.equal(Math.round(m.alfinete.direita - m.alfinete.esquerda), 16, `${dia}${caso}: o alfinete tem 16 px`);
        assert.equal(m.cor, m.corDoApoio, `${dia}${caso}: o alfinete tem a cor do texto secundário`);
        assert.ok(!cruzam(m.alfinete, m.numero), `${dia}${caso}: o alfinete não cobre o número`);
        assert.ok(m.alfinete.base <= m.foto.topo, `${dia}${caso}: o alfinete fica acima da foto, fora dela`);
        assert.ok(dentro(m.alfinete, m.celula) && dentro(m.numero, m.celula), `${dia}${caso}: o alto não sai da célula`);
        if (m.ponto) {
          assert.ok(!cruzam(m.ponto, m.alfinete) && !cruzam(m.ponto, m.numero), `${dia}${caso}: o ponto não encosta no alto`);
          assert.ok(foraDoCirculo(m.ponto, m.foto) && dentro(m.ponto, m.celula), `${dia}${caso}: o ponto fica fora da foto, na célula`);
        }
      };
      conferir(await medir(), '');
      const [hoje, ausencia] = await celula.evaluate((no) => [no.getAttribute('aria-current'), no.getAttribute('data-ausencia')]);
      await celula.evaluate((no) => { no.setAttribute('aria-current', 'date'); no.setAttribute('data-ausencia', ''); });
      try {
        conferir(await medir(), ', como hoje e com ausência');
      } finally {
        await celula.evaluate((no, [antes, ponto]) => {
          if (antes === null) no.removeAttribute('aria-current');
          if (ponto === null) no.removeAttribute('data-ausencia');
        }, [hoje, ausencia]);
      }
    };
    /** As regiões vivas do construtor: três (os avisos da sugestão, a faixa do saldo e o resultado do Propor), nenhuma dentro de outra. */
    const TRES_REGIOES_VIVAS = [{ viva: 'polite', dentroDeOutra: false }, { viva: 'polite', dentroDeOutra: false }, { viva: 'polite', dentroDeOutra: false }];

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

    await passo('montar a escala do mês: quem usa o aparelho é escolhido ali mesmo, o construtor abre com a sugestão do domínio, e a proposta não mexe na escala aceita', async () => {
      // O mês do dia de plantão do AGORA (o primeiro que o construtor oferece, e o da faixa da tela Agora) e o seguinte:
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
      assert.equal(new URL(a.url()).hash, `#/montar/${mesA}`, 'Mês abre o construtor já no mês');
      // Quem monta conta como tendo aceitado: sem saber quem usa o aparelho, a tela pergunta ali mesmo.
      await a.getByLabel('Quem usa este aparelho').selectOption({ label: 'Ana Lima' });
      const escolhaDoMes = a.getByLabel('Mês', { exact: true });
      await escolhaDoMes.waitFor();
      await esperarFoco(a, 'construtor-mes', 'depois de escolher quem usa o aparelho');
      assert.equal(await escolhaDoMes.inputValue(), mesA, 'o construtor abre no mês da tela Mês');
      assert.equal(await a.locator('nav a[aria-current="page"]').innerText(), 'Mês');
      assert.deepEqual(await regioesDaProposta(a), TRES_REGIOES_VIVAS, 'o construtor tem três regiões vivas, nenhuma dentro de outra');
      // Sem proposta nem escala aceita, o rascunho é a sugestão do domínio, sem nenhum dia fixo.
      const sugestao = sugerirEscala(inicial, mesA, AGORA).dias;
      assert.deepEqual(await pessoasDoCalendario(a, inicial, mesA), sugestao, 'o calendário é a sugestão do domínio');
      assert.equal(await a.locator('.calendario-dia[data-fixo]').count(), 0, 'nenhum dia começa fixo');
      assert.equal(await a.locator('.calendario-dia[data-muda]').count(), 0, 'o construtor não pinta o que muda em relação à escala aceita');
      // Quem criou a equipe entrou sem convite, e tem todas as permissões, a Escala livre inclusive: o Publicar é o
      // primário, e o Propor fica secundário (telas/construtor.js, PUBLICAR). Sem a Escala livre, o Propor é o primário
      // (o passo do convite sem ela, no fim).
      assert.match(await a.getByRole('button', { name: `Publicar a escala de ${nomeDoMes(mesA)}` }).getAttribute('class'), /\bbotao-primario\b/,
        'com a Escala livre, Publicar é o primário');
      assert.match(await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesA)}` }).getAttribute('class'), /\bbotao-secundario\b/,
        'e o Propor, secundário');
      assert.equal(await a.locator('main .botao-primario').count(), 1, 'e o único primário da tela');
      assert.equal(await a.getByRole('button', { name: 'Soltar os dias fixos' }).isDisabled(), true, 'sem dia fixo, não há o que soltar');
      await capturar(a, '04-construtor');

      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesA)}` }).click();
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesA).toLocaleLowerCase('pt-BR')}` }).waitFor();
      const documento = await lerDoArmazem(a, 'documento');
      const [ana, bruno, carla] = ['Ana Lima', 'Bruno Reis', 'Carla Dias'].map((nome) => idDe(documento, nome));
      Object.assign(proposta, { ana, bruno, carla });
      assert.equal((await lerDoArmazem(a, 'aparelho')).eu, ana, 'a escolha fica guardada neste aparelho');
      assert.equal(documento.propostas[mesA].autor, ana);
      assert.ok(documento.aceites[`${mesA}/${ana}`], 'quem monta conta como tendo aceitado');
      assert.deepEqual(documento.propostas[mesA].dias, sugestao, 'o gravado é a sugestão do domínio (os dias encerrados, sem ninguém, vêm da escala aceita)');
      assert.deepEqual(abertos.filter((dia) => documento.propostas[mesA].dias[dia] === null), [], 'a sugestão põe alguém em cada dia que ainda não acabou');
      assert.deepEqual(Object.keys(documento).sort(), CHAVES_DO_FORMATO_10, 'o documento guardado tem só as partes do formato 10');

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
      // "ninguém" fecha a frase da pessoa; o dia de feriado ainda ganha ". Feriado: Natal" depois dela.
      assert.ok(rotulos.length >= 28 && rotulos.every((rotulo) => /: ninguém(\.|$)/.test(rotulo)), 'no calendário, os dias do mês continuam sem ninguém');
    });

    await passo('a proposta do mês seguinte, pelo apelido #/modelo: o aviso do mês anterior que espera aceite; montar de novo começa pela proposta, e substituí-la pede confirmação; Mês e Agora dizem quem falta aceitar', async () => {
      const { mesA, mesB } = proposta;
      const antes = await lerDoArmazem(a, 'documento');
      // #/modelo/<mês>, a rota da semana modelo, abre o construtor no mês da rota.
      await a.goto(`${base}#/modelo/${mesB}`);
      await esperarOMes(a, mesB);
      assert.equal(await a.getByLabel('Mês', { exact: true }).inputValue(), mesB, 'o construtor abre no mês da rota');
      // A sugestão só conta a escala aceita: com a proposta do mês anterior esperando aceite, a tela diz isso.
      const avisoDoAnterior = `A proposta de ${nomeDoMes(mesA)} ainda espera aceite, e a sugestão de ${nomeDoMes(mesB)} não a conta. Para um ${nomeDoMes(mesB)} mais justo, monte-o depois que ${nomeDoMes(mesA)} valer.`;
      const anteriorEspera = situacaoDaProposta(antes, mesA, AGORA).estado === 'pendente';
      assert.equal(anteriorEspera, !proposta.soQuemMontou, 'o mês de antes espera aceite, a não ser que já valha');
      assert.equal(await a.getByText(avisoDoAnterior, { exact: true }).count(), anteriorEspera ? 1 : 0,
        `o aviso do mês anterior ${anteriorEspera ? 'aparece' : 'não aparece, porque o mês anterior já vale'}`);
      const sugestao = sugerirEscala(antes, mesB, AGORA).dias;
      assert.deepEqual(await pessoasDoCalendario(a, antes, mesB), sugestao, 'o rascunho é a sugestão do domínio');
      if (anteriorEspera) await capturar(a, '04a-construtor-mes-anterior-espera');
      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesB)}` }).click();
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesB).toLocaleLowerCase('pt-BR')}` }).waitFor();
      const depois = await lerDoArmazem(a, 'documento');
      assert.deepEqual(depois.propostas[mesB].dias, sugestao, 'os dias são os da sugestão do domínio');
      assert.deepEqual(Object.keys(depois).sort(), CHAVES_DO_FORMATO_10, 'o documento guardado tem só as partes do formato 10');

      // Sem GitHub, ninguém mais vê a proposta: a tela não oferece "Pedir aceite", e diz o que fazer.
      for (const [nome, texto] of [['Ana Lima', 'Aceitou'], ['Bruno Reis', 'Falta aceitar'], ['Carla Dias', 'Falta aceitar']]) {
        await seloDe(a, nome, texto).waitFor();
      }
      assert.equal(await a.getByRole('link', { name: /^Pedir aceite/ }).count(), 0, 'sem GitHub, não há como pedir o aceite');
      await a.getByText('Para os colegas aceitarem do celular deles, ligue a escala ao GitHub.').waitFor();
      assert.equal(await a.getByRole('button', { name: /^Aceitar a escala/ }).count(), 0, 'quem montou já aceitou');
      assert.equal(await a.locator('nav a[aria-current="page"]').innerText(), 'Mês', 'a rota da proposta acende o destino Mês');
      // O painel do construtor, com os dias da proposta e só de leitura: sem botão e sem região viva a mais.
      const balanco = await conferirOPainel(a, depois, mesB, depois.propostas[mesB].dias);
      assert.equal(await painelDoSaldo(a).locator('.faixa').count(), faixaDaProposta(depois, balanco) ? 1 : 0,
        'a faixa do painel só aparece se a diferença passa de 3 dias');
      assert.equal(await painelDoSaldo(a).locator('button, a').count(), 0, 'o painel da proposta só se lê');
      assert.deepEqual(await regioesDaProposta(a), UMA_REGIAO_VIVA, 'o painel não abre outra região viva na proposta');
      await capturar(a, '05-proposta');

      // Montar de novo um mês que já tem proposta esperando aceite, pelo botão da proposta: o rascunho começa por ela, sem
      // dia fixo, o aviso vem antes, a confirmação depois, e desistir não grava nada.
      const montarDeNovo = a.getByRole('link', { name: 'Montar a escala de novo', exact: true });
      assert.doesNotMatch(await montarDeNovo.getAttribute('class'), /\bbotao-primario\b/, '"Montar a escala de novo" é secundário');
      await montarDeNovo.click();
      await esperarAte(async () => new URL(a.url()).hash === `#/montar/${mesB}`, '"Montar a escala de novo" leva ao construtor do mês');
      await esperarOMes(a, mesB);
      await a.getByText(`${maiuscula(nomeDoMes(mesB))} já tem uma proposta esperando aceite: ela está aqui para você mudar. Propor de novo põe a nova no lugar dela.`, { exact: true }).waitFor();
      assert.deepEqual(await pessoasDoCalendario(a, depois, mesB), depois.propostas[mesB].dias, 'o rascunho começa pelos dias da proposta');
      assert.equal(await a.locator('.calendario-dia[data-fixo]').count(), 0, 'e nenhum dia começa fixo');
      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesB)}` }).click();
      const dialogo = a.locator('dialog.dialogo');
      await dialogo.getByRole('heading', { name: `Substituir a proposta de ${nomeDoMes(mesB)}?` }).waitFor();
      await capturar(a, '04b-construtor-substituir');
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
      await a.goto(`${base}#/ajustes/app`);
      const href = await a.getByRole('link', { name: 'Configurar o widget' }).getAttribute('href');
      assert.match(href, /^intent:\/\/convite\/[A-Za-z0-9_-]+#Intent;scheme=sobreavisado;package=br\.com\.angelo\.sobreavisado;end$/);
      await capturar(a, '11-ajustes');
    });

    await passo('"Trocar o token" confere o token novo, mantém a chave e leva ao convite', async () => {
      await a.goto(`${base}#/ajustes/sincronia`);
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
    await passo('o convite leva a escala ao aparelho B automaticamente, e sai da barra de endereço', async () => {
      await b.goto(linkDoConvite(conexao));
      await b.locator('.agora-nome').waitFor();
      assert.equal(new URL(b.url()).hash, '#/', 'o convite entra direto e não fica na URL');
      await capturar(b, '12-entrar');
      const [docA, docB] = [await lerDoArmazem(a, 'documento'), await lerDoArmazem(b, 'documento')];
      assert.deepEqual(docB.dias, docA.dias);
      assert.deepEqual(docB.propostas, docA.propostas, 'as propostas chegam com a escala');
      await b.goto(`${base}#/entrar`);
      assert.deepEqual(await regioesVivas(b), UMA_REGIAO_VIVA, 'entrar na escala tem uma região viva só');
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
      assert.ok(dias.length > 0, 'a sugestão dá dias a Bruno no mês');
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
      // A folha comum do construtor: quem está no dia, "Quem fica com o celular" com "Ninguém", e nada de soltar (sem fixos).
      await folha.getByText('Na proposta: Bruno Reis. Na escala aceita: ninguém.', { exact: true }).waitFor();
      await folha.getByRole('heading', { name: 'Quem fica com o celular', exact: true }).waitFor();
      await folha.getByRole('button', { name: /^Ninguém/ }).waitFor();
      assert.equal(await folha.getByRole('button', { name: 'Soltar este dia' }).count(), 0, 'a proposta não tem dia fixo para soltar');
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

    await passo('a tela Agora mostra quem o domínio diz que está de sobreaviso, com o WhatsApp na caixa de detalhes', async () => {
      await a.goto(base);
      const documento = await lerDoArmazem(a, 'documento');
      const esperado = plantaoAgora(documento, AGORA, { horaPassagem: ajustesDe(documento).horaPassagem });
      const nome = documento.pessoas[esperado.pessoa].nome;
      await a.getByRole('heading', { level: 1, name: nome }).waitFor();
      await capturar(a, '06-agora');
      const telefone = documento.pessoas[esperado.pessoa].telefone;
      if (telefone) {
        await a.locator('.agora-cartao-botao').click();
        const folha = a.locator('dialog.folha');
        const href = await folha.getByRole('link', { name: 'Mandar mensagem no WhatsApp' }).getAttribute('href');
        assert.equal(href, `https://wa.me/${telefone}`);
        await folha.getByRole('button', { name: 'Fechar' }).click();
        await folha.waitFor({ state: 'detached' });
      }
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
      assert.ok(diasDeBruno.length >= 2, 'a sugestão dá a Bruno pelo menos dois dias daqui para a frente');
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

    await passo('o construtor deixa de fora quem está de férias; a folha da proposta desabilita quem está ausente; Ana fica com um dia vazio, e a proposta que ficou para trás se refaz e mostra o choque', async () => {
      const { ana } = proposta;
      // O mês depois do seguinte: sem escala aceita, e as férias de Ana numa semana inteira dele.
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

      // O rascunho é a sugestão do domínio, que não dá a Ana nenhum dia das férias; o dia delas tem o ponto e o nome dela no rótulo.
      const documento = await lerDoArmazem(a, 'documento');
      const sugestao = sugerirEscala(documento, mesC, AGORA).dias;
      assert.deepEqual(diasDoMes(mesC).filter((dia) => dia >= inicio && dia <= fim && sugestao[dia] === ana), [], 'a sugestão não dá a Ana nenhum dia das férias');
      await a.goto(`${base}#/montar/${mesC}`);
      await esperarOMes(a, mesC);
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesC), sugestao, 'o calendário é a sugestão do domínio');
      assert.notEqual(await celulaDoDia(a, inicio).getAttribute('data-ausencia'), null, 'o dia das férias tem o ponto');
      assert.match(await celulaDoDia(a, inicio).getAttribute('aria-label'), /Ausentes: Ana Lima \(férias\)/, 'e o rótulo diz quem está ausente');
      await a.getByText(`${LEGENDA_DO_CONSTRUTOR}`).waitFor();
      await a.getByText('Ponto: alguém ausente.').waitFor();
      await capturar(a, '15a-construtor-com-ferias');
      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesC)}` }).click();
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesC).toLocaleLowerCase('pt-BR')}` }).waitFor();
      // O calendário da proposta marca os feriados do mês como o de Mês (aqui, com os dias tocáveis), e a ausência com o
      // ponto e a frase da legenda do construtor.
      await conferirOsFeriadosDoCalendario(a, mesC);
      assert.notEqual(await celulaDoDia(a, inicio).getAttribute('data-ausencia'), null, 'o dia das férias tem o ponto na proposta');
      assert.match(await a.locator('main p.apoio-texto', { hasText: 'Toque num dia para mudar quem fica com ele na proposta.' }).innerText(),
        /Ponto: alguém ausente\./, 'a legenda da proposta explica o ponto com a frase do construtor');

      // Num dia das férias, Ana aparece desabilitada, com o motivo, e a folha comum diz quem está ausente, como no construtor.
      // Ana usa o aparelho, e o motivo fala com ela (validarDiaDaProposta, com quem lê).
      await a.locator(`.calendario-dia[aria-label^="${rotuloDoDia(inicio)}"]`).click();
      const folha = a.locator('dialog.folha');
      await folha.getByRole('button', { name: /Ana Lima/ }).getByText(`Você está de férias em ${diaCurto(inicio)}.`, { exact: true }).waitFor();
      assert.equal(await folha.getByRole('button', { name: /Ana Lima/ }).isDisabled(), true, 'quem está ausente não pode ser escolhido');
      assert.equal(await folha.getByRole('button', { name: /Bruno Reis/ }).isDisabled(), false);
      const ausentesNoInicio = ausentesNoDia(documento, inicio).map(({ pessoa, tipo }) => `${documento.pessoas[pessoa].nome} (${tipoDeAusencia(tipo)})`);
      await folha.getByText(`Ausentes neste dia: ${ausentesNoInicio.join(', ')}.`, { exact: true }).waitFor();
      await folha.getByRole('heading', { name: 'Quem fica com o celular', exact: true }).waitFor();
      await conferirALinhaDoFeriadoNaFolha(folha, documento, inicio);
      await capturar(a, '15b-folha-com-ausente');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });

      // A folha de um dia de feriado da proposta diz qual é, como a de Mês.
      const feriadoDeC = feriadosEntre(documento, `${mesC}-01`, diasDoMes(mesC).at(-1)).find((feriado) => feriado.ativo);
      if (feriadoDeC) {
        await a.locator(`.calendario-dia[aria-label^="${rotuloDoDia(feriadoDeC.dia)}"]`).click();
        await conferirALinhaDoFeriadoNaFolha(folha, documento, feriadoDeC.dia);
        await folha.getByRole('button', { name: 'Fechar' }).click();
        await folha.waitFor({ state: 'detached' });
      }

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
      // O rótulo do dia que cai num feriado ativo ganha ". Feriado: Nome" antes das ausências.
      const feriadoDoDia = feriadosEntre(documento, dia, dia).find((feriado) => feriado.ativo);
      assert.deepEqual(await a.locator('.calendario-dia[data-muda] .sr-only').allInnerTexts(),
        [`${rotuloDoDia(dia)}: ${documento.pessoas[naProposta].nome}. Na escala aceita: Ana Lima${feriadoDoDia ? `. Feriado: ${feriadoDoDia.nome}` : ''}`]);
      await conferirOsFeriadosDoCalendario(a, mesC);
      // Ela não vale até ser refeita: "Refazer a proposta" é o primário, o único da tela, e ninguém pede o aceite dela.
      assert.match(await a.getByRole('button', { name: 'Refazer a proposta' }).getAttribute('class'), /\bbotao-primario\b/, 'refazer é o primário');
      assert.equal(await a.locator('main .botao-primario').count(), 1, 'e o único primário da tela');
      assert.equal(await a.getByRole('link', { name: /^Pedir aceite/ }).count(), 0, 'a desatualizada não pede aceite');
      // O construtor começaria pelos dias de antes da mudança da escala aceita: quem a leva à proposta é o Refazer.
      assert.equal(await a.getByRole('link', { name: 'Montar a escala de novo' }).count(), 0, 'a desatualizada não se monta de novo');
      await conferirOPainel(a, await lerDoArmazem(a, 'documento'), mesC, naPropostaDeC);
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

    // ---- o construtor justo, num mês sem nada: o aparelho A monta, e o B marca uma ausência no meio
    await passo('construtor: #/modelo e #/montar abrem a mesma tela; o seletor oferece 12 meses a partir do de plantão e troca o mês com o foco nele', async () => {
      const { mesA, mesC } = proposta;
      const mesD = mesSeguinte(mesC);
      construtor.mesD = mesD;
      const documento = await lerDoArmazem(a, 'documento');
      assert.equal((await lerDoArmazem(a, 'aparelho')).eu, proposta.ana, 'o aparelho A está com Ana');
      await vigiarAvisos(a);
      const titulo = a.getByRole('heading', { level: 1, name: 'Montar a escala do mês' });
      const escolhaDoMes = a.getByLabel('Mês', { exact: true });
      // #/modelo, a rota da semana modelo, é apelido do construtor; sem mês, vale o do dia de plantão.
      await a.goto(`${base}#/modelo`);
      await titulo.waitFor();
      await esperarOMes(a, mesA);
      assert.equal(await escolhaDoMes.inputValue(), mesA, 'sem mês na rota, o do dia de plantão');
      assert.equal(await a.locator('nav a[aria-current="page"]').innerText(), 'Mês', 'o construtor acende o destino Mês');
      const oferecidos = [mesA];
      while (oferecidos.length < 12) oferecidos.push(mesSeguinte(oferecidos.at(-1)));
      assert.deepEqual(await escolhaDoMes.locator('option').evaluateAll((opcoes) => opcoes.map((opcao) => opcao.value)), oferecidos,
        'doze meses, a partir do de plantão');
      assert.deepEqual(await escolhaDoMes.locator('option').allInnerTexts(), oferecidos.map(tituloDe), 'cada um com o título do mês');
      await a.goto(`${base}#/modelo/${mesD}`);
      await esperarOMes(a, mesD);
      assert.equal(await escolhaDoMes.inputValue(), mesD, '#/modelo/<mês> abre o mês da rota');
      // O seletor troca o mês pela rota, e o foco continua nele (a troca de rota levaria o foco ao título).
      await a.goto(`${base}#/montar`);
      await esperarOMes(a, mesA);
      await escolhaDoMes.selectOption(mesD);
      await esperarAte(async () => new URL(a.url()).hash === `#/montar/${mesD}`, 'a rota passou ao mês escolhido');
      await esperarOMes(a, mesD);
      await esperarFoco(a, 'construtor-mes', 'depois de trocar o mês no seletor');
      assert.equal(await escolhaDoMes.inputValue(), mesD);
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesD), sugerirEscala(documento, mesD, AGORA).dias,
        'o mês sem proposta e sem escala aceita abre com a sugestão do domínio');
      assert.equal(await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesD)}` }).count(), 1, 'o primário diz o mês');
      await a.getByText(LEGENDA_DO_CONSTRUTOR).waitFor();
      // Sem faixa do mês, o lugar delas sai da grade: entre o campo do mês e o calendário fica só a folga da grade.
      assert.equal(await a.locator('.faixas-do-mes > *').count(), 0, 'o mês não tem faixa');
      assert.equal(await vaoEntre(a, '.campo:has(#construtor-mes)', '.calendario'), 24, 'o lugar vazio das faixas não abre folga');
    });

    await passo('construtor: tocar num dia o fixa (o alfinete, o rótulo, o aviso e o foco), também com "Ninguém"; o painel acompanha a escolha; cada mês guarda o seu rascunho', async () => {
      const { mesA } = proposta;
      const { mesD } = construtor;
      const { bruno, carla } = proposta;
      const documento = await lerDoArmazem(a, 'documento');
      const rascunho = { ...sugerirEscala(documento, mesD, AGORA).dias };
      // Um dia de Bruno vai para Carla, que não está ausente nele.
      const dia = diasDoMes(mesD).find((chave) => rascunho[chave] === bruno && !ausenteNoDia(documento, carla, chave));
      assert.ok(dia, 'a sugestão dá a Bruno um dia em que Carla pode ficar');
      const folha = a.locator('dialog.folha');
      await celulaDoDia(a, dia).click();
      await folha.getByRole('heading', { name: rotuloDoDia(dia) }).waitFor();
      // A folha comum: quem está no dia e de onde vem, e quem fica com o celular, com "Ninguém".
      await folha.getByText('Na sugestão: Bruno Reis.', { exact: true }).waitFor();
      await folha.getByRole('heading', { name: 'Quem fica com o celular' }).waitFor();
      await folha.getByRole('button', { name: /^Ninguém/ }).waitFor();
      assert.equal(await folha.getByRole('button', { name: 'Soltar este dia' }).count(), 0, 'o dia solto não oferece soltar');
      await capturar(a, '19a-construtor-folha-do-dia');
      await comAviso(a, `${maiuscula(diaCurto(dia))} fica com Carla. O dia ficou fixo.`, async () => {
        await folha.getByRole('button', { name: /^Carla Dias/ }).click();
        await folha.waitFor({ state: 'detached' });
      });
      // O calendário se redesenhou com o alfinete: o foco volta ao dia tocado, e não cai no <body>.
      await esperarFoco(a, `calendario-dia-${dia}`, 'depois de fixar o dia');
      const celula = celulaDoDia(a, dia);
      assert.notEqual(await celula.getAttribute('data-fixo'), null, 'o dia fixo é marcado');
      await conferirOAlfinete(a, dia);
      assert.ok((await celula.getAttribute('aria-label')).startsWith(`${rotuloDoDia(dia)}: Carla Dias. Fixo`), 'o rótulo diz a pessoa e "Fixo"');
      assert.equal(await a.locator('.calendario-dia[data-fixo]').count(), 1, 'só o dia tocado é fixo');
      rascunho[dia] = carla;
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesD), rascunho, 'só o dia tocado mudou');
      // O painel acompanha a escolha, sem esperar Sugerir de novo.
      await conferirOPainel(a, documento, mesD, rascunho);
      assert.equal(await a.getByRole('button', { name: 'Soltar os dias fixos' }).isEnabled(), true, 'com um dia fixo, há o que soltar');

      // "Ninguém" também fixa o dia.
      const vazio = diasDoMes(mesD).find((chave) => chave > dia && rascunho[chave] !== null);
      await escolherNoConstrutor(a, documento, vazio, null);
      await esperarFoco(a, `calendario-dia-${vazio}`, 'depois de fixar o dia com "Ninguém"');
      assert.ok((await celulaDoDia(a, vazio).getAttribute('aria-label')).startsWith(`${rotuloDoDia(vazio)}: ninguém. Fixo`), '"Ninguém" fixo');
      rascunho[vazio] = null;
      await conferirOPainel(a, documento, mesD, rascunho);
      await capturar(a, '19b-construtor-dias-fixos');

      // Cada mês guarda o seu rascunho: ir a outro mês pelo seletor e voltar não perde os dias fixos.
      const escolhaDoMes = a.getByLabel('Mês', { exact: true });
      await escolhaDoMes.selectOption(mesA);
      await esperarAte(async () => new URL(a.url()).hash === `#/montar/${mesA}`, 'a rota passou ao mês de plantão');
      await esperarOMes(a, mesA);
      await esperarFoco(a, 'construtor-mes', 'depois de trocar o mês');
      assert.equal(await a.locator('.calendario-dia[data-fixo]').count(), 0, 'o outro mês tem o rascunho dele, sem os fixos deste');
      await escolhaDoMes.selectOption(mesD);
      await esperarAte(async () => new URL(a.url()).hash === `#/montar/${mesD}`, 'a rota voltou ao mês do rascunho');
      await esperarOMes(a, mesD);
      assert.equal(await a.locator('.calendario-dia[data-fixo]').count(), 2, 'de volta, os dois dias continuam fixos');
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesD), rascunho, 'e o rascunho é o mesmo');
      Object.assign(construtor, { rascunho, fixos: { [dia]: carla, [vazio]: null } });
    });

    await passo('construtor: "Sugerir de novo" mantém os fixos e refaz o resto, igual ao domínio, e diz se algo mudou', async () => {
      const { mesD, fixos } = construtor;
      const documento = await lerDoArmazem(a, 'documento');
      const esperado = sugerirEscala(documento, mesD, AGORA, fixos).dias;
      const mudou = diasDoMes(mesD).some((dia) => esperado[dia] !== construtor.rascunho[dia]);
      const sugerir = a.getByRole('button', { name: 'Sugerir de novo' });
      await comAviso(a, mudou ? 'Sugestão refeita em volta de 2 dias fixos.' : 'A sugestão continua a mesma.', () => sugerir.click());
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesD), esperado, 'o calendário é a sugestão do domínio em volta dos fixos');
      for (const [dia, pessoa] of Object.entries(fixos)) {
        assert.equal(esperado[dia], pessoa, `${dia} continua com a escolha`);
        assert.notEqual(await celulaDoDia(a, dia).getAttribute('data-fixo'), null, `${dia} continua com o alfinete`);
      }
      assert.equal(await a.locator('.calendario-dia[data-fixo]').count(), 2);
      await esperarFoco(a, 'construtor-sugerir', 'depois de Sugerir de novo');
      await conferirOPainel(a, documento, mesD, esperado);
      // Sem nada mudado na escala, de novo dá o mesmo.
      await comAviso(a, 'A sugestão continua a mesma.', () => sugerir.click());
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesD), esperado);
      construtor.rascunho = esperado;
    });

    await passo('construtor: soltar um dia tira o alfinete e deixa a pessoa; "Soltar os dias fixos" solta o resto, fica desabilitado e o foco vai para Sugerir de novo', async () => {
      const { mesD, fixos, rascunho } = construtor;
      const documento = await lerDoArmazem(a, 'documento');
      const [primeiro, segundo] = Object.keys(fixos).sort();
      const nome = (id) => (id === null ? 'ninguém' : documento.pessoas[id].nome);
      const folha = a.locator('dialog.folha');
      await celulaDoDia(a, primeiro).click();
      await folha.getByText(`Fixo: ${nome(fixos[primeiro])}.`, { exact: true }).waitFor();
      await comAviso(a, `${maiuscula(diaCurto(primeiro))} deixou de ser fixo.`, async () => {
        await folha.getByRole('button', { name: 'Soltar este dia' }).click();
        await folha.waitFor({ state: 'detached' });
      });
      await esperarFoco(a, `calendario-dia-${primeiro}`, 'depois de soltar o dia');
      assert.equal(await celulaDoDia(a, primeiro).getAttribute('data-fixo'), null, 'o dia solto perde o alfinete');
      assert.equal((await celulaDoDia(a, primeiro).getAttribute('aria-label')).includes('Fixo'), false, 'e o "Fixo" do rótulo');
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesD), rascunho, 'soltar não muda a pessoa do dia');
      // O dia solto ficou com a escolha de antes, e não com a sugestão: a folha diz só quem está nele.
      await celulaDoDia(a, primeiro).click();
      await folha.getByText(`Neste dia: ${nome(fixos[primeiro])}.`, { exact: true }).waitFor();
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });

      const soltarTodos = a.getByRole('button', { name: 'Soltar os dias fixos' });
      await comAviso(a, `${maiuscula(diaCurto(segundo))} deixou de ser fixo.`, () => soltarTodos.click());
      assert.equal(await a.locator('.calendario-dia[data-fixo]').count(), 0, 'nenhum dia fixo');
      assert.equal(await soltarTodos.isDisabled(), true, 'sem dia fixo, o botão fica desabilitado');
      // O navegador tira o foco do botão desabilitado: ele vai para a ação seguinte, e não cai no <body>.
      await esperarFoco(a, 'construtor-sugerir', 'depois de soltar os dias fixos');
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesD), rascunho, 'e as pessoas continuam onde estavam');
    });

    await passo('construtor: o painel bate com balancoDoMes e fraseDoSaldo; com dias fixos demais para Ana, a faixa diz quem fica à frente; soltos, a faixa manda sugerir; sugerido de novo, o saldo volta', async () => {
      const { mesD } = construtor;
      const { ana, carla } = proposta;
      const documento = await lerDoArmazem(a, 'documento');
      const rascunho = { ...construtor.rascunho };
      await conferirOPainel(a, documento, mesD, rascunho);
      const faixaDoSaldo = a.locator('#construtor-saldo-alerta');
      assert.equal(await faixaDoSaldo.innerText(), '', 'com a sugestão, a diferença não passa de 3 dias');
      // Os dias de Carla vão para Ana, um a um, até a diferença passar de 3 dias.
      const deCarla = diasDoMes(mesD).filter((dia) => rascunho[dia] === carla && !ausenteNoDia(documento, ana, dia));
      let balanco = balancoDoMes(documento, mesD, rascunho);
      const fixados = [];
      while (diferencaDoBalanco(balanco).diferenca <= 3 * balanco.unidade) {
        const dia = deCarla[fixados.length];
        assert.ok(dia, 'Carla tem dias que Ana pode pegar');
        await escolherNoConstrutor(a, documento, dia, ana);
        rascunho[dia] = ana;
        fixados.push(dia);
        balanco = balancoDoMes(documento, mesD, rascunho);
      }
      assert.ok(fixados.length >= 2, 'mais de um dia, para "Soltar os dias fixos" falar no plural');
      await conferirOPainel(a, documento, mesD, rascunho);
      const { frente, atras, diferenca } = diferencaDoBalanco(balanco);
      assert.equal(frente, ana, 'Ana, com os dias fixos, fica à frente');
      const [deFrente, deTras] = [documento.pessoas[frente].nome.split(' ')[0], documento.pessoas[atras].nome.split(' ')[0]];
      const quanto = quantosDias(diferenca, balanco.unidade);
      await faixaDoSaldo.locator('.faixa-alerta').getByText(
        `Com os dias fixos, ${deFrente} fica ${quanto} à frente de ${deTras}. Solte alguns dias de ${deFrente} e toque em Sugerir de novo.`, { exact: true }).waitFor();
      assert.deepEqual(await regioesDaProposta(a), TRES_REGIOES_VIVAS, 'com a faixa, ainda três regiões vivas, nenhuma dentro de outra');
      await capturar(a, '19c-construtor-saldo-com-faixa');

      // Soltos, os dias continuam com Ana: a faixa manda sugerir, sem dizer que é a sugestão.
      await comAviso(a, `${fixados.length} dias deixaram de ser fixos.`, () => a.getByRole('button', { name: 'Soltar os dias fixos' }).click());
      await faixaDoSaldo.getByText(`${deFrente} fica ${quanto} à frente de ${deTras} neste mês. Toque em Sugerir de novo para dividir os dias pelo saldo.`, { exact: true }).waitFor();
      await conferirOPainel(a, documento, mesD, rascunho);

      // Sugerido de novo, sem fixos, o mês volta à sugestão do domínio, e a faixa sai.
      const esperado = sugerirEscala(documento, mesD, AGORA).dias;
      await comAviso(a, 'Sugestão refeita, sem dias fixos.', () => a.getByRole('button', { name: 'Sugerir de novo' }).click());
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesD), esperado);
      const final = await conferirOPainel(a, documento, mesD, esperado);
      assert.ok(diferencaDoBalanco(final).diferenca <= 3 * final.unidade, 'a sugestão deixa a diferença em até 3 dias');
      await esperarAte(async () => (await faixaDoSaldo.innerText()) === '', 'a faixa do saldo saiu');
      construtor.rascunho = esperado;
    });

    await passo('construtor: uma ausência marcada no aparelho B depois do rascunho faz "Propor" recusar com a frase do plano, sem gravar', async () => {
      const { mesD, rascunho } = construtor;
      const { bruno } = proposta;
      // Bruno, no aparelho B, marca que está indisponível num dia que o rascunho de A dá a ele.
      const dia = diasDoMes(mesD).find((chave) => rascunho[chave] === bruno);
      assert.ok(dia, 'o rascunho dá a Bruno algum dia');
      assert.equal((await lerDoArmazem(b, 'aparelho')).eu, bruno, 'o aparelho B está com Bruno');
      await b.goto(`${base}#/ausencias/nova`);
      await b.getByLabel('Indisponível').check();
      await b.getByLabel('Início').fill(dia);
      await b.getByLabel('Fim', { exact: true }).fill(dia);
      await b.getByRole('button', { name: 'Salvar ausência' }).click();
      await b.getByRole('heading', { level: 1, name: 'Ausências' }).waitFor();
      await esperarSemPendencia(b, 'a ausência de Bruno subiu');
      // A sincroniza: a ausência chega, e o construtor (um formulário) não se redesenha sozinho.
      await esperarAte(async () => {
        await sincronizar(a);
        return ausenteNoDia(await lerDoArmazem(a, 'documento'), bruno, dia);
      }, 'a ausência de Bruno chegou ao aparelho A', 20_000);
      await esperarSemPendencia(a, 'A sem nada para subir');
      assert.equal(await a.getByRole('heading', { level: 1, name: 'Montar a escala do mês' }).count(), 1, 'A continua no construtor');
      assert.deepEqual(await pessoasDoCalendario(a, await lerDoArmazem(a, 'documento'), mesD), rascunho, 'com o rascunho de antes');
      assert.equal(await celulaDoDia(a, dia).getAttribute('data-ausencia'), null, 'e sem o ponto no dia, que a sincronia não desenhou');

      const antes = await lerDoArmazem(a, 'documento');
      const sincroniaAntes = await lerDoArmazem(a, 'sincronia');
      const propor = a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesD)}` });
      await propor.click();
      const regiao = a.locator('#construtor-resultado');
      await regiao.locator('.faixa-alerta').getByText(
        `Bruno marcou que está indisponível em ${diaCurto(dia)} depois que você montou o mês. Toque em Sugerir de novo para refazer esse dia.`, { exact: true }).waitFor();
      // A tela, que a sincronia não redesenhou, passa a mostrar a ausência no dia que a recusa cita, com a mesma pessoa.
      assert.notEqual(await celulaDoDia(a, dia).getAttribute('data-ausencia'), null, 'o dia citado ganha o ponto');
      assert.match(await celulaDoDia(a, dia).getAttribute('aria-label'), /Ausentes: Bruno Reis \(indisponível\)/, 'e o rótulo diz quem está ausente');
      assert.deepEqual(await pessoasDoCalendario(a, antes, mesD), rascunho, 'a recusa não muda o rascunho');
      assert.deepEqual(await lerDoArmazem(a, 'documento'), antes, 'a recusa não grava nada');
      assert.deepEqual(await lerDoArmazem(a, 'sincronia'), sincroniaAntes, 'nem deixa nada para subir');
      assert.equal(antes.propostas[mesD], undefined, 'o mês continua sem proposta');
      assert.equal(await a.getByRole('heading', { level: 1, name: 'Montar a escala do mês' }).count(), 1, 'e a tela fica');
      await esperarFoco(a, 'construtor-propor', 'depois da recusa, no botão tocado');
      assert.deepEqual(await regioesDaProposta(a), TRES_REGIOES_VIVAS, 'a recusa entra numa região viva que já existia');
      await capturar(a, '19d-construtor-propor-recusado');
    });

    await passo('construtor: sem espaço, "Propor" diz que não guardou, sem gravar nem avisar, e o foco volta ao botão; com espaço, grava a sugestão de agora, avisa e leva à proposta; montar de novo começa pela proposta', async () => {
      const { mesD } = construtor;
      const { ana } = proposta;
      const documento = await lerDoArmazem(a, 'documento');
      const esperado = sugerirEscala(documento, mesD, AGORA).dias;
      await comAviso(a, 'Sugestão refeita, sem dias fixos.', () => a.getByRole('button', { name: 'Sugerir de novo' }).click());
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesD), esperado, 'Sugerir de novo refaz o dia de quem ficou ausente');
      assert.equal(await a.locator('#construtor-resultado').innerText(), '', 'e tira a recusa, que já não vale');

      // Sem espaço no aparelho, a falha fica junto do botão, nenhum aviso de "salva" sai, nada é gravado, a tela fica, e o
      // foco volta ao botão: a falha de verdade chega depois de um quadro, quando o navegador já tirou o foco do botão
      // desabilitado (falharProximaGravacao).
      const propor = a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesD)}` });
      await esperarSemPendencia(a, 'A sem nada para subir');
      await falharProximaGravacao(a, 'documento');
      const avisosAntes = (await avisosVistos(a)).length;
      await propor.click();
      await a.locator('#construtor-resultado .faixa-perigo').getByText(
        'Não foi possível guardar a proposta neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.', { exact: true }).waitFor();
      assert.deepEqual((await avisosVistos(a)).slice(avisosAntes), [], 'salvar antes de anunciar: sem espaço, nenhum "Proposta salva"');
      assert.deepEqual(await lerDoArmazem(a, 'documento'), documento, 'sem espaço, nada é gravado');
      assert.equal(await a.getByRole('heading', { level: 1, name: 'Montar a escala do mês' }).count(), 1, 'a tela fica, com o rascunho');
      assert.equal(await propor.isEnabled(), true, 'o botão volta, para tentar de novo');
      await esperarFoco(a, 'construtor-propor', 'depois da falha ao guardar a proposta');
      assert.deepEqual(await regioesDaProposta(a), TRES_REGIOES_VIVAS, 'a falha entra numa região viva que já existia');

      await comAviso(a, `Proposta de ${nomeDoMes(mesD)} salva. Ela vale quando todos com dia no mês aceitarem.`,
        () => a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesD)}` }).click());
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesD).toLocaleLowerCase('pt-BR')}` }).waitFor();
      // A rota mudou: o foco vai para o título da proposta, e não cai no <body>.
      await esperarFoco(a, 'H1', 'depois de propor');
      const depois = await lerDoArmazem(a, 'documento');
      assert.deepEqual(depois.propostas[mesD].dias, esperado, 'o gravado é o rascunho, a sugestão do domínio');
      assert.equal(depois.propostas[mesD].estado, 'pendente');
      assert.equal(depois.propostas[mesD].autor, ana);
      assert.ok(depois.aceites[`${mesD}/${ana}`], 'quem propõe conta como tendo aceitado');
      assert.equal(canonico(depois.dias), canonico(documento.dias), 'propor não muda a escala aceita');

      // Montar de novo começa pela proposta.
      await a.goto(`${base}#/montar/${mesD}`);
      await esperarOMes(a, mesD);
      const estaAqui = `${maiuscula(nomeDoMes(mesD))} já tem uma proposta esperando aceite: ela está aqui para você mudar. Propor de novo põe a nova no lugar dela.`;
      await a.getByText(estaAqui, { exact: true }).waitFor();
      assert.deepEqual(await pessoasDoCalendario(a, depois, mesD), depois.propostas[mesD].dias, 'o rascunho começa pelos dias da proposta');
      // Sugerir de novo refaz o rascunho pela sugestão: a proposta já não é o que ele mostra, e a faixa diz só que ela espera aceite.
      await a.getByRole('button', { name: 'Sugerir de novo' }).click();
      await a.getByText(`${maiuscula(nomeDoMes(mesD))} já tem uma proposta esperando aceite. Propor de novo põe a nova no lugar dela.`, { exact: true }).waitFor();
      assert.equal(await a.getByText(estaAqui, { exact: true }).count(), 0, 'a faixa acompanha o rascunho');
      assert.deepEqual(await regioesDaProposta(a), TRES_REGIOES_VIVAS, 'a faixa não é região viva');

      // Os passos seguintes contam com o mês sem proposta: ela é descartada, depois de subir.
      await esperarSemPendencia(a, 'a proposta subiu');
      await a.goto(`${base}#/proposta/${mesD}`);
      await a.getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.locator('dialog.dialogo').getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.getByText(`A proposta de ${nomeDoMes(mesD)} foi descartada. Para mudar ${nomeDoMes(mesD)}, monte outra proposta.`).waitFor();
      await convergir('os dois aparelhos depois do construtor');
    });

    await passo('construtor: o rascunho sobrevive a outra tela, com os fixos e as pessoas, e a versão nova da proposta, de outro aparelho, não o troca calada; "Cancelar" o descarta, e montar de novo começa do zero, pela versão nova', async () => {
      const mesE = mesSeguinte(construtor.mesD);
      const { bruno, carla } = proposta;
      const doMes = nomeDoMes(mesE);
      const titulo = `Proposta de ${tituloDe(mesE).toLocaleLowerCase('pt-BR')}`;
      const ESTA_AQUI = `${maiuscula(doMes)} já tem uma proposta esperando aceite: ela está aqui para você mudar. Propor de novo põe a nova no lugar dela.`;
      const ESPERA = `${maiuscula(doMes)} já tem uma proposta esperando aceite. Propor de novo põe a nova no lugar dela.`;
      const naVersao = (versao) => async () => {
        await sincronizar(a);
        const chegou = (await lerDoArmazem(a, 'documento')).propostas[mesE];
        return chegou?.t === versao.t && chegou?.por === versao.por;
      };
      await vigiarAvisos(b);

      // B propõe o mês, e a proposta (a versão 1) chega a A.
      await b.goto(`${base}#/montar/${mesE}`);
      await esperarOMes(b, mesE);
      await b.getByRole('button', { name: `Propor a escala de ${doMes}` }).click();
      await b.getByRole('heading', { level: 1, name: titulo }).waitFor();
      await esperarSemPendencia(b, 'a proposta de B subiu');
      const versao1 = (await lerDoArmazem(b, 'documento')).propostas[mesE];
      await esperarAte(naVersao(versao1), 'a proposta de B chegou a A', 20_000);

      // A monta o mês, que começa pela proposta, e fixa dois dias de dois dígitos.
      await a.goto(`${base}#/montar/${mesE}`);
      await esperarOMes(a, mesE);
      await a.getByText(ESTA_AQUI, { exact: true }).waitFor();
      let documento = await lerDoArmazem(a, 'documento');
      const rascunho = { ...comecarRascunho(documento, mesE, AGORA).rascunho.dias };
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesE), rascunho, 'o rascunho começa pela proposta de B');
      const doisDigitos = diasDoMes(mesE).filter((dia) => Number(dia.slice(8)) >= 10);
      const comCarla = doisDigitos.find((dia) => rascunho[dia] !== null && rascunho[dia] !== carla && !ausenteNoDia(documento, carla, dia));
      const semNinguem = doisDigitos.find((dia) => dia > comCarla && rascunho[dia] !== null);
      assert.ok(comCarla && semNinguem, 'o mês tem dois dias de dois dígitos para fixar');
      await escolherNoConstrutor(a, documento, comCarla, carla);
      await escolherNoConstrutor(a, documento, semNinguem, null);
      Object.assign(rascunho, { [comCarla]: carla, [semNinguem]: null });
      for (const dia of [comCarla, semNinguem]) await conferirOAlfinete(a, dia);
      await capturar(a, '19e-construtor-fixos-de-dois-digitos');

      // Outra tela, e de volta: o rascunho é o mesmo, com os dois dias fixos, e a proposta continua nele.
      await a.locator('nav').getByRole('link', { name: 'Pessoas' }).click();
      await a.getByRole('heading', { level: 1, name: 'Pessoas' }).waitFor();
      await a.goto(`${base}#/montar/${mesE}`);
      await esperarOMes(a, mesE);
      assert.deepEqual(await fixosDoCalendario(a), [comCarla, semNinguem], 'de volta, os dois dias continuam fixos');
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesE), rascunho, 'e com as mesmas pessoas');
      await conferirOPainel(a, documento, mesE, rascunho);
      await a.getByText(ESTA_AQUI, { exact: true }).waitFor();

      // A sai de novo e, nesse meio tempo, B dá um dia a Bruno e substitui a proposta (a versão 2), que chega a A.
      await a.locator('nav').getByRole('link', { name: 'Pessoas' }).click();
      await a.getByRole('heading', { level: 1, name: 'Pessoas' }).waitFor();
      await b.goto(`${base}#/montar/${mesE}`);
      await esperarOMes(b, mesE);
      const deB = await lerDoArmazem(b, 'documento');
      const paraBruno = diasDoMes(mesE).find((dia) => ![comCarla, semNinguem].includes(dia) && rascunho[dia] !== null && rascunho[dia] !== bruno
        && !ausenteNoDia(deB, bruno, dia));
      await escolherNoConstrutor(b, deB, paraBruno, bruno);
      await b.getByRole('button', { name: `Propor a escala de ${doMes}` }).click();
      await b.locator('dialog.dialogo').getByRole('button', { name: 'Substituir a proposta' }).click();
      await b.getByRole('heading', { level: 1, name: titulo }).waitFor();
      await esperarSemPendencia(b, 'a versão 2 subiu');
      const versao2 = (await lerDoArmazem(b, 'documento')).propostas[mesE];
      assert.equal(versao2.dias[paraBruno], bruno, 'a versão 2 dá o dia a Bruno');
      await esperarAte(naVersao(versao2), 'a versão 2 chegou a A', 20_000);

      // A volta: o rascunho não foi trocado pela versão 2, e a faixa não diz que ela está aqui.
      await a.goto(`${base}#/montar/${mesE}`);
      await esperarOMes(a, mesE);
      await a.getByText(ESPERA, { exact: true }).waitFor();
      assert.equal(await a.getByText(ESTA_AQUI, { exact: true }).count(), 0, 'a versão 2 não está no rascunho, e a faixa não diz que está');
      documento = await lerDoArmazem(a, 'documento');
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesE), rascunho, 'o rascunho continua o de antes, sem o dia de Bruno');
      assert.deepEqual(await fixosDoCalendario(a), [comCarla, semNinguem], 'e com os dois dias fixos');

      // "Cancelar" descarta o rascunho do mês e volta a Mês; montar de novo começa do zero, pela versão 2, sem fixos.
      await a.getByRole('link', { name: 'Cancelar', exact: true }).click();
      await esperarAte(async () => new URL(a.url()).hash === `#/mes/${mesE}`, 'Cancelar leva a Mês');
      await a.getByRole('heading', { level: 1, name: tituloDe(mesE) }).waitFor();
      await a.goto(`${base}#/montar/${mesE}`);
      await esperarOMes(a, mesE);
      await a.getByText(ESTA_AQUI, { exact: true }).waitFor();
      assert.deepEqual(await fixosDoCalendario(a), [], 'nenhum dia fixo');
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesE), comecarRascunho(documento, mesE, AGORA).rascunho.dias,
        'o rascunho começa de novo, pela versão 2');

      // Os passos seguintes contam com o mês sem proposta: ela é descartada, depois de subir.
      await a.goto(`${base}#/proposta/${mesE}`);
      await a.getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.locator('dialog.dialogo').getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.getByText(`A proposta de ${doMes} foi descartada. Para mudar ${doMes}, monte outra proposta.`).waitFor();
      await convergir('os dois aparelhos depois do rascunho que sobreviveu');
    });

    await passo('proposta: o painel "Como fica o saldo", só de leitura, bate com balancoDoMes; com dias demais para Ana, mudados um a um pela folha comum, a faixa diz quem fica à frente sem falar de fixos nem de sugerir; "Montar a escala de novo" leva ao construtor com os dias da proposta', async () => {
      // Um mês que nenhum passo montou neste aparelho: sem rascunho na memória do construtor, ele começa pela proposta.
      const mesF = mesSeguinte(mesSeguinte(construtor.mesD));
      const { ana, bruno, carla } = proposta;
      const doMes = nomeDoMes(mesF);
      const primeiro = (documento, id) => documento.pessoas[id].nome.split(' ')[0];
      await vigiarAvisos(a);
      await a.goto(`${base}#/montar/${mesF}`);
      await esperarOMes(a, mesF);
      await a.getByRole('button', { name: `Propor a escala de ${doMes}` }).click();
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesF).toLocaleLowerCase('pt-BR')}` }).waitFor();
      let documento = await lerDoArmazem(a, 'documento');
      assert.equal(documento.propostas[mesF].estado, 'pendente', 'os outros têm dias no mês: a proposta espera aceite');
      const dias = { ...documento.propostas[mesF].dias };
      const painel = painelDoSaldo(a);
      let balanco = await conferirOPainel(a, documento, mesF, dias);
      assert.equal(await painel.locator('.faixa').count(), faixaDaProposta(documento, balanco) ? 1 : 0, 'a faixa só passa de 3 dias');

      const folha = a.locator('dialog.folha');
      const deCarla = diasDoMes(mesF).filter((dia) => dias[dia] === carla && !ausenteNoDia(documento, ana, dia));

      // Escolher na folha quem já está no dia não grava nada, não deixa nada para subir, não avisa, e o foco volta ao dia.
      // O "não avisa" se prova depois, pela primeira edição de verdade: as edições passam pela fila do estado, na ordem, e
      // o aviso de uma que tivesse sido feita aqui sairia antes do aviso dela.
      await esperarSemPendencia(a, 'a proposta subiu');
      await vigiarAvisos(a);
      const intacto = await lerDoArmazem(a, 'documento');
      await celulaDoDia(a, deCarla[0]).click();
      await folha.getByRole('heading', { name: rotuloDoDia(deCarla[0]) }).waitFor();
      await folha.getByRole('button', { name: /^Carla Dias/ }).click();
      await folha.waitFor({ state: 'detached' });
      await esperarFoco(a, `calendario-dia-${deCarla[0]}`, 'depois de escolher quem já estava no dia');
      assert.deepEqual(await lerDoArmazem(a, 'documento'), intacto, 'escolher quem já está no dia não grava nada');
      assert.equal((await lerDoArmazem(a, 'sincronia')).pendente, false, 'nem deixa nada para subir');

      // Os dias de Carla vão para Ana, um a um, pela folha comum, até Ana ficar mais de 3 dias à frente.
      const mudados = [];
      do {
        const dia = deCarla[mudados.length];
        assert.ok(dia, 'Carla tem dias que Ana pode pegar');
        await celulaDoDia(a, dia).click();
        await folha.getByRole('heading', { name: rotuloDoDia(dia) }).waitFor();
        await folha.getByText(`Na proposta: ${documento.pessoas[carla].nome}. Na escala aceita: ninguém.`, { exact: true }).waitFor();
        await folha.getByRole('heading', { name: 'Quem fica com o celular', exact: true }).waitFor();
        assert.equal(await folha.getByRole('button', { name: 'Soltar este dia' }).count(), 0, 'a proposta não tem dia fixo para soltar');
        await comAviso(a, `${maiuscula(diaCurto(dia))} fica com Ana na proposta.`, async () => {
          await folha.getByRole('button', { name: /^Ana Lima/ }).click();
          await folha.waitFor({ state: 'detached' });
        });
        await esperarFoco(a, 'proposta-meus-dias', 'depois de escolher o dia na folha da proposta');
        if (mudados.length === 0) {
          assert.deepEqual(await avisosVistos(a), [`${maiuscula(diaCurto(dia))} fica com Ana na proposta.`],
            'o único aviso é o desta edição: escolher quem já estava no dia não avisou nada');
        }
        dias[dia] = ana;
        mudados.push(dia);
        documento = await lerDoArmazem(a, 'documento');
        assert.deepEqual(documento.propostas[mesF].dias, dias, 'a folha mudou só o dia escolhido, na hora');
        balanco = balancoDoMes(documento, mesF, dias);
      } while (diferencaDoBalanco(balanco).diferenca <= 3 * balanco.unidade || diferencaDoBalanco(balanco).frente !== ana);
      assert.equal(await a.locator('.calendario-dia[data-fixo]').count(), 0, 'a proposta não tem alfinete');

      // O painel acompanha a proposta, e a faixa é a da proposta: quem fica à frente, sem mandar soltar nem sugerir.
      await conferirOPainel(a, documento, mesF, dias);
      const { atras, diferenca } = diferencaDoBalanco(balanco);
      const quanto = quantosDias(diferenca, balanco.unidade);
      const frase = `Com esta proposta, Ana fica ${quanto} à frente de ${primeiro(documento, atras)} neste mês. A diferença passa para o saldo dos próximos.`;
      assert.equal(faixaDaProposta(documento, balanco), frase, 'a régua do teste dá a frase do plano');
      await painel.locator('.faixa-alerta').getByText(frase, { exact: true }).waitFor();
      assert.equal(await painel.locator('.faixa').count(), 1, 'uma faixa só');
      assert.doesNotMatch(await painel.innerText(), /fixo|Solte|Sugerir/, 'o painel da proposta não fala de dias fixos nem de sugerir');
      assert.equal(await painel.locator('button, a').count(), 0, 'o painel da proposta só se lê');
      assert.deepEqual(await regioesDaProposta(a), UMA_REGIAO_VIVA, 'com a faixa, a proposta continua com uma região viva só');
      await capturar(a, '20a-proposta-painel-com-faixa');

      // "Montar a escala de novo" abre o construtor no mês, com os dias da proposta, sem fixo, e o mesmo saldo.
      await a.getByRole('link', { name: 'Montar a escala de novo', exact: true }).click();
      await esperarAte(async () => new URL(a.url()).hash === `#/montar/${mesF}`, '"Montar a escala de novo" leva ao construtor do mês');
      await esperarOMes(a, mesF);
      await a.getByText(`${maiuscula(doMes)} já tem uma proposta esperando aceite: ela está aqui para você mudar. Propor de novo põe a nova no lugar dela.`,
        { exact: true }).waitFor();
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesF), dias, 'o construtor começa pelos dias da proposta');
      assert.deepEqual(await fixosDoCalendario(a), [], 'e nenhum dia começa fixo');
      await conferirOPainel(a, documento, mesF, dias);
      await a.locator('#construtor-saldo-alerta').getByText(
        `Ana fica ${quanto} à frente de ${primeiro(documento, atras)} neste mês. Toque em Sugerir de novo para dividir os dias pelo saldo.`, { exact: true }).waitFor();
      await capturar(a, '20b-construtor-pela-proposta');

      // Um rascunho velho na memória: Ana fixa um dia nele, volta à proposta sem propor nem cancelar, e muda nela um dia.
      const fixado = diasDoMes(mesF).find((dia) => dias[dia] === ana && !ausenteNoDia(documento, bruno, dia));
      await escolherNoConstrutor(a, documento, fixado, bruno);
      assert.deepEqual(await fixosDoCalendario(a), [fixado]);
      await a.goto(`${base}#/proposta/${mesF}`);
      const editado = diasDoMes(mesF).find((dia) => dia !== fixado && dias[dia] === bruno && !ausenteNoDia(documento, carla, dia));
      await comAviso(a, `${maiuscula(diaCurto(editado))} fica com Carla na proposta.`, async () => {
        await celulaDoDia(a, editado).click();
        await folha.getByRole('button', { name: /^Carla Dias/ }).click();
        await folha.waitFor({ state: 'detached' });
      });
      dias[editado] = carla;
      // "Montar a escala de novo" encontra o rascunho velho, com o alfinete, e a faixa diz que a proposta não está nele e
      // oferece começar por ela (discreto).
      await a.getByRole('link', { name: 'Montar a escala de novo', exact: true }).click();
      await esperarOMes(a, mesF);
      await a.getByText(`${maiuscula(doMes)} já tem uma proposta esperando aceite. Propor de novo põe a nova no lugar dela.`, { exact: true }).waitFor();
      assert.deepEqual(await fixosDoCalendario(a), [fixado], 'o rascunho velho, com o dia fixo');
      const comecar = a.getByRole('button', { name: 'Começar pela proposta', exact: true });
      assert.match(await comecar.getAttribute('class'), /\bbotao-discreto\b/, '"Começar pela proposta" é discreto');
      assert.equal(await a.locator('main .botao-primario').count(), 1, 'e a tela continua com um primário só');
      await capturar(a, '20c-construtor-rascunho-velho');
      // Começar pela proposta: o calendário é o da proposta de agora, sem alfinete, e o foco vai para o título.
      await comAviso(a, `O rascunho de ${doMes} recomeçou pela proposta.`, () => comecar.click());
      await esperarFoco(a, 'H1', 'depois de começar pela proposta');
      await a.getByText(`${maiuscula(doMes)} já tem uma proposta esperando aceite: ela está aqui para você mudar. Propor de novo põe a nova no lugar dela.`,
        { exact: true }).waitFor();
      documento = await lerDoArmazem(a, 'documento');
      assert.deepEqual(documento.propostas[mesF].dias, dias, 'a régua: a proposta de agora tem a edição');
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesF), dias, 'o calendário é o da proposta de agora');
      assert.deepEqual(await fixosDoCalendario(a), [], 'sem alfinete');
      assert.equal(await comecar.count(), 0, 'o botão sai com a faixa que o tinha');

      // Os passos seguintes contam com o mês sem rascunho e sem proposta.
      await a.getByRole('link', { name: 'Cancelar', exact: true }).click();
      await esperarAte(async () => new URL(a.url()).hash === `#/mes/${mesF}`, 'Cancelar leva a Mês');
      await a.goto(`${base}#/proposta/${mesF}`);
      await a.getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.locator('dialog.dialogo').getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.getByText(`A proposta de ${doMes} foi descartada. Para mudar ${doMes}, monte outra proposta.`).waitFor();
      await convergir('os dois aparelhos depois do painel da proposta');
    });

    await passo('proposta: num mês que o construtor não monta (o que já passou, ou depois dos doze), a tela vazia não oferece montar a escala', async () => {
      const { mesA } = proposta;
      const documento = await lerDoArmazem(a, 'documento');
      const antes = mesAnterior(mesA);
      const doze = [mesA];
      while (doze.length < 13) doze.push(mesSeguinte(doze.at(-1)));
      // [o mês, se o construtor o monta]: o anterior ao de plantão, o último dos doze e o seguinte a ele, nenhum com proposta.
      for (const [mes, monta] of [[antes, false], [doze[11], true], [doze[12], false]]) {
        assert.equal(documento.propostas[mes], undefined, `${mes} não tem proposta`);
        await a.goto(`${base}#/proposta/${mes}`);
        await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mes).toLocaleLowerCase('pt-BR')}` }).waitFor();
        await a.getByText(`${maiuscula(nomeDoMes(mes))} não tem proposta neste aparelho.`, { exact: false }).waitFor();
        assert.equal(await a.getByRole('link', { name: 'Montar a escala do mês' }).count(), monta ? 1 : 0,
          `${mes}: ${monta ? 'o construtor monta o mês, e a tela oferece' : 'o construtor não monta o mês, e a tela não oferece'} montar a escala`);
      }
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

    await passo('refazer com quem saiu do revezamento: os dias de Carla vão para a sugestão justa, e a frase diz quem fica com quais', async () => {
      const { ana, carla, mesC } = proposta;
      // A proposta de mesC volta a esperar aceite com os dias que tinha, entre eles os de Carla, que acabou de sair. O
      // estado entra direto no armazém, feito por salvarProposta, com A sem nada esperando para subir: nenhuma tela põe
      // num mês quem já saiu do revezamento.
      await esperarAte(async () => (await lerDoArmazem(a, 'sincronia')).pendente === false, 'A sem nada esperando para subir', 15_000);
      const antes = await lerDoArmazem(a, 'documento');
      const { horaPassagem } = ajustesDe(antes);
      const dias = antes.propostas[mesC].dias;
      const deCarla = diasDoMes(mesC).filter((dia) => dias[dia] === carla && !diaEncerrado(dia, AGORA, horaPassagem));
      assert.ok(deCarla.length > 0, 'a proposta de mesC tinha dias de Carla pela frente');
      const plantado = salvarProposta(antes, mesC, dias, ana, AGORA, proximoCarimbo(maiorCarimbo(antes), AGORA.getTime(), 'e2e'));
      const conflitos = situacaoDaProposta(plantado, mesC, AGORA).conflitos;
      assert.deepEqual(conflitos.filter((conflito) => conflito.motivo !== 'ausente').map((conflito) => conflito.dia), deCarla,
        'os dias de Carla são os conflitos de quem saiu');
      await gravarNoArmazem(a, 'documento', plantado);
      await a.reload();
      await a.goto(`${base}#/proposta/${mesC}`);
      await a.getByText(`Carla saiu do revezamento e continua com ${listarDias(deCarla)} na proposta.`).waitFor();
      await a.getByText('Toque no dia para escolher outra pessoa, ou refaça a proposta: os dias de quem não pode ficar com eles vão para quem está mais atrás no saldo.').waitFor();
      await a.getByRole('button', { name: 'Refazer a proposta' }).click();
      const regiao = a.locator('#proposta-avisos');
      await regiao.getByText('Proposta refeita com a escala aceita de agora.').waitFor();
      const refeita = await lerDoArmazem(a, 'documento');
      const novos = refeita.propostas[mesC].dias;
      // Cada dia de Carla vai para quem a sugestão escolheu, e a frase diz quem fica com quais; sem ninguém, só se todos
      // estão ausentes nele.
      const porQuem = new Map();
      for (const dia of deCarla) porQuem.set(novos[dia], [...(porQuem.get(novos[dia]) ?? []), dia]);
      assert.equal(porQuem.has(carla), false, 'nenhum dia fica com Carla');
      for (const [pessoa, seus] of porQuem) {
        const frase = pessoa === null
          ? `Carla saiu do revezamento: ${listarDias(seus)} ${seus.length === 1 ? 'fica' : 'ficam'} sem ninguém.`
          : `Carla saiu do revezamento: ${refeita.pessoas[pessoa].nome.split(' ')[0]} fica com ${listarDias(seus)}.`;
        await regiao.getByText(frase).waitFor();
      }
      assert.ok([...porQuem.keys()].some((pessoa) => pessoa !== null), 'a sugestão deu algum dia de Carla a alguém');
      assert.deepEqual(situacaoDaProposta(refeita, mesC, AGORA).conflitos.filter((conflito) => conflito.motivo !== 'ausente'), [],
        'refeita, ninguém fora do revezamento fica com dia');
      await capturar(a, '16b-refazer-com-quem-saiu');
      // Os passos seguintes contam com a proposta de mesC descartada, como estava antes deste.
      await a.getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.locator('dialog.dialogo').getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.getByText(`A proposta de ${nomeDoMes(mesC)} foi descartada. Para mudar ${nomeDoMes(mesC)}, monte outra proposta.`).waitFor();
    });

    await passo('construtor: uma troca aceita no aparelho B depois do rascunho faz o Propor recusar com a frase, sem gravar; depois de "Sugerir de novo", o Propor grava, e a troca continua na proposta', async () => {
      const { ana, bruno, mesB } = proposta;
      const doMes = nomeDoMes(mesB);
      // A página recarregou no passo de antes: a memória do construtor está vazia, e o mês começa pela escala aceita.
      let documento = await lerDoArmazem(a, 'documento');
      assert.equal(situacaoDaProposta(documento, mesB, AGORA).estado, 'efetiva', 'o mês tem escala aceita, e nenhuma proposta esperando');
      assert.equal((await lerDoArmazem(b, 'aparelho')).eu, bruno, 'o aparelho B está com Bruno');
      await vigiarAvisos(a);
      await a.goto(`${base}#/montar/${mesB}`);
      await esperarOMes(a, mesB);
      const { rascunho } = comecarRascunho(documento, mesB, AGORA);
      assert.equal(rascunho.origem, 'aceita');
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesB), rascunho.dias, 'o rascunho começa pela escala aceita');
      // Um dia de Ana e um de Bruno, como na escala aceita, que eles podem trocar: nenhum dos dois ausente no dia do outro,
      // e nenhum dos dias num pedido que ainda espera resposta (a folha do dia não oferece trocar um dia assim).
      const { horaPassagem } = ajustesDe(documento);
      const emPedido = new Set(Object.values(documento.pedidos).filter((pedido) => pedido.estado === 'pendente')
        .flatMap((pedido) => [...pedido.entrega, ...pedido.recebe]));
      const abertos = diasDoMes(mesB).filter((dia) => !diaEncerrado(dia, AGORA, horaPassagem) && !emPedido.has(dia));
      const comoNaEscala = (dia, pessoa) => documento.dias[dia]?.p === pessoa && rascunho.dias[dia] === pessoa;
      const diaDeAna = abertos.find((dia) => comoNaEscala(dia, ana) && !ausenteNoDia(documento, bruno, dia));
      const diaDeBruno = abertos.find((dia) => comoNaEscala(dia, bruno) && !ausenteNoDia(documento, ana, dia));
      assert.ok(diaDeAna && diaDeBruno, 'Ana e Bruno têm dias que podem trocar');

      // Ana pede a troca em Mês (o rascunho fica na memória do construtor), e Bruno a aceita no aparelho B.
      await tocarNoDia(a, diaDeAna);
      await a.locator('dialog.folha').getByRole('button', { name: 'Trocar com outro dia' }).click();
      await a.getByText(`Toque no dia de outra pessoa que vai trocar com ${diaCurto(diaDeAna)}.`).waitFor();
      await tocarNoDia(a, diaDeBruno);
      await a.getByRole('heading', { level: 1, name: 'Pedido de troca' }).waitFor();
      const id = idDoPedido(a);
      await esperarSemPendencia(a, 'o pedido subiu');
      await b.goto(`${base}#/pedido/${id}`);
      await b.getByRole('button', { name: 'Aceitar a troca' }).click({ timeout: 15_000 });
      await b.getByText('Bruno aceitou, e a escala já mudou.').waitFor();
      await esperarAte(async () => {
        await sincronizar(a);
        const chegou = await lerDoArmazem(a, 'documento');
        return chegou.dias[diaDeAna]?.p === bruno && chegou.dias[diaDeBruno]?.p === ana;
      }, 'a troca chegou ao aparelho A', 20_000);
      await esperarSemPendencia(a, 'A sem nada para subir');

      // De volta ao construtor, o rascunho é o de antes da troca, e o Propor recusa os dois dias, sem gravar.
      await a.goto(`${base}#/montar/${mesB}`);
      await esperarOMes(a, mesB);
      documento = await lerDoArmazem(a, 'documento');
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesB), rascunho.dias, 'o rascunho é o de antes da troca');
      const sincroniaAntes = await lerDoArmazem(a, 'sincronia');
      const propor = a.getByRole('button', { name: `Propor a escala de ${doMes}` });
      await propor.click();
      const frases = [[diaDeAna, 'Bruno'], [diaDeBruno, 'Ana']].sort(([x], [y]) => (x < y ? -1 : 1))
        .map(([dia, nome]) => `A escala de ${diaCurto(dia)} mudou depois que você montou o mês: agora é de ${nome}.`);
      await a.locator('#construtor-resultado .faixa-alerta').getByText(`${frases.join(' ')} Toque em Sugerir de novo para refazer esses dias.`,
        { exact: true }).waitFor();
      assert.deepEqual(await lerDoArmazem(a, 'documento'), documento, 'a recusa não grava nada');
      assert.deepEqual(await lerDoArmazem(a, 'sincronia'), sincroniaAntes, 'nem deixa nada para subir');
      await esperarFoco(a, 'construtor-propor', 'depois da recusa da troca, no botão tocado');
      await capturar(a, '19f-construtor-propor-recusa-a-troca');

      // Sugerir de novo: a base se renova, os dois dias soltos vêm da escala nova, e o resto é a sugestão em volta deles.
      const esperado = sugerirEscala(documento, mesB, AGORA, { [diaDeAna]: bruno, [diaDeBruno]: ana }).dias;
      const mudou = diasDoMes(mesB).some((dia) => esperado[dia] !== rascunho.dias[dia]);
      await comAviso(a, mudou ? 'Sugestão refeita, sem dias fixos.' : 'A sugestão continua a mesma.',
        () => a.getByRole('button', { name: 'Sugerir de novo' }).click());
      assert.deepEqual(await pessoasDoCalendario(a, documento, mesB), esperado, 'os dias da troca vêm da escala nova, e o resto da sugestão');
      assert.equal(await a.locator('#construtor-resultado').innerText(), '', 'e a recusa, que já não vale, sai');

      // O Propor grava, e a troca continua na proposta; a escala aceita não muda.
      await comAviso(a, `Proposta de ${doMes} salva. Ela vale quando todos com dia no mês aceitarem.`, () => propor.click());
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesB).toLocaleLowerCase('pt-BR')}` }).waitFor();
      const depois = await lerDoArmazem(a, 'documento');
      assert.deepEqual(depois.propostas[mesB].dias, esperado, 'o gravado é o rascunho');
      assert.deepEqual([depois.propostas[mesB].dias[diaDeAna], depois.propostas[mesB].dias[diaDeBruno]], [bruno, ana], 'a troca continua na proposta');
      assert.equal(canonico(depois.dias), canonico(documento.dias), 'propor não muda a escala aceita');

      // Os passos seguintes contam com o mês sem proposta esperando aceite: ela é descartada, depois de subir.
      await esperarSemPendencia(a, 'a proposta subiu');
      await a.getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.locator('dialog.dialogo').getByRole('button', { name: 'Descartar a proposta' }).click();
      await a.getByText(`A proposta de ${doMes} foi descartada. Para mudar ${doMes}, monte outra proposta.`).waitFor();
      await convergir('os dois aparelhos depois da troca no meio do rascunho');
    });

    // ---- feriados: o aparelho A edita, o B os vê chegar
    await passo('feriados, Ajustes: a lista do ano de agora é a que o domínio calcula, com o nome do botão único (o Carnaval tem dois dias); o seletor leva ao ano seguinte', async () => {
      const documento = await lerDoArmazem(a, 'documento');
      await vigiarAvisos(a);
      await a.goto(`${base}#/ajustes/feriados`);
      const grupo = a.locator('section.secao', { has: a.getByRole('heading', { name: 'Feriados', exact: true }) });
      await grupo.waitFor();
      assert.equal(await grupo.locator(':scope > p.corpo-texto').innerText(), TEXTO_DOS_FERIADOS, 'o texto do grupo é o do plano');
      assert.equal(await a.getByRole('radio', { name: String(ANO), exact: true }).isChecked(), true, 'a lista abre no ano de agora');
      assert.equal(await a.getByRole('radio', { name: String(ANO + 1), exact: true }).isChecked(), false, 'e oferece o seguinte');
      assert.match(await a.getByRole('button', { name: 'Marcar feriado', exact: true }).getAttribute('class'), /\bbotao-secundario\b/, '"Marcar feriado" é secundário');
      assert.equal(await a.locator('main .botao-primario').count(), 0, 'Ajustes não tem botão primário (desvio registrado)');

      const esperadas = linhasEsperadas(feriadosDoAno(documento, ANO));
      assert.deepEqual(await linhasDeFeriados(a), esperadas, 'a lista é a de feriadosDoAno');
      // O nome do botão é único, e o leitor de tela o encontra: o Carnaval aparece em dois dias.
      const nomes = esperadas.map((linha) => linha.botao.nome);
      assert.equal(new Set(nomes).size, nomes.length, 'o nome acessível de cada botão é único na lista');
      assert.equal(esperadas.filter((linha) => linha.titulo.endsWith(' · Carnaval')).length, 2, 'o Carnaval tem dois dias, cada um com o seu botão');
      for (const nome of nomes) assert.equal(await a.getByRole('button', { name: nome, exact: true }).count(), 1, `o botão "${nome}" existe uma vez só`);
      assert.equal(await a.locator('.linha-feriado .selo').count(), 0, 'com todos ligados, nenhum selo "Desligado"');

      await a.getByRole('radio', { name: String(ANO + 1), exact: true }).check();
      assert.deepEqual(await linhasDeFeriados(a), linhasEsperadas(feriadosDoAno(documento, ANO + 1)), 'o seletor leva à lista do ano seguinte');
      await a.getByRole('radio', { name: String(ANO), exact: true }).check();
      assert.deepEqual(await linhasDeFeriados(a), esperadas, 'e de volta ao ano de agora');
      await capturar(a, '18-ajustes-feriados');
      // A escolha do ano vale até a rota mudar: uma visita nova a Ajustes começa no ano de agora.
      await a.getByRole('radio', { name: String(ANO + 1), exact: true }).check();
      await a.goto(`${base}#/mes`);
      await a.goto(`${base}#/ajustes/feriados`);
      await a.locator('.linha-feriado').first().waitFor();
      assert.equal(await a.getByRole('radio', { name: String(ANO), exact: true }).isChecked(), true, 'uma visita nova abre no ano de agora');
      assert.deepEqual(await linhasDeFeriados(a), esperadas);
    });

    await passo('feriados, desligar um embutido: o selo, o aviso e o foco; em Mês o sublinhado e a linha da folha do dia somem; a falha ao guardar diz isso; ligado de novo, tudo volta', async () => {
      const documento = await lerDoArmazem(a, 'documento');
      // O primeiro embutido ligado do mês de agora; se o mês não tem nenhum, o próximo do ano.
      const doMes = `${chaveDe(AGORA).slice(0, 7)}-01`;
      const alvo = feriadosDoAno(documento, ANO).find((feriado) => feriado.embutido && feriado.ativo && feriado.dia >= doMes);
      assert.ok(alvo, 'o ano tem um feriado embutido do mês de agora em diante');
      feriados.alvo = alvo;
      const desligado = { ...alvo, ativo: false };
      const celulaDoAlvo = a.locator(`.calendario-dia:not([data-fora])[aria-label^="${rotuloDoDia(alvo.dia)}"]`);
      const folhaDoDia = a.locator('dialog.folha');
      await conferirOsFeriadosEmMes(a, alvo.dia);

      await a.goto(`${base}#/ajustes/feriados`);
      await botaoDoFeriado(a, alvo).click();
      await avisoDe(a, `Feriado desligado: ${alvo.nome}. A sugestão da escala deixa de contá-lo.`).waitFor();
      // A edição redesenhou a lista e tirou do ar o botão tocado: o foco volta ao botão da mesma linha, e não cai no <body>.
      await esperarFoco(a, idDaAcaoDoFeriado(alvo.dia), 'depois de desligar o feriado');
      const depois = await lerDoArmazem(a, 'documento');
      assert.equal(depois.feriados[alvo.dia].ativo, false, 'o registro desliga o embutido');
      assert.equal(ehFeriado(depois, alvo.dia), false);
      const linhas = await linhasDeFeriados(a);
      assert.deepEqual(linhas, linhasEsperadas(feriadosDoAno(depois, ANO)), 'a lista mostra o desligado, com o selo e o botão "Ligar"');
      assert.equal(linhas.filter((linha) => linha.selo === 'Desligado').length, 1, 'só o desligado leva o selo');
      assert.equal(await botaoDoFeriado(a, desligado).count(), 1);
      await capturar(a, '18b-ajustes-feriado-desligado');

      // Em Mês, o dia deixa de ser marcado, e a folha dele não fala de feriado.
      await conferirOsFeriadosEmMes(a, alvo.dia);
      await celulaDoAlvo.click();
      await folhaDoDia.getByRole('heading', { name: rotuloDoDia(alvo.dia) }).waitFor();
      assert.equal(await folhaDoDia.getByText(/^Feriado:/).count(), 0, 'desligado, o dia não tem a linha de feriado na folha');
      await folhaDoDia.getByRole('button', { name: 'Fechar' }).click();
      await folhaDoDia.waitFor({ state: 'detached' });

      // "Marcar feriado" num dia com o embutido desligado manda ligá-lo na lista, e fechar a folha devolve o foco ao botão que a abriu.
      await a.goto(`${base}#/ajustes/feriados`);
      await a.getByRole('button', { name: 'Marcar feriado', exact: true }).click();
      const folha = a.locator('dialog.folha');
      await folha.getByLabel('Dia', { exact: true }).fill(alvo.dia);
      await folha.getByLabel('Nome', { exact: true }).fill('Teste');
      await folha.getByRole('button', { name: 'Salvar feriado' }).click();
      await folha.locator('[data-campo="dia"]').getByText(`${maiuscula(diaCurto(alvo.dia))} já tem o feriado ${alvo.nome}, que está desligado. Ligue-o na lista.`, { exact: true }).waitFor();
      assert.equal(canonico((await lerDoArmazem(a, 'documento')).feriados), canonico(depois.feriados), 'com erro, nada é gravado');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });
      await esperarFoco(a, 'feriado-marcar', 'depois de fechar a folha sem salvar');

      // Sem espaço no aparelho, o aviso diz que não guardou, nada muda, e o botão volta para tentar de novo.
      await esperarSemPendencia(a, 'o feriado desligado subiu');
      await falharProximaGravacao(a, 'documento');
      const avisosAntes = (await avisosVistos(a)).length;
      await botaoDoFeriado(a, desligado).click();
      await avisoDe(a, FALHA_AO_GUARDAR_FERIADO).waitFor();
      assert.deepEqual((await avisosVistos(a)).slice(avisosAntes), [FALHA_AO_GUARDAR_FERIADO], 'salvar antes de anunciar: sem espaço, só o aviso da falha, e nenhuma promessa de salvo');
      assert.equal(canonico((await lerDoArmazem(a, 'documento')).feriados), canonico(depois.feriados), 'sem espaço, nada é gravado');
      assert.equal(await botaoDoFeriado(a, desligado).isEnabled(), true, 'o botão volta, para tentar de novo');
      await esperarFoco(a, idDaAcaoDoFeriado(alvo.dia), 'depois da falha ao guardar');

      await botaoDoFeriado(a, desligado).click();
      await avisoDe(a, `Feriado ligado: ${alvo.nome}.`).waitFor();
      await esperarFoco(a, idDaAcaoDoFeriado(alvo.dia), 'depois de ligar o feriado');
      const ligado = await lerDoArmazem(a, 'documento');
      assert.equal(ligado.feriados[alvo.dia].ativo, true, 'o registro liga o embutido de novo');
      assert.equal(ehFeriado(ligado, alvo.dia), true);
      assert.deepEqual(await linhasDeFeriados(a), linhasEsperadas(feriadosDoAno(ligado, ANO)), 'ligado, a linha volta ao que era');
      assert.equal(await a.locator('.linha-feriado .selo').count(), 0, 'e o selo sai');

      await conferirOsFeriadosEmMes(a, alvo.dia);
      await celulaDoAlvo.click();
      await folhaDoDia.getByText(`Feriado: ${alvo.nome}.`, { exact: true }).waitFor();
      await capturar(a, '18c-mes-feriado');
      await folhaDoDia.getByRole('button', { name: 'Fechar' }).click();
      await folhaDoDia.waitFor({ state: 'detached' });
    });

    await passo('feriados, marcar um feriado: cada campo erra por si; a falha ao guardar fica na folha, com o foco no botão e a lista no ano de antes; marcado, aparece como "Marcado por vocês", sublinhado em Mês, com o rótulo e a linha na folha do dia', async () => {
      const { alvo } = feriados;
      const documento = await lerDoArmazem(a, 'documento');
      // Um dia do mês do alvo que não é feriado, nem embutido desligado.
      const diaNovo = diasDoMes(alvo.dia.slice(0, 7)).find((dia) => Number(dia.slice(8)) >= 10 && feriadosEntre(documento, dia, dia).length === 0);
      assert.ok(diaNovo, 'o mês tem um dia que não é feriado');
      feriados.diaNovo = diaNovo;

      await a.goto(`${base}#/ajustes/feriados`);
      await a.getByRole('button', { name: 'Marcar feriado', exact: true }).click();
      const folha = a.locator('dialog.folha');
      await folha.getByRole('heading', { name: 'Marcar feriado' }).waitFor();
      const [campoDia, campoNome] = [folha.getByLabel('Dia', { exact: true }), folha.getByLabel('Nome', { exact: true })];
      const salvar = folha.getByRole('button', { name: 'Salvar feriado' });
      const textoDoCampo = (campo) => folha.locator(`[data-campo="${campo}"] .campo-ajuda`).innerText();
      assert.equal(await campoDia.getAttribute('type'), 'date', 'o dia é uma data');
      assert.deepEqual([await campoDia.getAttribute('min'), await campoDia.getAttribute('max')], [`${ANO}-01-01`, `${ANO + 1}-12-31`], 'o seletor de datas oferece só os dois anos da lista');
      assert.equal(await textoDoCampo('nome'), 'Por exemplo, Ponto facultativo.', 'o nome traz a ajuda do plano');
      await esperarFoco(a, 'feriado-dia', 'quando a folha abre');

      // Vazio: cada campo diz o que fazer, e o foco vai ao primeiro com erro.
      await salvar.click();
      assert.equal(await textoDoCampo('dia'), 'Escolha o dia do feriado.');
      assert.equal(await textoDoCampo('nome'), 'Escreva o nome do feriado.');
      await esperarFoco(a, 'feriado-dia', 'no primeiro campo com erro');
      await capturar(a, '18d-feriado-folha-erro');

      // Um dia fora dos dois anos da lista (ficaria fora de alcance para remover) e um nome comprido demais.
      await campoDia.fill(`${ANO + 2}-03-10`);
      await campoNome.fill('x'.repeat(41));
      await salvar.click();
      assert.equal(await textoDoCampo('dia'), `Escolha um dia de ${ANO} ou de ${ANO + 1}.`);
      assert.equal(await textoDoCampo('nome'), 'Use até 40 letras no nome.');

      // Um dia que já é feriado: o erro só no dia, e o nome, certo, volta à ajuda.
      await campoDia.fill(alvo.dia);
      await campoNome.fill('Ponto facultativo');
      await salvar.click();
      assert.equal(await textoDoCampo('dia'), `${maiuscula(diaCurto(alvo.dia))} já é feriado: ${alvo.nome}.`);
      assert.equal(await textoDoCampo('nome'), 'Por exemplo, Ponto facultativo.');
      assert.equal(canonico((await lerDoArmazem(a, 'documento')).feriados), canonico(documento.feriados), 'com erro, nada é gravado');

      // Sem espaço no aparelho, a falha fica na folha, numa região viva só, e o botão volta, com o foco: a falha de verdade chega
      // depois de um quadro (falharProximaGravacao), quando o navegador já tirou o foco do botão desabilitado. O dia é do ano
      // seguinte, que a gravação pediria à lista: como a gravação falha, a lista tem de ficar no ano de antes.
      const doAnoSeguinte = diasDoMes(`${ANO + 1}-03`).find((dia) => Number(dia.slice(8)) >= 10 && feriadosEntre(documento, dia, dia).length === 0);
      await campoDia.fill(doAnoSeguinte);
      await esperarSemPendencia(a, 'a escala sem nada para subir');
      await falharProximaGravacao(a, 'documento');
      const avisosAntes = (await avisosVistos(a)).length;
      await salvar.click();
      await folha.locator('.faixa-perigo').getByText(FALHA_AO_GUARDAR_FERIADO, { exact: true }).waitFor();
      assert.equal((await avisosVistos(a)).length, avisosAntes, 'salvar antes de anunciar: sem espaço, a folha diz a falha e nenhum aviso de "marcado" sai');
      assert.deepEqual(await regioesVivasEm(a, 'dialog.folha'), UMA_REGIAO_VIVA, 'com a falha na folha, uma região viva só');
      assert.equal(await salvar.isEnabled(), true, 'o botão volta, para tentar de novo');
      await esperarFoco(a, 'feriado-salvar', 'depois da falha ao guardar, no botão que a pessoa tocou');
      assert.equal((await lerDoArmazem(a, 'documento')).feriados[doAnoSeguinte], undefined, 'sem espaço, nada é gravado');
      await capturar(a, '18d2-feriado-folha-falha');

      // Fechada a folha, uma edição redesenha a lista (desligar e ligar o alvo): ela segue no ano de antes, e não no do dia que falhou.
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });
      const desligado = { ...alvo, ativo: false };
      await botaoDoFeriado(a, alvo).click();
      await avisoDe(a, `Feriado desligado: ${alvo.nome}. A sugestão da escala deixa de contá-lo.`).waitFor();
      assert.equal(await a.getByRole('radio', { name: String(ANO), exact: true }).isChecked(), true, 'depois da falha, a lista segue no ano de antes');
      assert.deepEqual(await linhasDeFeriados(a), linhasEsperadas(feriadosDoAno(await lerDoArmazem(a, 'documento'), ANO)), 'e é a lista do ano de antes');
      await botaoDoFeriado(a, desligado).click();
      await avisoDe(a, `Feriado ligado: ${alvo.nome}.`).waitFor();
      assert.equal(await a.getByRole('radio', { name: String(ANO), exact: true }).isChecked(), true, 'também depois de ligar de volta');

      // Agora, com espaço: a mesma folha, o dia do mês de agora.
      await a.getByRole('button', { name: 'Marcar feriado', exact: true }).click();
      await campoDia.fill(diaNovo);
      await campoNome.fill('Ponto facultativo');
      await salvar.click();
      await folha.waitFor({ state: 'detached' });
      await avisoDe(a, `Feriado marcado: Ponto facultativo, ${diaCurto(diaNovo)}.`).waitFor();
      const marcado = await lerDoArmazem(a, 'documento');
      assert.deepEqual({ nome: marcado.feriados[diaNovo].nome, ativo: marcado.feriados[diaNovo].ativo }, { nome: 'Ponto facultativo', ativo: true });
      const linhas = await linhasDeFeriados(a);
      assert.deepEqual(linhas, linhasEsperadas(feriadosDoAno(marcado, ANO)), 'a lista ganha o feriado marcado');
      assert.deepEqual(linhas.find((linha) => linha.botao.nome.includes('Ponto facultativo')), {
        titulo: `${maiuscula(diaCurto(diaNovo))} · Ponto facultativo`,
        tipo: 'Marcado por vocês',
        selo: null,
        botao: { texto: 'Remover', nome: `Remover o feriado Ponto facultativo de ${diaCurto(diaNovo)}` },
      });
      // A folha fechou e a lista se redesenhou: o foco vai ao botão da linha nova.
      await esperarFoco(a, idDaAcaoDoFeriado(diaNovo), 'depois de marcar o feriado');
      await capturar(a, '18e-ajustes-feriado-marcado');

      // Em Mês: o número sublinhado, o rótulo e a linha da folha do dia.
      await conferirOsFeriadosEmMes(a, diaNovo);
      await a.locator(`.calendario-dia:not([data-fora])[aria-label^="${rotuloDoDia(diaNovo)}"]`).click();
      await a.locator('dialog.folha').getByText('Feriado: Ponto facultativo.', { exact: true }).waitFor();
      await a.locator('dialog.folha').getByRole('button', { name: 'Fechar' }).click();
      await a.locator('dialog.folha').waitFor({ state: 'detached' });
    });

    await passo('feriados, aparelho B: o feriado marcado chega depois da sincronia, com o tipo, o sublinhado e o rótulo', async () => {
      const { diaNovo } = feriados;
      await esperarSemPendencia(a, 'o feriado marcado subiu');
      assert.equal((await lerDoArmazem(b, 'documento')).feriados[diaNovo], undefined, 'antes da sincronia, B não tem o feriado');
      await convergir('os dois aparelhos com o feriado marcado');
      const docB = await lerDoArmazem(b, 'documento');
      assert.deepEqual({ nome: docB.feriados[diaNovo].nome, ativo: docB.feriados[diaNovo].ativo }, { nome: 'Ponto facultativo', ativo: true }, 'B recebeu o registro');
      await conferirOsFeriadosEmMes(b, diaNovo);
      await b.goto(`${base}#/ajustes/feriados`);
      await b.locator('.linha-feriado').first().waitFor();
      const linhasDeB = await linhasDeFeriados(b);
      assert.deepEqual(linhasDeB, linhasEsperadas(feriadosDoAno(docB, ANO)), 'a lista de B é a do domínio');
      assert.equal(linhasDeB.find((linha) => linha.botao.nome.includes('Ponto facultativo')).tipo, 'Marcado por vocês', 'B o vê como marcado');
      await capturar(b, '18f-ajustes-feriado-no-aparelho-b');
    });

    await passo('feriados, remover o marcado: o aviso, o foco no que vem depois e o sublinhado que some; o último da lista leva o foco a "Marcar feriado"; B vê a remoção', async () => {
      const { diaNovo } = feriados;
      const documento = await lerDoArmazem(a, 'documento');
      const lista = feriadosDoAno(documento, ANO);
      const seguinte = lista[lista.findIndex((feriado) => feriado.dia === diaNovo) + 1];
      const marcado = lista.find((feriado) => feriado.dia === diaNovo);
      assert.equal(marcado.tipo, 'marcado', 'o que se remove é o marcado');

      await a.goto(`${base}#/ajustes/feriados`);
      await botaoDoFeriado(a, marcado).click();
      await avisoDe(a, 'Feriado removido: Ponto facultativo.').waitFor();
      // A linha saiu: o foco vai ao botão da linha que vem depois, ou a "Marcar feriado" quando não vem nenhuma.
      await esperarFoco(a, seguinte ? idDaAcaoDoFeriado(seguinte.dia) : 'feriado-marcar', 'depois de remover o feriado, no que vem depois dele');
      const removido = await lerDoArmazem(a, 'documento');
      assert.equal(removido.feriados[diaNovo].ativo, false, 'o registro fica como lápide');
      assert.deepEqual(await linhasDeFeriados(a), linhasEsperadas(feriadosDoAno(removido, ANO)), 'a linha sai da lista');
      assert.equal(await botaoDoFeriado(a, marcado).count(), 0);
      await conferirOsFeriadosEmMes(a, diaNovo);

      // Um feriado do ano seguinte, no último dia dele: a lista passa a mostrar esse ano, e ele é a última linha.
      const ultimo = `${ANO + 1}-12-31`;
      const doFim = { dia: ultimo, nome: 'Fim de ano', embutido: false, ativo: true };
      await a.goto(`${base}#/ajustes/feriados`);
      await a.getByRole('button', { name: 'Marcar feriado', exact: true }).click();
      const folha = a.locator('dialog.folha');
      await folha.getByLabel('Dia', { exact: true }).fill(ultimo);
      await folha.getByLabel('Nome', { exact: true }).fill(doFim.nome);
      await folha.getByRole('button', { name: 'Salvar feriado' }).click();
      await folha.waitFor({ state: 'detached' });
      await avisoDe(a, `Feriado marcado: Fim de ano, ${diaCurto(ultimo)}.`).waitFor();
      assert.equal(await a.getByRole('radio', { name: String(ANO + 1), exact: true }).isChecked(), true, 'a lista passa ao ano do feriado novo');
      const doSeguinte = await linhasDeFeriados(a);
      assert.deepEqual(doSeguinte, linhasEsperadas(feriadosDoAno(await lerDoArmazem(a, 'documento'), ANO + 1)));
      assert.equal(doSeguinte.at(-1).titulo, `${maiuscula(diaCurto(ultimo))} · Fim de ano`, 'o feriado novo é a última linha');
      await esperarFoco(a, idDaAcaoDoFeriado(ultimo), 'depois de marcar o feriado do ano seguinte');
      await botaoDoFeriado(a, doFim).click();
      await avisoDe(a, 'Feriado removido: Fim de ano.').waitFor();
      await esperarFoco(a, 'feriado-marcar', 'depois de remover a última linha da lista');
      assert.equal(await a.getByRole('radio', { name: String(ANO + 1), exact: true }).isChecked(), true, 'a lista continua no ano escolhido');

      // B recebe as duas remoções.
      await esperarSemPendencia(a, 'as remoções subiram');
      await convergir('os dois aparelhos com os feriados removidos');
      const docB = await lerDoArmazem(b, 'documento');
      assert.equal(docB.feriados[diaNovo].ativo, false, 'B recebeu a remoção');
      await conferirOsFeriadosEmMes(b, diaNovo);
    });

    await passo('escala, Ajustes: a hora e o começo da semana digitados e não salvos são descartados ao sair; salvos, valem, e deixam de ser rascunho', async () => {
      const original = ajustesDe(await lerDoArmazem(a, 'documento'));
      const rotuloDaSemana = (primeiroDia) => (primeiroDia === 1 ? 'Na segunda' : 'No domingo');
      const outroDia = original.primeiroDia === 1 ? 0 : 1;
      const [hora, semana, salvarEscala] = [
        a.getByLabel('Hora da passagem do celular'),
        (primeiroDia) => a.getByRole('radio', { name: rotuloDaSemana(primeiroDia), exact: true }),
        a.getByRole('button', { name: 'Salvar ajustes da escala', exact: true }),
      ];
      const horaDigitada = '03:33';
      const digitar = async () => {
        await hora.fill(horaDigitada);
        await semana(outroDia).check();
      };
      // Uma visita nova: sair e voltar. Um goto à rota em que a página já está não muda a rota, e o rascunho fica.
      const visitarAjustes = async () => {
        await a.goto(`${base}#/mes`);
        await a.goto(`${base}#/ajustes/escala`);
        await hora.waitFor();
      };
      const conferirODigitado = async () => {
        assert.equal(await hora.inputValue(), horaDigitada, 'a hora digitada continua lá');
        assert.equal(await semana(outroDia).isChecked(), true, 'e "A semana começa" também');
      };

      // Modo admin ativo em A e B neste passo para testar gravação direta da hora de passagem.
      await a.goto(`${base}#/ajustes/aparelho`);
      await a.getByLabel('Modo administrador').check();
      await b.goto(`${base}#/ajustes/aparelho`);
      await b.getByLabel('Modo administrador').check();

      // Digitado e não salvo: nada é gravado, e sair da tela descarta.
      await visitarAjustes();
      await digitar();
      await conferirODigitado();
      assert.deepEqual(ajustesDe(await lerDoArmazem(a, 'documento')), original, 'sem salvar, nada é gravado');
      await visitarAjustes();
      assert.equal(await hora.inputValue(), original.horaPassagem, 'saindo e voltando, aparece a hora salva');
      assert.equal(await semana(original.primeiroDia).isChecked(), true, 'e o começo da semana salvo');

      // Salvo, vale, e já não é rascunho.
      await digitar();
      await salvarEscala.click();
      await avisoDe(a, 'Ajustes da escala salvos.').waitFor();
      assert.deepEqual(ajustesDe(await lerDoArmazem(a, 'documento')), { horaPassagem: horaDigitada, primeiroDia: outroDia }, 'salvar grava o que se digitou');
      await conferirODigitado();

      // Sem sair da tela, outro aparelho muda a hora salva: A mantém o que estava exibindo até sair e voltar.
      await esperarSemPendencia(a, 'os ajustes subiram');
      await convergir('os dois aparelhos com os ajustes salvos por A');
      await b.goto(`${base}#/ajustes/escala`);
      await b.getByLabel('Hora da passagem do celular').fill('06:15');
      await b.getByRole('button', { name: 'Salvar ajustes da escala', exact: true }).click();
      await avisoDe(b, 'Ajustes da escala salvos.').waitFor();
      await esperarSemPendencia(b, 'os ajustes de B subiram');
      await esperarAte(async () => {
        await sincronizar(a);
        return ajustesDe(await lerDoArmazem(a, 'documento')).horaPassagem === '06:15';
      }, 'a hora de B chegou ao aparelho A', 20_000);
      assert.equal(await hora.inputValue(), horaDigitada, 'uma sincronia não redesenha Ajustes: a tela de A segue como estava');
      await visitarAjustes();
      assert.equal(await hora.inputValue(), '06:15', 'saindo e voltando, aparece a hora salva');

      // A escala volta ao que era, nos dois aparelhos.
      await hora.fill(original.horaPassagem);
      await semana(original.primeiroDia).check();
      await salvarEscala.click();
      await avisoDe(a, 'Ajustes da escala salvos.').waitFor();
      await esperarSemPendencia(a, 'os ajustes de antes subiram');
      await convergir('os dois aparelhos com os ajustes de antes');
      assert.deepEqual(ajustesDe(await lerDoArmazem(a, 'documento')), original);
      assert.deepEqual(ajustesDe(await lerDoArmazem(b, 'documento')), original, 'B também volta à hora e ao começo da semana de antes');
      await a.goto(`${base}#/ajustes/aparelho`);
      await a.getByLabel('Modo administrador').uncheck();
      await b.goto(`${base}#/ajustes/aparelho`);
      await b.getByLabel('Modo administrador').uncheck();
    });

    await passo('Pessoas e Ajustes dizem o que a ordem e o começo da semana fazem agora; sem espaço, "Salvar ajustes da escala" diz que não guardou, nada muda e o foco volta ao botão; salvo, o foco fica no botão', async () => {
      await a.goto(`${base}#/pessoas`);
      await a.getByText('A ordem da lista desempata a sugestão da escala quando duas pessoas estão iguais no saldo.', { exact: true }).waitFor();
      assert.equal(await a.getByText('semana modelo').count(), 0, 'Pessoas não fala mais da semana modelo');

      await a.goto(`${base}#/ajustes/escala`);
      await vigiarAvisos(a);
      await a.locator('[data-campo="primeiroDia"] .campo-ajuda').getByText('Muda só o desenho da semana e do mês.', { exact: true }).waitFor();
      const original = ajustesDe(await lerDoArmazem(a, 'documento'));
      const hora = a.getByLabel('Hora da passagem do celular');
      const salvar = a.getByRole('button', { name: 'Salvar ajustes da escala', exact: true });
      const outraHora = original.horaPassagem === '04:44' ? '05:55' : '04:44';
      await hora.fill(outraHora);

      // A falha chega como a de verdade, depois de um quadro, quando o navegador já tirou o foco do botão desabilitado.
      await esperarSemPendencia(a, 'a escala sem nada para subir');
      await falharProximaGravacao(a, 'documento');
      const avisosAntes = (await avisosVistos(a)).length;
      await salvar.click();
      await avisoDe(a, FALHA_AO_GUARDAR_AJUSTES).waitFor();
      assert.deepEqual((await avisosVistos(a)).slice(avisosAntes), [FALHA_AO_GUARDAR_AJUSTES],
        'salvar antes de anunciar: sem espaço, só o aviso da falha, e nenhum "Ajustes da escala salvos."');
      assert.deepEqual(ajustesDe(await lerDoArmazem(a, 'documento')), original, 'sem espaço, nada é gravado');
      assert.equal(await salvar.isEnabled(), true, 'o botão volta, para tentar de novo');
      await esperarFoco(a, 'ajustes-salvar-escala', 'depois da falha ao guardar os ajustes');
      assert.equal(await hora.inputValue(), outraHora, 'o que se digitou continua lá');
      await capturar(a, '18g-ajustes-falha-ao-salvar');

      // Com espaço, salva: a edição redesenha Ajustes, e o foco vai ao botão novo. A hora volta à de antes.
      await hora.fill(original.horaPassagem);
      await comAviso(a, 'Ajustes da escala salvos.', () => salvar.click());
      await esperarFoco(a, 'ajustes-salvar-escala', 'depois de salvar os ajustes');
      assert.deepEqual(ajustesDe(await lerDoArmazem(a, 'documento')), original);
      await esperarSemPendencia(a, 'os ajustes subiram');
    });

    await passo('mudar a hora de passagem sem modo administrador cria proposta para os colegas aprovarem; admin aplica direto', async () => {
      await a.goto(`${base}#/ajustes/escala`);
      const original = ajustesDe(await lerDoArmazem(a, 'documento'));
      const novaHora = original.horaPassagem === '09:00' ? '10:00' : '09:00';
      await a.getByLabel('Hora da passagem do celular').fill(novaHora);
      await a.getByRole('button', { name: 'Salvar ajustes da escala', exact: true }).click();
      await avisoDe(a, 'Mudança de horário proposta. Falta os colegas aprovarem.').waitFor();
      assert.equal(ajustesDe(await lerDoArmazem(a, 'documento')).horaPassagem, original.horaPassagem, 'a hora ainda não mudou');
      await esperarSemPendencia(a, 'a proposta de hora subiu');
      await convergir('B recebe a proposta de horário');

      await b.goto(`${base}#/`);
      await b.goto(`${base}#/ajustes/escala`);
      await b.getByText(`Ana propôs mudar a passagem das ${original.horaPassagem} para as ${novaHora}.`).waitFor();
      await b.getByRole('button', { name: 'Aprovar horário' }).click();
      await avisoDe(b, 'Mudança de horário aprovada.').waitFor();
      assert.equal(ajustesDe(await lerDoArmazem(b, 'documento')).horaPassagem, novaHora, 'com todos aprovando, a nova hora passa a valer');
      await esperarSemPendencia(b, 'o aceite e a efetivação de B subiram');
      await convergir('A vê a hora efetivada');
      assert.equal(ajustesDe(await lerDoArmazem(a, 'documento')).horaPassagem, novaHora);

      // Admin restaura a hora original diretamente, sem precisar de aprovação.
      await a.goto(`${base}#/ajustes/aparelho`);
      await a.getByLabel('Modo administrador').check();
      await a.goto(`${base}#/ajustes/escala`);
      await a.getByLabel('Hora da passagem do celular').fill(original.horaPassagem);
      await a.getByRole('button', { name: 'Salvar ajustes da escala', exact: true }).click();
      await avisoDe(a, 'Ajustes da escala salvos.').waitFor();
      assert.equal(ajustesDe(await lerDoArmazem(a, 'documento')).horaPassagem, original.horaPassagem, 'admin muda a hora na hora');
      await a.goto(`${base}#/ajustes/aparelho`);
      await a.getByLabel('Modo administrador').uncheck();
      await esperarSemPendencia(a, 'a hora original voltou');
      await convergir('todos voltam à hora original');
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

      // O mês que já passou não tem proposta e não se monta: a tela diz por quê e leva ao mês, sem "Montar a escala do mês".
      const passado = mesAnterior(mesA);
      await c.goto(`${base}#/proposta/${passado}`);
      await c.getByText(`${maiuscula(nomeDoMes(passado))} não tem proposta. O mês já passou, e a escala dele fica como está.`, { exact: true }).waitFor();
      assert.equal(await c.getByRole('link', { name: 'Montar a escala do mês' }).count(), 0, 'o mês que passou não se monta');
      assert.match(await c.getByRole('link', { name: `Ver a escala de ${nomeDoMes(passado)}` }).getAttribute('class'), /\bbotao-primario\b/,
        'ver o mês é o primário');
      // O mês que o construtor monta, sem proposta, continua oferecendo montar.
      await c.goto(`${base}#/proposta/${mesSeguinte(mesB)}`);
      await c.getByText(`${maiuscula(nomeDoMes(mesSeguinte(mesB)))} não tem proposta. Monte a escala do mês: o app sugere os dias pelo saldo de cada um.`,
        { exact: true }).waitFor();
      assert.match(await c.getByRole('link', { name: 'Montar a escala do mês' }).getAttribute('class'), /\bbotao-primario\b/);
    });

    await passo('o rascunho de outra escala fica para trás: C monta um rascunho na escala dele, entra pelo convite na de A e B, e o construtor começa do zero, com as pessoas de lá', async () => {
      const { mesC } = proposta;
      // Na escala de C, só Dora: o rascunho de mesC dá os dias a ela, e um dia fica fixo, sem ninguém.
      await c.goto(`${base}#/montar/${mesC}`);
      await esperarOMes(c, mesC);
      const deC = await lerDoArmazem(c, 'documento');
      const dia = diasDoMes(mesC).find((chave) => Number(chave.slice(8)) >= 10);
      await vigiarAvisos(c);
      await escolherNoConstrutor(c, deC, dia, null);
      assert.deepEqual(await fixosDoCalendario(c), [dia]);

      // C entra na escala de A e B pelo convite: entra direto e a de Dora fica preservada.
      await c.goto(linkDoConvite(await lerDoArmazem(a, 'conexao')));
      await c.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
      const equipesC = await lerDoArmazem(c, 'equipes');
      assert.equal(equipesC.lista.length, 2, 'C agora tem duas equipes');
      const ativaC = equipesC.lista.find((item) => item.id === equipesC.ativa);
      const documento = await lerDoArmazem(c, `${ativaC.prefixo}documento`);
      assert.equal(idDe(documento, 'Dora Melo'), undefined, 'a escala de lá não tem Dora');
      await c.goto(`${base}#/montar/${mesC}`);
      await c.getByLabel('Quem usa este aparelho').selectOption({ label: 'Ana Lima' });
      await esperarOMes(c, mesC);
      assert.deepEqual(await fixosDoCalendario(c), [], 'nenhum dia fixo do rascunho de antes');
      assert.deepEqual(await pessoasDoCalendario(c, documento, mesC), comecarRascunho(documento, mesC, AGORA).rascunho.dias,
        'o rascunho começa de novo, com as pessoas da escala de lá');
    });

    await passo('múltiplas equipes (Eletrônica e Predial): tela inicial mostra quem está de sobreaviso nas duas, cada uma com sua planilha e arquivo no GitHub', async () => {
      const { mesA } = proposta;
      // Aparelho A: renomeia a equipe atual para Eletrônica e cria a Predial.
      await a.goto(`${base}#/ajustes/equipes`);
      await a.getByRole('button', { name: 'Renomear' }).first().click();
      await a.getByLabel('Nome da equipe').fill('Eletrônica');
      await a.getByRole('button', { name: 'Salvar nome' }).click();
      await a.getByText('Equipe renomeada para Eletrônica.').waitFor();

      await a.getByRole('button', { name: 'Nova equipe' }).click();
      await a.getByLabel('Nome da equipe').fill('Predial');
      await a.getByRole('button', { name: 'Criar equipe' }).click();
      await a.getByText('Equipe Predial criada. Cadastre as pessoas ou ligue ao GitHub.').waitFor();

      // Cadastra Diego e Eva na Predial (planilha separada da Eletrônica).
      await a.goto(`${base}#/pessoas/nova`);
      await a.getByLabel('Nome').fill('Diego Alves');
      await a.getByLabel('WhatsApp').fill('11999990011');
      await a.getByRole('button', { name: 'Salvar' }).click();
      await a.getByRole('heading', { level: 1, name: 'Pessoas' }).waitFor();

      await a.goto(`${base}#/pessoas/nova`);
      await a.getByLabel('Nome').fill('Eva Costa');
      await a.getByLabel('WhatsApp').fill('11999990012');
      await a.getByRole('button', { name: 'Salvar' }).click();
      await a.getByRole('heading', { level: 1, name: 'Pessoas' }).waitFor();
      assert.equal(await a.getByText('Ana Lima').count(), 0, 'pessoas da Eletrônica não aparecem na Predial');

      // Liga a Predial ao GitHub falso: dono, repo e token vêm da Eletrônica, e o arquivo sugerido é predial.json.
      await a.goto(`${base}#/conectar`);
      assert.equal(await a.getByLabel('Dono do repositório').inputValue(), github.dados.dono);
      assert.equal(await a.getByLabel('Repositório', { exact: true }).inputValue(), github.dados.repo);
      assert.equal(await a.getByLabel('Arquivo da escala').inputValue(), 'predial.json');
      await a.getByRole('button', { name: 'Ligar ao GitHub' }).click();
      await a.getByRole('heading', { level: 1, name: /Convidar colegas/ }).waitFor();
      const linkPredial = linkDoConvite(await (async () => {
        const eq = await lerDoArmazem(a, 'equipes');
        const pred = eq.lista.find((item) => item.nome === 'Predial');
        return lerDoArmazem(a, `${pred.prefixo}conexao`);
      })());

      // Monta e aprova a escala de mesA na Predial (Diego propõe, Eva aceita).
      await a.goto(`${base}#/montar/${mesA}`);
      await a.getByLabel('Quem usa este aparelho').selectOption({ label: 'Diego Alves' });
      await esperarOMes(a, mesA);
      await a.getByRole('button', { name: `Propor a escala de ${nomeDoMes(mesA)}` }).click();
      await a.getByRole('heading', { level: 1, name: `Proposta de ${nomeDoMes(mesA)}` }).waitFor();

      await a.goto(`${base}#/ajustes/aparelho`);
      await a.getByLabel(/Quem usa este aparelho/).selectOption({ label: 'Eva Costa' });
      await a.goto(`${base}#/proposta/${mesA}`);
      await a.getByRole('button', { name: `Aceitar a escala de ${nomeDoMes(mesA)}` }).click();
      await a.getByText(`A escala de ${nomeDoMes(mesA)} já vale`).waitFor();

      // Tela inicial Agora mostra Eletrônica e Predial juntas.
      await a.goto(`${base}#/`);
      await a.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
      await a.getByRole('heading', { level: 2, name: 'Eletrônica', exact: true }).waitFor();
      await a.getByRole('heading', { level: 2, name: 'Predial', exact: true }).waitFor();
      await capturar(a, '18-equipes');

      // Link de configuração do widget inclui todas as equipes conectadas no aparelho.
      await a.goto(`${base}#/ajustes/app`);
      const hrefWidgetMulti = await a.getByRole('link', { name: 'Configurar o widget' }).getAttribute('href');
      const codigoWidgetMulti = hrefWidgetMulti.match(/^intent:\/\/convite\/([A-Za-z0-9_-]+)#Intent;/)?.[1];
      assert.ok(codigoWidgetMulti, 'link do widget tem código válido');
      const conviteWidgetMulti = lerConvite(codigoWidgetMulti);
      assert.equal(conviteWidgetMulti.equipe, 'Predial', 'equipe ativa vai como principal no widget');
      assert.equal(conviteWidgetMulti.ver?.length, 1, 'demais equipes conectadas vão em ver para o widget');
      assert.equal(conviteWidgetMulti.ver[0].equipe, 'Eletrônica');

      // Aparelho B (já na Eletrônica) entra na Predial pelo convite automaticamente sem perder a Eletrônica.
      await b.goto(linkPredial);
      await b.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
      await b.getByRole('heading', { level: 2, name: 'Predial', exact: true }).waitFor();
      assert.equal(await b.locator('.agora-equipe-nome').count(), 2, 'B vê os cartões das duas equipes');
      // Em Agora, o seletor de equipes fica oculto; ao abrir Pessoas, alterna para a primeira equipe e vê Ana/Bruno.
      assert.equal(await b.locator('.topo-equipe').count(), 0, 'Agora não mostra seletor de equipe');
      await b.goto(`${base}#/pessoas`);
      await b.getByLabel('Equipe', { exact: true }).selectOption({ index: 0 });
      await b.getByText('Ana Lima').waitFor();
      assert.equal(await b.getByText('Diego Alves').count(), 0);
    });

    await passo('modo administrador: editar dias e preencher planilha de um mês passado, sincronizando entre aparelhos', async () => {
      const { mesA } = proposta;
      const passado = mesAnterior(mesA);
      // Aparelho A: garante equipe Eletrônica selecionada e ativa o modo administrador.
      await a.goto(`${base}#/ajustes/aparelho`);
      await a.getByLabel('Equipe', { exact: true }).selectOption({ index: 0 });
      await a.getByLabel('Modo administrador').check();
      await a.getByText('Modo administrador ativado neste aparelho.').waitFor();

      // Abre o mês passado e edita um dia pela folha do dia.
      await a.goto(`${base}#/mes/${passado}`);
      await a.getByRole('button', { name: new RegExp(`^.*5 de .*:`) }).first().click();
      await a.getByRole('heading', { level: 2, name: 'Editar como administrador' }).waitFor();
      await a.getByLabel('Pessoa neste dia').selectOption({ label: 'Ana Lima' });
      await a.getByRole('button', { name: 'Salvar dia' }).click();
      await a.getByText(/Dia .* atualizado para Ana Lima\./).waitFor();

      // Edita a planilha do mês passado em lote (dias 10 e 11 para Bruno Reis).
      await a.getByRole('button', { name: 'Editar planilha deste mês' }).click();
      await a.getByRole('button', { name: 'Bruno Reis', exact: true }).click();
      await a.getByRole('button', { name: new RegExp(`^.*10 de .*:`) }).first().click();
      await a.getByRole('button', { name: new RegExp(`^.*11 de .*:`) }).first().click();
      await a.getByRole('button', { name: 'Salvar 2 alterações' }).click();
      await a.getByText('Planilha do mês atualizada.').waitFor();
      await capturar(a, '19-admin-mes-passado');

      const docA = await lerDoArmazem(a, 'documento');
      assert.equal(docA.dias[`${passado}-05`]?.p, idDe(docA, 'Ana Lima'));
      assert.equal(docA.dias[`${passado}-10`]?.p, idDe(docA, 'Bruno Reis'));
      assert.equal(docA.dias[`${passado}-11`]?.p, idDe(docA, 'Bruno Reis'));

      // Aparelho B sincroniza na primeira equipe e vê o mês passado atualizado.
      await b.goto(`${base}#/ajustes/sincronia`);
      await b.getByRole('button', { name: 'Sincronizar agora' }).last().click();
      await b.getByText('Escala sincronizada.').waitFor();
      await b.goto(`${base}#/mes/${passado}`);
      await b.getByText('2 dias').first().waitFor();

      // Desliga o modo administrador em A: mês passado volta a ser só leitura.
      await a.goto(`${base}#/ajustes/aparelho`);
      await a.getByLabel('Modo administrador').uncheck();
      await a.getByText('Modo administrador desativado.').waitFor();
      await a.goto(`${base}#/mes/${passado}`);
      assert.equal(await a.getByRole('button', { name: 'Editar planilha deste mês' }).count(), 0);
      await a.getByRole('button', { name: new RegExp(`^.*5 de .*:`) }).first().click();
      await a.getByText('Este dia já passou, e fica como está na escala.').waitFor();
      assert.equal(await a.getByRole('heading', { level: 2, name: 'Editar como administrador' }).count(), 0);
      await a.getByRole('button', { name: 'Fechar' }).click();
    });

    await passo('convite pessoal com segregação de permissões e equipe extra: padrão bloqueia ajustes/rotas, e convite com admin libera tudo', async () => {
      await a.goto(`${base}#/convite`);
      await a.getByLabel('Para quem é este convite?').selectOption({ label: 'Bruno Reis' });
      await a.getByText('Ao abrir este link, o app já entra validado como Bruno Reis (sem deixar trocar de pessoa em Ajustes).').waitFor();
      await a.getByLabel('Predial', { exact: true }).check();

      // 1) Convite padrão (apenas Widget marcado): tudo fora do convite fica invisível e bloqueado.
      const hrefPadrao = await a.getByRole('link', { name: 'Mandar pelo WhatsApp de Bruno' }).getAttribute('href');
      const achadoPadrao = new URL(hrefPadrao).searchParams.get('text').match(/http[^\s]+#convite=[A-Za-z0-9_-]+/);
      assert.ok(achadoPadrao, 'o link padrão vai na mensagem do WhatsApp');

      // 2) Convite com Modo administrador marcado para testar desbloqueio autorizado.
      await a.getByLabel('Modo administrador').check();
      const hrefAdmin = await a.getByRole('link', { name: 'Mandar pelo WhatsApp de Bruno' }).getAttribute('href');
      const achadoAdmin = new URL(hrefAdmin).searchParams.get('text').match(/http[^\s]+#convite=[A-Za-z0-9_-]+/);
      assert.ok(achadoAdmin, 'o link com admin vai na mensagem do WhatsApp');

      // 3) Convite de Super administrador (acesso total em todas as equipes).
      await a.getByLabel('Super administrador (acesso total em todas as equipes)').check();
      assert.equal(await a.getByLabel('Para quem é este convite?').isDisabled(), true, 'seletor de pessoa desabilitado no Super admin');
      assert.equal(await a.getByLabel('Predial', { exact: true }).isChecked(), true, 'Predial marcada automaticamente');
      assert.equal(await a.getByLabel('Predial', { exact: true }).isDisabled(), true, 'Predial travada no Super admin');
      assert.equal(await a.getByLabel('Acesso em Predial').isVisible(), false, 'no Super admin, sem escolha de acesso');
      assert.equal(await a.getByLabel('Modo administrador').isChecked(), true, 'Modo admin marcado automaticamente');
      assert.equal(await a.getByLabel('Modo administrador').isDisabled(), true, 'Modo admin travado no Super admin');
      await a.evaluate(() => {
        window.__copiadoSuper = null;
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async (texto) => { window.__copiadoSuper = texto; } },
          configurable: true,
        });
      });
      await a.getByRole('button', { name: 'Copiar convite', exact: true }).click();
      const linkSuper = await a.evaluate(() => window.__copiadoSuper);
      assert.match(linkSuper, /^http[^\s]+#convite=[A-Za-z0-9_-]+$/, 'link de Super administrador copiado');
      const linhaSuper = a.locator('.convite-linha').filter({ hasText: 'Super administrador' }).first();
      await abrirConvite(linhaSuper);
      await linhaSuper.getByText('Disponível', { exact: true }).waitFor();

      // O relógio parado no AGORA, como o dos outros aparelhos (O RELÓGIO, no começo do arquivo): sem isso, os aparelhos D
      // rodavam na hora real, e o uso e os convites deles saíam com a data de quem roda o teste.
      const abrirContextoD = async () => {
        const contexto = await navegador.newContext({
          viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
          userAgent: UA_ANDROID, locale: 'pt-BR', timezoneId: FUSO, serviceWorkers: 'allow',
        });
        await contexto.clock.setFixedTime(AGORA);
        await contexto.addInitScript(() => {
          localStorage.setItem('sobreavisado:api', 'falsa');
        });
        return { contexto, pagina: await contexto.newPage() };
      };

      const { contexto: ctxRestrito, pagina: dRestrito } = await abrirContextoD();
      try {
        await dRestrito.goto(achadoPadrao[0]);
        await dRestrito.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
        assert.equal(new URL(dRestrito.url()).hash, '#/', 'convite entra automaticamente');
        await dRestrito.getByRole('heading', { level: 2, name: 'Próximos dias de Bruno' }).waitFor();
        assert.equal(await dRestrito.getByText(/só visualização/i).count(), 0, 'não mostra avisos de modo só visualização');

        // Em Agora o seletor de equipes fica oculto; troca para Predial em Ajustes e confere ausência de avisos de só visualização, bloqueio e Permissões.
        assert.equal(await dRestrito.locator('.topo-equipe').count(), 0, 'Agora não mostra seletor de equipe');
        await dRestrito.goto(`${base}#/ajustes/aparelho`);
        await dRestrito.getByLabel('Equipe', { exact: true }).selectOption({ label: 'Predial' });
        assert.equal(await dRestrito.getByText(/só visualização/i).count(), 0, 'sem faixa de só visualização em Agora');
        assert.equal(await dRestrito.getByText(/só visualização/i).count(), 0, 'sem texto de modo só visualização em Ajustes');
        assert.equal(await dRestrito.getByLabel('Quem usa este aparelho').count(), 0, 'não permite escolher usuário em equipe sem edição');
        await dRestrito.goto(`${base}#/ajustes/permissoes`);
        await dRestrito.getByRole('heading', { level: 1, name: 'Permissões', exact: true }).waitFor();
        assert.equal(await dRestrito.getByLabel('Ver quem está de sobreaviso e a semana').isChecked(), true);
        assert.equal(await dRestrito.getByLabel('Ver quem está de sobreaviso e a semana').isDisabled(), true);
        assert.equal(await dRestrito.getByLabel('Trocar e passar dias de sobreaviso').isChecked(), false);
        assert.equal(await dRestrito.getByLabel('Escolher quem usa este aparelho').isChecked(), false);
        assert.equal(await dRestrito.getByLabel('Modo administrador').isChecked(), false);
        await dRestrito.goto(`${base}#/ajustes/licenca`);
        await dRestrito.getByRole('heading', { level: 1, name: 'Licença', exact: true }).waitFor();
        await dRestrito.getByText(/Copyright \(c\) 2026 Ângelo Moisés Alves/).waitFor();
        await dRestrito.goto(`${base}#/pedidos`);
        assert.equal(await dRestrito.getByLabel(/Quem/).count(), 0, 'não permite pedir sem permissão de edição');
        await dRestrito.goto(`${base}#/pessoas`);
        assert.equal(await dRestrito.getByText(/só visualização/i).count(), 0);
        assert.equal(await dRestrito.getByRole('link', { name: 'Cadastrar pessoa' }).count(), 0);
        await dRestrito.goto(`${base}#/mes`);
        assert.equal(await dRestrito.getByRole('link', { name: 'Montar a escala do mês' }).count(), 0);

        // Volta para Eletrônica: Permissões marca o que está ativo; #/ajustes redireciona para #/ajustes/aparelho; menu hambúrguer esconde categorias.
        await dRestrito.getByLabel('Equipe', { exact: true }).selectOption({ label: 'Eletrônica' });
        await dRestrito.goto(`${base}#/ajustes/permissoes`);
        assert.equal(await dRestrito.getByLabel('Trocar e passar dias de sobreaviso').isChecked(), true);
        assert.equal(await dRestrito.getByLabel('Widget na tela inicial').isChecked(), true);
        assert.equal(await dRestrito.getByLabel('Escolher quem usa este aparelho').isChecked(), false);
        assert.equal(await dRestrito.getByLabel('Modo administrador').isChecked(), false);

        await dRestrito.goto(`${base}#/ajustes`);
        await dRestrito.getByText('Validado pelo convite pessoal. Para mudar, peça a quem convidou você.', { exact: true }).waitFor();
        assert.equal(new URL(dRestrito.url()).hash, '#/ajustes/aparelho', '#/ajustes normaliza para #/ajustes/aparelho');
        assert.equal(await dRestrito.getByLabel('Quem usa este aparelho').count(), 0, 'o seletor fica travado');
        assert.equal(await dRestrito.getByLabel('Modo administrador').count(), 0, 'modo administrador não aparece sem permissão');
        assert.equal(await dRestrito.getByRole('heading', { level: 2, name: 'Sincronia · Eletrônica' }).count(), 0);
        assert.equal(await dRestrito.getByRole('heading', { level: 2, name: 'Feriados' }).count(), 0);

        await dRestrito.getByLabel('Tema', { exact: true }).selectOption('escuro');
        assert.equal(await dRestrito.evaluate(() => document.documentElement.dataset.theme), 'escuro');
        await dRestrito.getByLabel('Tema', { exact: true }).selectOption('sistema');
        await dRestrito.getByRole('radio', { name: 'Azul', exact: true }).click();
        assert.equal(await dRestrito.evaluate(() => document.documentElement.dataset.acento), 'azul');

        await dRestrito.getByRole('button', { name: 'Menu de ajustes', exact: true }).click();
        const gavetaD = dRestrito.locator('#gaveta-ajustes');
        await gavetaD.getByRole('link', { name: 'Este aparelho', exact: true }).waitFor();
        await gavetaD.getByRole('link', { name: 'Permissões', exact: true }).waitFor();
        for (const proibido of ['Equipes', 'Escala', 'Feriados', 'Sincronia e GitHub', 'Convidar colegas', 'Entrar com convite', 'Todos os ajustes']) {
          assert.equal(await gavetaD.getByRole('link', { name: proibido, exact: true }).count(), 0, `${proibido} invisível no menu`);
        }
        await dRestrito.keyboard.press('Escape');
        assert.equal(await dRestrito.locator('nav.nav').isVisible(), true, 'botões inferiores ficam visíveis após fechar o menu');

        // Rotas diretas não autorizadas ficam bloqueadas mesmo tentando forçar localStorage admin.
        await dRestrito.evaluate(() => localStorage.setItem('sobreavisado:admin', '1'));
        for (const rotaProibida of ['#/ajustes/sincronia', '#/ajustes/escala', '#/ajustes/feriados', '#/ajustes/equipes', '#/convite', '#/conectar', '#/entrar', '#/pessoas/nova', '#/montar']) {
          await dRestrito.goto(`${base}${rotaProibida}`);
          await dRestrito.getByText('Este ajuste não está disponível neste convite.').waitFor();
        }

        // Upgrade de um aparelho restrito usando o convite de Super administrador restaura acesso total em ambas as equipes sem vínculo a pessoa.
        await dRestrito.goto(linkSuper);
        await dRestrito.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
        await dRestrito.goto(`${base}#/ajustes/aparelho`);
        await dRestrito.getByText('Super administrador', { exact: true }).waitFor();
        assert.equal(await dRestrito.getByLabel('Modo administrador').isChecked(), true, 'Super admin ativa Modo administrador');
        assert.equal(await dRestrito.getByLabel(/Quem usa este aparelho/).inputValue(), '', 'Super admin não fica preso a nenhuma pessoa');
        await dRestrito.goto(`${base}#/ajustes/equipes`);
        await dRestrito.getByRole('heading', { level: 1, name: 'Equipes' }).waitFor();
      } finally {
        await ctxRestrito.close();
      }

      // Novo link de Super administrador (convite é de uso único).
      await a.evaluate(() => { window.__copiadoSuper = null; });
      await a.getByRole('button', { name: 'Copiar convite', exact: true }).click();
      const linkSuper2 = await a.evaluate(() => window.__copiadoSuper);
      assert.notEqual(linkSuper2, linkSuper, 'cada cópia gera um convite de uso único distinto');

      // Aparelho novo com convite de Super administrador + proteção contra rebaixamento acidental.
      const { contexto: ctxSuper, pagina: dSuper } = await abrirContextoD();
      try {
        await dSuper.goto(linkSuper2);
        await dSuper.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
        assert.equal(await dSuper.getByText('Diga em Ajustes quem usa este aparelho').count(), 0, 'Super admin não pede para escolher pessoa em Agora');
        await dSuper.goto(`${base}#/ajustes/aparelho`);
        await dSuper.getByText('Super administrador', { exact: true }).waitFor();
        assert.equal(await dSuper.getByLabel('Modo administrador').isChecked(), true, 'Super admin entra com Modo administrador ativo');
        await dSuper.getByLabel('Modo administrador').uncheck();
        await dSuper.getByLabel('Equipe', { exact: true }).selectOption({ label: 'Predial' });
        await dSuper.getByLabel(/Quem usa este aparelho/).waitFor();
        await dSuper.goto(`${base}#/convite`);
        await dSuper.getByRole('heading', { level: 1, name: 'Convidar colegas · Predial', exact: true }).waitFor();
        await dSuper.getByLabel('Para quem é este convite?').selectOption({ label: 'Diego Alves' });
        await dSuper.evaluate(() => {
          window.__copiadoSuperPredial = null;
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText: async (texto) => { window.__copiadoSuperPredial = texto; } },
          });
        });
        await dSuper.getByRole('button', { name: 'Copiar convite', exact: true }).click();
        const linkSuperPredial = await dSuper.evaluate(() => window.__copiadoSuperPredial);
        const lidoSuperPredial = lerConvite(linkSuperPredial);
        assert.equal(lidoSuperPredial.equipe, 'Predial');
        assert.equal(lidoSuperPredial.caminho, 'predial.json');
        assert.equal(lidoSuperPredial.pessoaNome, 'Diego Alves');
        await dSuper.getByLabel('Equipe', { exact: true }).selectOption({ label: 'Eletrônica' });
        await dSuper.getByRole('heading', { level: 1, name: 'Convidar colegas · Eletrônica', exact: true }).waitFor();
        await dSuper.getByLabel('Para quem é este convite?').selectOption({ label: 'Ana Lima' });
        await dSuper.getByLabel('Para quem é este convite?').selectOption({ label: 'Bruno Reis' });
        await dSuper.goto(`${base}#/ajustes/permissoes`);
        await dSuper.getByRole('heading', { level: 2, name: 'Permissões · Todas as equipes', exact: true }).waitFor();
        const todasMarcadas = await dSuper.evaluate(() =>
          [...document.querySelectorAll('.permissao-marca')].every((el) => el.checked && el.disabled));
        assert.equal(todasMarcadas, true, 'Super admin tem todas as permissões habilitadas na lista');
        await dSuper.goto(`${base}#/pessoas`);
        await dSuper.getByRole('link', { name: 'Cadastrar pessoa' }).waitFor();
        await dSuper.goto(`${base}#/mes`);
        await dSuper.getByRole('link', { name: 'Montar a escala do mês' }).waitFor();

        // Abrir um convite restrito no mesmo navegador pede confirmação e permite manter acesso.
        await dSuper.goto(achadoPadrao[0]);
        await dSuper.getByText(/Atenção: este convite reduz as permissões deste aparelho\./).waitFor();
        assert.equal(new URL(dSuper.url()).hash, '#/entrar', 'convite que rebaixa acesso redireciona para confirmação');
        await dSuper.getByRole('button', { name: 'Manter meu acesso', exact: true }).click();
        await dSuper.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
        await dSuper.goto(`${base}#/ajustes/equipes`);
        await dSuper.getByRole('heading', { level: 1, name: 'Equipes' }).waitFor();
      } finally {
        await ctxSuper.close();
      }

      // Agora com convite que inclui a permissão de Modo administrador: ele libera a edição, mas não solta a pessoa do
      // convite, que só o convite muda.
      const { contexto: ctxAdmin, pagina: dAdmin } = await abrirContextoD();
      try {
        await dAdmin.goto(achadoAdmin[0]);
        await dAdmin.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
        await dAdmin.goto(`${base}#/ajustes/aparelho`);
        await dAdmin.getByLabel('Modo administrador').check();
        await avisoDe(dAdmin, 'Modo administrador ativado neste aparelho.').waitFor();
        await dAdmin.getByText('Validado pelo convite pessoal. Para mudar, peça a quem convidou você.', { exact: true }).waitFor();
        await dAdmin.getByText('Bruno Reis', { exact: true }).waitFor();
        assert.equal(await dAdmin.getByLabel(/Quem usa este aparelho/).count(), 0, 'o modo administrador não solta a pessoa do convite');

        await dAdmin.getByLabel('Equipe', { exact: true }).selectOption({ label: 'Predial' });
        await dAdmin.goto(`${base}#/pessoas`);
        await dAdmin.getByRole('link', { name: 'Cadastrar pessoa' }).waitFor();
      } finally {
        await ctxAdmin.close();
      }

      // 4) Teto de permissões ao convidar: quem só tem Escala + Convidar + Widget não vê nem concede permissões acima.
      await a.goto(`${base}#/convite`);
      await a.getByRole('button', { name: 'Padrão (usuário comum)', exact: true }).click();
      await a.getByLabel('Ajustes da escala').check();
      await a.getByLabel('Convidar colegas').check();
      await a.evaluate(() => {
        window.__copiadoTeto = null;
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async (texto) => { window.__copiadoTeto = texto; } },
          configurable: true,
        });
      });
      await a.getByRole('button', { name: 'Copiar convite', exact: true }).click();
      const linkTeto = await a.evaluate(() => window.__copiadoTeto);
      assert.match(linkTeto, /^http[^\s]+#convite=[A-Za-z0-9_-]+$/, 'link com teto de permissões copiado');

      const { contexto: ctxTeto, pagina: dConvidar } = await abrirContextoD();
      try {
        await dConvidar.goto(linkTeto);
        await dConvidar.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
        await dConvidar.goto(`${base}#/convite`);
        await dConvidar.getByLabel('Ajustes da escala').waitFor();
        await dConvidar.getByLabel('Convidar colegas').waitFor();
        await dConvidar.getByLabel('Widget na tela inicial').waitFor();
        for (const proibida of ['Modo administrador', 'Feriados', 'Equipes e conexões', 'Cadastro de pessoas', 'Montar escalas', 'Sincronia e GitHub', 'Super administrador (acesso total em todas as equipes)']) {
          assert.equal(await dConvidar.getByLabel(proibida).count(), 0, `teto de convite oculta "${proibida}"`);
        }
        await dConvidar.getByRole('button', { name: 'Mesmas que tenho', exact: true }).click();
        await dConvidar.evaluate(() => {
          window.__copiadoSub = null;
          Object.defineProperty(navigator, 'clipboard', {
            value: { writeText: async (texto) => { window.__copiadoSub = texto; } },
            configurable: true,
          });
        });
        await dConvidar.getByRole('button', { name: 'Copiar convite', exact: true }).click();
        const subLink = await dConvidar.evaluate(() => window.__copiadoSub);
        const subConvite = lerConvite(subLink);
        assert.deepEqual(subConvite.perms, ['escala', 'convidar', 'widget'], 'sub-convite não ultrapassa as permissões próprias');
        assert.equal(Object.hasOwn(subConvite, 'superAdmin'), false, 'sub-convite não gera Super admin');
      } finally {
        await ctxTeto.close();
      }
    });

    await passo('menu hambúrguer e categorias de Ajustes: navegação com 3 abas, gaveta dividida por categorias, foco por Escape e sem rolagem horizontal', async () => {
      await a.goto(`${base}#/`);
      await a.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
      assert.deepEqual(
        await a.locator('nav.nav a').allInnerTexts(),
        ['Agora', 'Mês', 'Pessoas'],
        'barra inferior tem só os três destinos principais',
      );
      assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'sem rolagem horizontal em Agora');

      const botaoMenu = a.getByRole('button', { name: 'Menu de ajustes', exact: true });
      await botaoMenu.click();
      const gaveta = a.locator('#gaveta-ajustes');
      await gaveta.locator('a', { hasText: 'Escala' }).waitFor();
      for (const titulo of ['Equipes', 'Escala', 'Feriados', 'Exportar', 'Sincronia e GitHub', 'Este aparelho', 'Permissões', 'Widget e versão', 'Licença']) {
        await gaveta.getByRole('link', { name: titulo, exact: true }).waitFor();
      }
      assert.equal(await gaveta.getByRole('link', { name: 'Todos os ajustes', exact: true }).count(), 0, 'menu não tem mais Todos os ajustes');
      await capturar(a, '19-menu-hamburguer');

      await gaveta.getByRole('link', { name: 'Licença', exact: true }).click();
      await a.getByRole('heading', { level: 1, name: 'Licença', exact: true }).waitFor();
      assert.equal(new URL(a.url()).hash, '#/ajustes/licenca');
      await a.getByRole('heading', { level: 2, name: 'Em resumo', exact: true }).waitFor();
      await a.getByRole('heading', { level: 2, name: 'Licença MIT', exact: true }).waitFor();
      await a.getByRole('heading', { level: 2, name: 'Avisos de terceiros', exact: true }).waitFor();
      await a.getByText(/Copyright \(c\) 2026 Ângelo Moisés Alves/).waitFor();
      await a.getByText(/Bricolage Grotesque/).waitFor();
      await a.getByText(/Lucide Icons/).waitFor();
      assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'sem rolagem horizontal em Licença');

      await botaoMenu.click();
      await gaveta.getByRole('link', { name: 'Escala', exact: true }).click();
      await a.getByRole('heading', { level: 1, name: 'Escala', exact: true }).waitFor();
      assert.equal(new URL(a.url()).hash, '#/ajustes/escala');
      assert.equal(await gaveta.evaluate((el) => el.classList.contains('aberta')), false, 'gaveta fecha ao navegar');
      assert.equal(await a.locator('nav.nav').isVisible(), true, 'barra inferior continua visível');
      await a.locator('.trilha').getByText('Ajustes', { exact: true }).waitFor();
      assert.equal(await a.getByRole('heading', { name: 'Feriados', exact: true }).count(), 0, 'categoria isolada não mistura outras seções');

      await botaoMenu.click();
      await a.keyboard.press('Escape');
      assert.equal(await gaveta.evaluate((el) => el.classList.contains('aberta')), false, 'Escape fecha a gaveta');
      assert.equal(await a.locator('nav.nav').isVisible(), true, 'barra inferior continua visível após Escape');
      assert.equal(await a.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Menu de ajustes', 'foco volta ao botão do menu');

      await a.goto(`${base}#/ajustes`);
      await a.getByRole('heading', { level: 1, name: 'Este aparelho', exact: true }).waitFor();
      assert.equal(new URL(a.url()).hash, '#/ajustes/aparelho', '#/ajustes normaliza para #/ajustes/aparelho');
      assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'sem rolagem horizontal em Ajustes');
    });

    await passo('responsividade em computador (1280x800) e altura invariável dos cartões ao trocar de equipe', async () => {
      const semColisao = async (seletor, descricao) => {
        const colisoes = await a.evaluate((sel) => {
          const achados = [];
          for (const container of document.querySelectorAll(sel)) {
            const filhos = [...container.children].filter((el) => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            });
            for (let i = 0; i < filhos.length; i++) {
              for (let j = i + 1; j < filhos.length; j++) {
                const a = filhos[i].getBoundingClientRect();
                const b = filhos[j].getBoundingClientRect();
                const sobrepoe = a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
                if (sobrepoe) achados.push(`${filhos[i].textContent?.trim()} <-> ${filhos[j].textContent?.trim()}`);
              }
            }
          }
          return achados;
        }, seletor);
        assert.deepEqual(colisoes, [], `sem colisão em ${descricao}`);
      };

      const medirCartoesAgora = () => a.evaluate(() => ({
        cartoes: [...document.querySelectorAll('.agora-equipes > .cartao.agora-destaque')].map((el) => {
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
        }),
      }));

      // 1) No celular (390x844), os cartões das equipes ficam lado a lado com mesma altura, sem botões de troca, e todas as semanas aparecem abaixo.
      await a.goto(`${base}#/`);
      await a.locator('.agora-equipes > .cartao.agora-destaque').nth(1).waitFor();
      assert.equal(await a.getByRole('button', { name: 'Ver semana' }).count(), 0, 'Agora não tem botão Ver semana');
      assert.equal(await a.getByText('Em exibição').count(), 0, 'Agora não tem selo Em exibição');
      assert.equal(await a.locator('[aria-label="Detalhes da equipe"]').count(), 0, 'Agora não tem chips de troca de equipe');
      await a.getByRole('heading', { level: 2, name: 'Esta semana · Eletrônica', exact: true }).waitFor();
      await a.getByRole('heading', { level: 2, name: 'Esta semana · Predial', exact: true }).waitFor();

      const mobAntes = await medirCartoesAgora();
      assert.equal(mobAntes.cartoes.length, 2);
      assert.ok(Math.abs(mobAntes.cartoes[0].y - mobAntes.cartoes[1].y) <= 1, 'celular: cartões das equipes ficam lado a lado');
      assert.ok(Math.abs(mobAntes.cartoes[0].height - mobAntes.cartoes[1].height) <= 1, 'celular: cartões têm a mesma altura');
      await semColisao('.agora-destaque-cabeca, .agora-destaque-equipe, .acoes, .nav ul', 'Agora (celular)');
      const cabecaAcimaMob = await a.evaluate(() => [...document.querySelectorAll('.agora-equipes > .cartao.agora-destaque')].every((el) => {
        const cab = el.querySelector('.agora-destaque-cabeca')?.getBoundingClientRect();
        const foto = el.querySelector('.avatar-128')?.getBoundingClientRect();
        return Boolean(cab && foto && el.querySelector('.agora-equipe-etiqueta')?.textContent === 'Equipe' && cab.bottom <= foto.top + 1);
      }));
      assert.equal(cabecaAcimaMob, true, 'celular: cabeçalho Equipe fica acima da foto');
      const brunoTruncado = await a.evaluate(() =>
        [...document.querySelectorAll('.semana-dia-pessoa')].some((el) => el.textContent === 'Bruno' && el.scrollWidth > el.clientWidth + 1));
      assert.equal(brunoTruncado, false, 'celular: "Bruno" cabe inteiro na faixa da semana');

      // Em Agora, o seletor de equipes não aparece; ele aparece apenas nas páginas que operam sobre a equipe ativa.
      assert.equal(await a.locator('.topo-equipe').count(), 0, 'celular: Agora não exibe seletor de equipe');

      // 2) Em tela grande (1280x800), painéis usam grade de computador, detalhes abrem na caixa sobreposta e sem colisão.
      await a.setViewportSize({ width: 1280, height: 800 });
      try {
        await a.goto(`${base}#/`);
        await a.locator('.agora-equipes > .cartao.agora-destaque').nth(1).waitFor();
        assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'desktop: sem rolagem horizontal em Agora');
        assert.equal(await a.locator('.topo-equipe').count(), 0, 'desktop: Agora não exibe seletor de equipe');
        const deskAntes = await medirCartoesAgora();
        assert.equal(deskAntes.cartoes.length, 2);
        assert.ok(Math.abs(deskAntes.cartoes[0].y - deskAntes.cartoes[1].y) <= 1, 'desktop: cartões das equipes ficam lado a lado');
        assert.ok(deskAntes.cartoes[1].x > deskAntes.cartoes[0].x, 'desktop: segundo cartão fica à direita do primeiro');
        assert.ok(Math.abs(deskAntes.cartoes[0].height - deskAntes.cartoes[1].height) <= 1, 'desktop: cartões irmãos têm a mesma altura');

        for (const rotaSemSeletor of ['#/ajustes/equipes', '#/ajustes/app', '#/ajustes/licenca', '#/entrar']) {
          await a.goto(`${base}${rotaSemSeletor}`);
          assert.equal(await a.locator('.topo-equipe').count(), 0, `${rotaSemSeletor} não exibe seletor de equipe`);
        }
        for (const rotaComSeletor of ['#/mes', '#/pessoas', '#/ajustes/aparelho', '#/ajustes/exportar', '#/convite']) {
          await a.goto(`${base}${rotaComSeletor}`);
          assert.equal(await a.locator('.topo-equipe').count(), 1, `${rotaComSeletor} exibe seletor de equipe`);
        }
        await a.goto(`${base}#/`);
        await a.locator('.agora-equipes > .cartao.agora-destaque').nth(1).waitFor();
        await semColisao('.agora-destaque-cabeca, .agora-destaque-equipe, .acoes, .nav ul', 'Agora (desktop)');
        const cabecaAcimaDesk = await a.evaluate(() => [...document.querySelectorAll('.agora-equipes > .cartao.agora-destaque')].every((el) => {
          const cab = el.querySelector('.agora-destaque-cabeca')?.getBoundingClientRect();
          const foto = el.querySelector('.avatar-128')?.getBoundingClientRect();
          return Boolean(cab && foto && el.querySelector('.agora-equipe-etiqueta')?.textContent === 'Equipe' && cab.bottom <= foto.top + 1);
        }));
        assert.equal(cabecaAcimaDesk, true, 'desktop: cabeçalho Equipe fica acima da foto');
        const agoraPaineis = await a.evaluate(() => {
          const pri = document.querySelector('.grade-painel > .painel-principal')?.getBoundingClientRect();
          const lat = document.querySelector('.grade-painel > .painel-lateral')?.getBoundingClientRect();
          return { priX: pri?.x ?? 0, latX: lat?.x ?? 0, latW: Math.round(lat?.width ?? 0) };
        });
        assert.ok(agoraPaineis.latX > agoraPaineis.priX, 'desktop: Próximos dias fica ao lado da semana');
        assert.ok(agoraPaineis.latW <= 360, `desktop: painel lateral compacto (<= 360px), deu ${agoraPaineis.latW}`);
        await capturar(a, '20-desktop-agora');

        // Clicar no cartão abre a caixa sobreposta com detalhes (prazo, Depois e WhatsApp).
        await a.locator('.agora-equipes .agora-cartao-botao').first().click();
        const folhaAgora = a.locator('dialog.folha');
        await folhaAgora.getByRole('heading', { level: 2, name: 'Eletrônica' }).waitFor();
        await folhaAgora.getByText('Ana Lima').waitFor();
        await folhaAgora.getByText(/^Até /).waitFor();
        await folhaAgora.getByText('Depois', { exact: true }).waitFor();
        await folhaAgora.getByRole('link', { name: 'Mandar mensagem no WhatsApp' }).waitFor();
        await folhaAgora.getByRole('button', { name: 'Fechar' }).click();
        await folhaAgora.waitFor({ state: 'detached' });

        await a.goto(`${base}#/mes`);
        await a.locator('.calendario').waitFor();
        assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'desktop: sem rolagem horizontal em Mês');
        await semColisao('.painel-principal .acoes', 'Mês ações (desktop)');
        const mesLayout = await a.evaluate(() => {
          const cal = document.querySelector('.calendario')?.getBoundingClientRect();
          const lat = document.querySelector('.painel-lateral')?.getBoundingClientRect();
          const botoes = [...document.querySelectorAll('.painel-principal .acoes > .botao')]
            .map((el) => ({ texto: el.textContent.trim(), y: Math.round(el.getBoundingClientRect().y) }));
          return { calX: cal?.x ?? 0, latX: lat?.x ?? 0, botoes };
        });
        assert.ok(mesLayout.latX > mesLayout.calX, 'desktop: resumo/pedidos de Mês ficam na coluna lateral');
        // As duas ações de quem monta a escala ficam numa linha. A edição do mês (a da Escala livre, que o aparelho de
        // quem criou a equipe tem, e a do modo administrador) vem depois delas e, na coluna de 684 px, desce para a
        // linha de baixo: três não cabem numa.
        const [montar, passar, ...outros] = mesLayout.botoes;
        assert.deepEqual([montar.texto, passar.texto], ['Montar a escala do mês', 'Passar dias para outra pessoa'], 'desktop: as ações de Mês, na ordem');
        assert.ok(Math.abs(montar.y - passar.y) <= 2, 'desktop: Montar e Passar ficam na mesma linha');
        assert.deepEqual(outros.map((botao) => botao.texto), ['Editar planilha deste mês'], 'desktop: com a Escala livre, a edição do mês vem por último');
        await capturar(a, '21-desktop-mes');

        await a.goto(`${base}#/pessoas`);
        await a.locator('.lista').waitFor();
        assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'desktop: sem rolagem horizontal em Pessoas');
        const pessoasLayout = await a.evaluate(() => {
          const pri = document.querySelector('.painel-principal')?.getBoundingClientRect();
          const lat = document.querySelector('.painel-lateral')?.getBoundingClientRect();
          return { priX: pri?.x ?? 0, latX: lat?.x ?? 0 };
        });
        assert.ok(pessoasLayout.latX > pessoasLayout.priX, 'desktop: Ausências em Pessoas fica na coluna lateral');

        await a.goto(`${base}#/ajustes/aparelho`);
        await a.locator('.secao-cartao').waitFor();
        assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'desktop: sem rolagem horizontal em Ajustes');
        const larguraAjustes = await a.evaluate(() => Math.round(document.querySelector('.secao-cartao').getBoundingClientRect().width));
        assert.ok(larguraAjustes <= 720, `desktop: Ajustes mantém largura legível (<= 720px), deu ${larguraAjustes}`);
        await semColisao('.opcoes-cores', 'cores (desktop)');
        const coresLinha = await a.evaluate(() =>
          [...document.querySelectorAll('.opcoes-cores .opcao')].map((el) => Math.round(el.getBoundingClientRect().y)));
        assert.equal(coresLinha.length, 5);
        assert.ok(Math.max(...coresLinha) - Math.min(...coresLinha) <= 2, 'desktop: as 5 cores ficam em uma única linha');

        await a.goto(`${base}#/ajustes/equipes`);
        await a.locator('.equipe-linha').first().waitFor();
        await semColisao('.equipe-linha, .equipe-linha .acoes', 'Equipes (desktop)');
        const equipeMesmaLinha = await a.evaluate(() => {
          const linha = document.querySelector('.equipe-linha');
          const info = linha?.querySelector('.equipe-info')?.getBoundingClientRect();
          const acoes = linha?.querySelector('.acoes')?.getBoundingClientRect();
          const botoes = [...(linha?.querySelectorAll('.acoes > .botao') ?? [])].map((el) => Math.round(el.getBoundingClientRect().y));
          return { mesmaLinha: Boolean(info && acoes && acoes.top < info.bottom), botoes };
        });
        assert.equal(equipeMesmaLinha.mesmaLinha, true, 'desktop: ações da equipe ficam na mesma linha que o nome');
        assert.ok(Math.max(...equipeMesmaLinha.botoes) - Math.min(...equipeMesmaLinha.botoes) <= 2, 'desktop: botões da linha de equipe em 1 linha');

        await a.goto(`${base}#/convite`);
        await a.locator('.opcoes-grade .caixa').first().waitFor();
        assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'desktop: sem rolagem horizontal em Convidar');
        await semColisao('.opcoes-grade, .acoes', 'Convidar (desktop)');
        const conviteLayout = await a.evaluate(() => {
          const caixas = [...document.querySelectorAll('.opcoes-grade')].at(-1)?.querySelectorAll('.caixa') ?? [];
          const rects = [...caixas].map((el) => ({ x: Math.round(el.getBoundingClientRect().x), y: Math.round(el.getBoundingClientRect().y), width: Math.round(el.getBoundingClientRect().width) }));
          const primeiraLinha = rects.filter((r) => Math.abs(r.y - rects[0].y) <= 2);
          const perfis = [...document.querySelectorAll('fieldset .acoes > .botao')].map((el) => Math.round(el.getBoundingClientRect().y));
          return { larguras: rects.map((r) => r.width), colunasPrimeiraLinha: primeiraLinha.length, perfis };
        });
        assert.ok(Math.max(...conviteLayout.larguras) - Math.min(...conviteLayout.larguras) <= 2, 'desktop: caixas de permissão alinhadas com largura uniforme');
        assert.equal(conviteLayout.colunasPrimeiraLinha, 3, 'desktop: grade de 9 permissões distribui 3 colunas na primeira linha');
        assert.ok(Math.max(...conviteLayout.perfis) - Math.min(...conviteLayout.perfis) <= 2, 'desktop: botões de perfil em 1 linha');
        await capturar(a, '22-desktop-convite');
      } finally {
        await a.setViewportSize({ width: 390, height: 844 });
      }
    });

    await passo('tela inicial centraliza o dia atual e deslize horizontal troca semana e mês sem abrir o dia', async () => {
      const deslizar = async (pagina, seletor, dx, dy = 0) => {
        await pagina.waitForFunction(() => [...document.querySelectorAll('.carrossel')].every((c) => c.querySelectorAll('.carrossel-painel').length === 1));
        const alvo = pagina.locator(seletor).first();
        await alvo.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        const caixa = await alvo.boundingBox();
        assert.ok(caixa, `caixa de ${seletor}`);
        const x = caixa.x + caixa.width / 2;
        const y = caixa.y + caixa.height / 2;
        await pagina.mouse.move(x, y);
        await pagina.mouse.down();
        await pagina.mouse.move(x + dx, y + dy, { steps: 6 });
        await pagina.mouse.up();
      };

      // 1) Com o relógio em domingo 2026-12-06, dom 6 fica exatamente no meio (índice 3).
      const domingo = new Date('2026-12-06T12:00:00');
      await a.clock.setFixedTime(domingo);
      try {
        await a.goto(`${base}#/`);
        await a.locator('.semana').first().waitFor();
        const diasDomingo = await a.locator('.semana').first().locator('.semana-dia').evaluateAll((els) => els.map((el) => ({
          nome: el.querySelector('.semana-dia-nome')?.textContent,
          numero: el.querySelector('.semana-dia-numero')?.textContent,
          atual: el.getAttribute('aria-current'),
        })));
        assert.equal(diasDomingo.length, 7);
        assert.deepEqual(diasDomingo.map((d) => `${d.nome} ${d.numero}`), [
          'qui 3', 'sex 4', 'sáb 5', 'dom 6', 'seg 7', 'ter 8', 'qua 9',
        ], 'dia atual (dom 6) fica centralizado na faixa');
        assert.equal(diasDomingo[3].atual, 'date', 'índice central marcado como hoje');
      } finally {
        await a.clock.setFixedTime(AGORA);
      }

      // 2) No AGORA (qui 3), sem setas de semana, deslizar na faixa da semana é fluido (1:1 com 3 painéis durante o arraste), sem fim e com altura/largura/colunas fixas.
      await a.goto(`${base}#/mes`);
      await a.goto(`${base}#/`);
      await a.locator('.semana').first().waitFor();
      assert.equal(await a.locator('.secao-cabeca-semana .botao-icone').count(), 0, 'setas de seleção de semana foram removidas');
      const medirSemana = () => a.evaluate(() => {
        const el = document.querySelector('.semana');
        const r = el.getBoundingClientRect();
        const cols = [...el.querySelectorAll('.semana-dia')].map((d) => Math.round(d.getBoundingClientRect().width));
        return { y: Math.round(r.y), bottom: Math.round(r.bottom), height: Math.round(r.height), width: Math.round(r.width), cols };
      });
      await a.evaluate(() => document.querySelector('.semana')?.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const sem0 = await medirSemana();
      const ySemana0 = sem0.y;

      // Durante o arraste (antes de soltar), o carrossel monta 3 painéis e aplica translate3d ao vivo.
      const caixaSem = await a.locator('.semana').first().boundingBox();
      await a.mouse.move(caixaSem.x + caixaSem.width / 2, caixaSem.y + caixaSem.height / 2);
      await a.mouse.down();
      await a.mouse.move(caixaSem.x + caixaSem.width / 2 - 140, caixaSem.y + caixaSem.height / 2, { steps: 6 });
      const duranteArraste = await a.evaluate(() => ({
        paineis: document.querySelectorAll('.carrossel').item(0)?.querySelectorAll('.carrossel-painel').length ?? 0,
        transform: document.querySelector('.carrossel-trilho')?.style.transform ?? '',
      }));
      assert.equal(duranteArraste.paineis, 3, 'durante o arraste, carrossel monta os 3 painéis');
      assert.ok(duranteArraste.transform.includes('translate3d('), 'trilho acompanha o ponteiro 1:1');
      await a.mouse.up();

      await a.getByRole('heading', { level: 2, name: /^Próxima semana/ }).first().waitFor();
      await a.waitForFunction(() => document.querySelector('.carrossel')?.querySelectorAll('.carrossel-painel').length === 1);
      assert.equal(await a.locator('dialog.folha').count(), 0, 'deslizar semana não abre folha do dia');
      const sem1 = await medirSemana();
      assert.ok(Math.abs(sem1.y - ySemana0) <= 1 && Math.abs(sem1.height - sem0.height) <= 1 && Math.abs(sem1.width - sem0.width) <= 1, 'semana +1 mantém y, altura e largura fixos');
      assert.deepEqual(sem1.cols, sem0.cols, 'semana +1 mantém largura das 7 colunas');

      const diasProxima = await a.locator('.semana').first().locator('.semana-dia-numero').allInnerTexts();
      assert.deepEqual(diasProxima, ['7', '8', '9', '10', '11', '12', '13']);

      // Continua sem fim para +2 semanas, mantendo referência nas duas equipes ao voltar passo a passo e por Hoje.
      const conferirSemanas = async (numerosEsperados, indiceHoje) => {
        await a.waitForFunction(() => [...document.querySelectorAll('.carrossel')].every((c) => c.querySelectorAll('.carrossel-painel').length === 1));
        const faixas = await a.locator('.semana').evaluateAll((els) => els.map((el) => ({
          numeros: [...el.querySelectorAll('.semana-dia-numero')].map((n) => n.textContent),
          hoje: [...el.querySelectorAll('.semana-dia')].map((b) => b.getAttribute('aria-current')),
        })));
        assert.ok(faixas.length >= 2, 'duas equipes visíveis');
        for (const f of faixas) {
          assert.deepEqual(f.numeros, numerosEsperados);
          const esperados = numerosEsperados.map((_, i) => (i === indiceHoje ? 'date' : null));
          assert.deepEqual(f.hoje, esperados);
        }
      };

      await conferirSemanas(['7', '8', '9', '10', '11', '12', '13'], -1);

      await deslizar(a, '.semana', -140, 0);
      await a.getByRole('heading', { level: 2, name: /^Em 2 semanas/ }).first().waitFor();
      const sem2 = await medirSemana();
      assert.ok(Math.abs(sem2.y - ySemana0) <= 1 && Math.abs(sem2.height - sem0.height) <= 1 && Math.abs(sem2.width - sem0.width) <= 1, 'semana +2 mantém y, altura e largura fixos');
      assert.deepEqual(sem2.cols, sem0.cols, 'semana +2 mantém largura das 7 colunas');
      await conferirSemanas(['14', '15', '16', '17', '18', '19', '20'], -1);

      // Volta um passo por deslize (+2 -> +1) e mais um (+1 -> 0): "hoje" reaparece exatamente no índice 3.
      await deslizar(a, '.semana', 140, 0);
      await a.getByRole('heading', { level: 2, name: /^Próxima semana/ }).first().waitFor();
      await conferirSemanas(['7', '8', '9', '10', '11', '12', '13'], -1);

      await deslizar(a, '.semana', 140, 0);
      await a.getByRole('heading', { level: 2, name: /^Esta semana/ }).first().waitFor();
      await conferirSemanas(['30', '1', '2', '3', '4', '5', '6'], 3);

      // Avança +1 e volta por Hoje (passo === -1): mantém referência.
      await deslizar(a, '.semana', -140, 0);
      await a.getByRole('heading', { level: 2, name: /^Próxima semana/ }).first().waitFor();
      await a.getByRole('button', { name: 'Voltar para esta semana' }).first().click();
      await a.getByRole('heading', { level: 2, name: /^Esta semana/ }).first().waitFor();
      await conferirSemanas(['30', '1', '2', '3', '4', '5', '6'], 3);

      await deslizar(a, '.semana', 140, 0);
      await a.getByRole('heading', { level: 2, name: /^Semana passada/ }).first().waitFor();
      const semMenos1 = await medirSemana();
      assert.ok(Math.abs(semMenos1.y - ySemana0) <= 1 && Math.abs(semMenos1.height - sem0.height) <= 1 && Math.abs(semMenos1.width - sem0.width) <= 1, 'semana -1 mantém y, altura e largura fixos');
      assert.deepEqual(semMenos1.cols, sem0.cols, 'semana -1 mantém largura das 7 colunas');
      await conferirSemanas(['23', '24', '25', '26', '27', '28', '29'], -1);

      await a.getByRole('button', { name: 'Voltar para esta semana' }).first().click();
      await a.getByRole('heading', { level: 2, name: /^Esta semana/ }).first().waitFor();
      await conferirSemanas(['30', '1', '2', '3', '4', '5', '6'], 3);

      // Arrasto vertical na semana não troca de semana.
      await deslizar(a, '.semana', 0, -100);
      await a.getByRole('heading', { level: 2, name: /^Esta semana/ }).first().waitFor();

      // 3) Em Mês, sem setas de mês, com altura e largura estáveis entre meses de 4, 5 e 6 semanas; deslizar é fluido e sem salto; clique normal abre.
      await a.goto(`${base}#/mes/2026-12`);
      await a.getByRole('heading', { level: 1, name: 'Dezembro de 2026' }).waitFor();
      assert.equal(await a.locator('.cabeca-mes .botao-icone').count(), 0, 'setas de seleção de mês foram removidas');
      assert.equal(await a.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter), 'stable', 'scrollbar-gutter reservado');
      const medirCalendario = () => a.evaluate(() => {
        const cal = document.querySelector('.calendario');
        const r = cal.getBoundingClientRect();
        const cols = [...cal.querySelectorAll('.calendario-semana:last-child .calendario-dia')].map((el) => Math.round(el.getBoundingClientRect().width));
        return { y: Math.round(r.y), bottom: Math.round(r.bottom), height: Math.round(r.height), width: Math.round(r.width), cols };
      });
      const calDez = await medirCalendario();

      await deslizar(a, '.calendario', -160, 0);
      await a.getByRole('heading', { level: 1, name: 'Janeiro de 2027' }).waitFor();
      assert.equal(await a.locator('dialog.folha').count(), 0, 'deslizar para próximo mês não abre folha do dia');
      const calJan = await medirCalendario();
      assert.ok(Math.abs(calJan.y - calDez.y) <= 1 && Math.abs(calJan.height - calDez.height) <= 1, 'mês +1 mantém y e altura fixos');

      // Fevereiro de 2027 (4 semanas, sem escala aceita): altura, y, largura e colunas idênticas às de 5 semanas.
      await deslizar(a, '.calendario', -160, 0);
      await a.getByRole('heading', { level: 1, name: 'Fevereiro de 2027' }).waitFor();
      const calFev = await medirCalendario();
      assert.ok(Math.abs(calFev.y - calDez.y) <= 1 && Math.abs(calFev.height - calDez.height) <= 1, '4 semanas tem mesma altura e y que 5 semanas');
      assert.ok(Math.abs(calFev.width - calDez.width) <= 1, 'largura do calendário não varia entre meses');
      assert.deepEqual(calFev.cols, calDez.cols, 'largura das 7 colunas não varia');

      // Maio de 2027 (6 semanas): altura e largura idênticas às de 4 e 5 semanas.
      await a.goto(`${base}#/mes/2027-05`);
      await a.getByRole('heading', { level: 1, name: 'Maio de 2027' }).waitFor();
      const calMai = await medirCalendario();
      assert.ok(Math.abs(calMai.y - calDez.y) <= 1 && Math.abs(calMai.height - calDez.height) <= 1, '6 semanas tem mesma altura e y que 5 semanas');
      assert.ok(Math.abs(calMai.width - calDez.width) <= 1, '6 semanas mantém mesma largura');
      assert.deepEqual(calMai.cols, calDez.cols, '6 semanas mantém mesma largura das 7 colunas');

      await a.getByRole('link', { name: 'Voltar para o mês de hoje' }).click();
      await a.getByRole('heading', { level: 1, name: 'Dezembro de 2026' }).waitFor();
      const calVolta = await medirCalendario();
      assert.ok(Math.abs(calVolta.y - calDez.y) <= 1 && Math.abs(calVolta.height - calDez.height) <= 1, 'volta para mês atual sem salto');

      await deslizar(a, '.calendario', 0, -120);
      await a.getByRole('heading', { level: 1, name: 'Dezembro de 2026' }).waitFor();

      await a.locator('.calendario-dia:not([data-fora])').first().click();
      await a.locator('dialog.folha').waitFor();
      await a.locator('dialog.folha').getByRole('button', { name: 'Fechar' }).click();
      await a.locator('dialog.folha').waitFor({ state: 'detached' });
    });

    await passo('revogação de convite encerra totalmente o acesso do convidado e bloqueia o link', async () => {
      // Garante que a equipe ativa em A é a Principal (escala.json) e inclui Predial em ver.
      await a.goto(`${base}#/convite`);
      await a.getByRole('heading', { level: 1, name: /Convidar colegas/ }).waitFor();
      await a.getByRole('button', { name: 'Padrão (usuário comum)', exact: true }).click();
      await a.getByLabel('Para quem é este convite?').selectOption({ label: 'Ana Lima' });
      await a.getByLabel('Predial', { exact: true }).check();
      await a.evaluate(() => {
        window.__copiadoRevogacao = null;
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async (texto) => { window.__copiadoRevogacao = texto; } },
          configurable: true,
        });
      });
      await a.getByRole('button', { name: 'Copiar convite', exact: true }).click();
      const linkRevogavel = await a.evaluate(() => window.__copiadoRevogacao);
      const lidoRevogavel = lerConvite(linkRevogavel);
      assert.ok(lidoRevogavel.id, 'convite emitido leva identificador único');
      const linhaNova = a.locator('.convite-linha').filter({ hasText: 'Ana Lima' }).first();
      await abrirConvite(linhaNova);
      await linhaNova.getByText('Disponível', { exact: true }).waitFor();

      const ctxRev = await navegador.newContext({
        viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
        userAgent: UA_ANDROID, locale: 'pt-BR', timezoneId: FUSO, serviceWorkers: 'allow',
      });
      await ctxRev.addInitScript(() => {
        localStorage.setItem('sobreavisado:api', 'falsa');
      });
      const pagRev = await ctxRev.newPage();
      await pagRev.clock.setFixedTime(AGORA);
      try {
        await pagRev.goto(linkRevogavel);
        await pagRev.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
        await pagRev.getByRole('heading', { level: 2, name: 'Próximos dias de Ana' }).waitFor();

        // Segundo aparelho tentando reutilizar o mesmo convite de uso único é bloqueado.
        const ctxSegundo = await navegador.newContext({
          viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
          userAgent: UA_ANDROID, locale: 'pt-BR', timezoneId: FUSO, serviceWorkers: 'allow',
        });
        await ctxSegundo.addInitScript(() => {
          localStorage.setItem('sobreavisado:api', 'falsa');
        });
        const pagSegundo = await ctxSegundo.newPage();
        await pagSegundo.clock.setFixedTime(AGORA);
        try {
          await pagSegundo.goto(linkRevogavel);
          await pagSegundo.getByText('Este convite já foi usado. Peça um novo convite a quem administra a equipe.').waitFor();
          assert.equal(new URL(pagSegundo.url()).hash, '#/entrar', 'convite já usado é recusado em #/entrar');
        } finally {
          await ctxSegundo.close();
        }

        // Admin sincroniza e vê o selo "Usado" e as permissões concedidas, depois revoga o convite emitido em #/convite.
        await a.getByRole('button', { name: 'Sincronizar agora' }).click();
        await a.goto(`${base}#/convite`);
        const linhaAna = a.locator('.convite-linha').filter({ hasText: 'Ana Lima' }).first();
        await abrirConvite(linhaAna);
        await linhaAna.getByText('Usado', { exact: true }).waitFor();
        await linhaAna.getByText('Eletrônica: participa, com Widget na tela inicial · Predial: só consulta', { exact: true }).waitFor();
        await linhaAna.getByRole('button', { name: 'Revogar' }).click();
        await a.locator('dialog').getByRole('button', { name: 'Revogar convite' }).click();
        // Sem abrir de novo: o item aberto continua aberto quando a lista se redesenha.
        await linhaAna.getByText('Revogado', { exact: true }).waitFor();

        // Aparelho revogado sincroniza: perde acesso às duas equipes e limpa tudo localmente.
        await pagRev.getByRole('button', { name: 'Sincronizar agora' }).click();
        await pagRev.locator('#conteudo').getByText(/Seu convite para .* foi revogado\. O acesso neste aparelho foi encerrado\./).waitFor();
        assert.equal(await pagRev.getByRole('button', { name: 'Sincronizar agora' }).count(), 0, 'sem equipes conectadas após revogação');
        assert.equal(await pagRev.getByRole('heading', { level: 2, name: 'Próximos dias de Ana' }).count(), 0, 'dados pessoais removidos');

        // Recarregamento mantém aparelho sem acesso e sem dados.
        await pagRev.reload();
        await pagRev.getByText(/Seu convite para .* foi revogado\. O acesso neste aparelho foi encerrado\./).waitFor();
        assert.equal(await pagRev.getByRole('button', { name: 'Sincronizar agora' }).count(), 0, 'após recarregar continua desconectado');

        // Excluir histórico de revogados remove da lista visível, mas mantém o link bloqueado.
        await a.getByRole('button', { name: 'Excluir histórico de revogados', exact: true }).click();
        await a.locator('dialog').getByRole('button', { name: 'Excluir histórico' }).click();
        await a.getByText('Histórico de convites revogados excluído.').waitFor();
        assert.equal(await a.locator('.convite-linha[data-revogado="true"]').count(), 0, 'histórico de revogados removido da lista');

        // Tentar reabrir o link revogado continua bloqueado em #/entrar mesmo após excluir o histórico.
        await pagRev.goto(linkRevogavel);
        await pagRev.getByText('Este convite foi revogado. Peça um novo convite a quem administra a equipe.').waitFor();
        assert.equal(new URL(pagRev.url()).hash, '#/entrar', 'link revogado é recusado em #/entrar');
      } finally {
        await ctxRev.close();
      }
    });

    await passo('Ajustes Exportar salva modelo e logo cifrados na equipe e restringe edição a administradores', async () => {
      await a.goto(`${base}#/ajustes/exportar`);
      await a.getByRole('heading', { level: 1, name: 'Exportar', exact: true }).waitFor();
      assert.equal(await a.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'sem rolagem horizontal em Exportar');

      await a.getByLabel('Modelo da empresa').check();
      await a.getByLabel('Área').fill('MANUTENÇÃO');
      await a.getByLabel('Título linha 1').fill('SISTEMA DE GESTÃO DA QUALIDADE');
      await a.getByLabel('Título linha 2').fill('SOBREAVISO');
      await a.getByLabel('Código do formulário').fill('0123');
      await a.getByLabel('Revisão').fill('01');
      await a.getByLabel('Data do formulário').fill('10/01/2026');
      await a.getByLabel('Telefone de sobreaviso').fill('(11) 99999-0000');

      const pngMinimo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW0cAAAAASUVORK5CYII=', 'base64');
      await a.getByLabel('Logo da empresa (imagem)').setInputFiles({
        name: 'logo.png',
        mimeType: 'image/png',
        buffer: pngMinimo,
      });
      await a.locator('.exportar-logo-previa').waitFor({ state: 'visible' });
      const logoPrevia = await a.locator('.exportar-logo-previa').getAttribute('src');
      assert.match(logoPrevia || '', /^data:image\/jpeg;base64,/, 'logo convertido para JPEG');

      await a.getByRole('button', { name: 'Salvar modelo da equipe', exact: true }).click();
      await a.getByText('Modelo de exportação salvo na equipe.').waitFor();
      await a.getByRole('button', { name: 'Sincronizar agora' }).click();
      await esperarSemPendencia(a, 'modelo de exportação subiu');

      const bruto = github.arquivos.get('escala.json').conteudo;
      for (const segredo of ['MANUTENÇÃO', '0123', '99999-0000', 'data:image/jpeg']) {
        assert.equal(bruto.includes(segredo), false, `"${segredo}" não vai às claras para o GitHub`);
      }
      const remoto = await decifrar(deBase64Url(conexao.chave), JSON.parse(bruto));
      assert.equal(remoto.formato, 10, 'documento remoto gravado no formato 10');
      assert.equal(remoto.exportacao?.area, 'MANUTENÇÃO');
      assert.equal(remoto.exportacao?.codigo, '0123');
      assert.match(remoto.exportacao?.logo || '', /^data:image\/jpeg;base64,/, 'logo JPEG salvo cifrado no JSON da equipe');

      const [download] = await Promise.all([
        a.waitForEvent('download'),
        a.getByRole('button', { name: 'Exportar PDF', exact: true }).click(),
      ]);
      assert.match(download.suggestedFilename(), /\.pdf$/);
      const caminhoPdf = await download.path();
      assert.ok(caminhoPdf, 'arquivo PDF baixado');
      const conteudoPdf = readFileSync(caminhoPdf, 'latin1');
      assert.equal(conteudoPdf.startsWith('%PDF-1.4\n'), true, 'começa com cabeçalho PDF 1.4');
      assert.equal(conteudoPdf.endsWith('%%EOF\n'), true, 'termina com %%EOF');
      assert.equal(conteudoPdf.includes('FORM/RE: 0123/01'), true, 'inclui código e revisão');
      assert.equal(conteudoPdf.includes('MANUTENÇÃO'), true, 'inclui área');
      assert.equal(conteudoPdf.includes('\\(11\\) 99999-0000'), true, 'inclui telefone de sobreaviso');
      assert.equal(conteudoPdf.includes('/Im1 Do'), true, 'inclui logo JPEG embutido');

      // Gera dois convites de uso único distintos: um comum (não-admin) e outro com Modo administrador.
      await a.goto(`${base}#/convite`);
      await a.getByRole('button', { name: 'Padrão (usuário comum)', exact: true }).click();
      await a.getByLabel('Para quem é este convite?').selectOption({ label: 'Bruno Reis' });
      await a.evaluate(() => {
        window.__copiadoExp = null;
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async (texto) => { window.__copiadoExp = texto; } },
          configurable: true,
        });
      });
      await a.getByRole('button', { name: 'Copiar convite', exact: true }).click();
      const linkComum = await a.evaluate(() => window.__copiadoExp);
      assert.match(linkComum || '', /^http[^\s]+#convite=[A-Za-z0-9_-]+$/, 'convite comum copiado');

      await a.goto(`${base}#/agora`);
      await a.goto(`${base}#/convite`);
      await a.getByRole('button', { name: 'Padrão (usuário comum)', exact: true }).click();
      await a.getByLabel('Para quem é este convite?').selectOption({ label: 'Bruno Reis' });
      await a.getByLabel('Modo administrador').check();
      await a.evaluate(() => {
        window.__copiadoExpAdmin = null;
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async (texto) => { window.__copiadoExpAdmin = texto; } },
          configurable: true,
        });
      });
      await a.getByRole('button', { name: 'Copiar convite', exact: true }).click();
      const linkAdmin = await a.evaluate(() => window.__copiadoExpAdmin);
      assert.match(linkAdmin || '', /^http[^\s]+#convite=[A-Za-z0-9_-]+$/, 'convite admin copiado');
      assert.notEqual(lerConvite(linkAdmin).id, lerConvite(linkComum).id, 'convites têm ids distintos');

      // 1) Outro usuário admin recebe tudo pré-preenchido (inclusive logo) e pode editar.
      const ctxAdminExp = await navegador.newContext({
        viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
        userAgent: UA_ANDROID, locale: 'pt-BR', timezoneId: FUSO, serviceWorkers: 'allow',
      });
      await ctxAdminExp.addInitScript(() => { localStorage.setItem('sobreavisado:api', 'falsa'); });
      const pagAdminExp = await ctxAdminExp.newPage();
      await pagAdminExp.clock.setFixedTime(AGORA);
      try {
        await pagAdminExp.goto(linkAdmin);
        await pagAdminExp.getByText('De sobreaviso agora').waitFor();
        await pagAdminExp.goto(`${base}#/ajustes/exportar`);
        await pagAdminExp.getByRole('heading', { level: 1, name: 'Exportar', exact: true }).waitFor();
        assert.equal(await pagAdminExp.getByLabel('Área').inputValue(), 'MANUTENÇÃO', 'admin convidado recebe área pré-preenchida');
        assert.equal(await pagAdminExp.getByLabel('Código do formulário').inputValue(), '0123', 'admin convidado recebe código pré-preenchido');
        assert.equal(await pagAdminExp.getByLabel('Telefone de sobreaviso').inputValue(), '(11) 99999-0000', 'admin convidado recebe telefone pré-preenchido');
        await pagAdminExp.locator('.exportar-logo-previa').waitFor({ state: 'visible' });
        assert.match(await pagAdminExp.locator('.exportar-logo-previa').getAttribute('src') || '', /^data:image\/jpeg;base64,/, 'admin convidado recebe logo pré-carregado');
        assert.equal(await pagAdminExp.getByRole('button', { name: 'Salvar modelo da equipe', exact: true }).count(), 1, 'admin vê botão de salvar modelo');
      } finally {
        await ctxAdminExp.close();
      }

      // 2) Usuário comum vê apenas resumo somente leitura + logo e consegue exportar PDF sem editar.
      const ctxComumExp = await navegador.newContext({
        viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
        userAgent: UA_ANDROID, locale: 'pt-BR', timezoneId: FUSO, serviceWorkers: 'allow',
      });
      await ctxComumExp.addInitScript(() => { localStorage.setItem('sobreavisado:api', 'falsa'); });
      const pagComumExp = await ctxComumExp.newPage();
      await pagComumExp.clock.setFixedTime(AGORA);
      try {
        await pagComumExp.goto(linkComum);
        await pagComumExp.getByText('De sobreaviso agora').waitFor();
        await pagComumExp.goto(`${base}#/ajustes/exportar`);
        await pagComumExp.getByRole('heading', { level: 1, name: 'Exportar', exact: true }).waitFor();
        assert.equal(await pagComumExp.getByLabel('Área').count(), 0, 'usuário comum não vê campos de edição');
        assert.equal(await pagComumExp.getByRole('button', { name: 'Salvar modelo da equipe', exact: true }).count(), 0, 'usuário comum não vê botão salvar modelo');
        await pagComumExp.getByText('Apenas administradores podem editar o modelo de exportação da equipe.').waitFor();
        await pagComumExp.locator('.exportar-logo-previa').waitFor({ state: 'visible' });
        const [downloadComum] = await Promise.all([
          pagComumExp.waitForEvent('download'),
          pagComumExp.getByRole('button', { name: 'Exportar PDF', exact: true }).click(),
        ]);
        const pdfComum = readFileSync(await downloadComum.path(), 'latin1');
        assert.equal(pdfComum.includes('FORM/RE: 0123/01'), true, 'usuário comum exporta com modelo da equipe');
        assert.equal(pdfComum.includes('/Im1 Do'), true, 'usuário comum exporta com logo da equipe');
      } finally {
        await ctxComumExp.close();
      }
    });

    // ---- pessoas em duas equipes, e a Escala livre
    /** O que os passos das duas equipes guardam: as equipes de A, Ana, os dias do mês e as conexões. */
    const duas = {};
    /** O documento de uma equipe de um aparelho, pelo prefixo dela no armazém ('' para a primeira equipe). */
    const documentoDe = (pagina, prefixo) => lerDoArmazem(pagina, `${prefixo}documento`);
    /** O que o GitHub falso guarda no arquivo de uma equipe, decifrado com a chave dela. */
    const noArquivo = async (caminho, chave) => decifrar(deBase64Url(chave), JSON.parse(github.arquivos.get(caminho).conteudo));
    /** Espera o aviso passageiro sair, para a captura mostrar o que ele cobre. */
    const semAviso = (pagina) => pagina.locator('#avisos .aviso').waitFor({ state: 'detached', timeout: 10_000 });
    /** Espera a equipe do prefixo sem nada para subir. */
    const esperarEquipeSemPendencia = (pagina, prefixo, descricao) => esperarAte(
      async () => (await lerDoArmazem(pagina, `${prefixo}sincronia`))?.pendente === false, descricao, 15_000);
    /** Escolhe a equipe ativa de um aparelho em Ajustes, pelo nome ou pela posição na lista. */
    const escolherEquipe = async (pagina, equipe) => {
      await pagina.goto(`${base}#/ajustes/aparelho`);
      await pagina.getByLabel('Equipe', { exact: true }).selectOption(typeof equipe === 'number' ? { index: equipe } : { label: equipe });
    };
    /**
     * Um convite de A, na equipe ativa dele, para uma pessoa, com as permissões marcadas além das do padrão e as equipes
     * extras (o nome, para consulta, ou {nome, acesso}, com o valor do campo "Acesso em"); devolve o link, depois de o
     * registro do convite subir (o aparelho novo o consome em seguida).
     */
    const conviteDeA = async ({ pessoa, permissoes, extras = [], descricao = null }) => {
      await a.goto(`${base}#/convite`);
      await a.getByRole('heading', { level: 1, name: /Convidar colegas/ }).waitFor();
      await a.getByRole('button', { name: 'Padrão (usuário comum)', exact: true }).click();
      await a.getByLabel('Para quem é este convite?').selectOption({ label: pessoa });
      for (const permissao of permissoes) await a.getByLabel(permissao, { exact: true }).check();
      for (const extra of extras) {
        const { nome, acesso = null } = typeof extra === 'string' ? { nome: extra } : extra;
        await a.getByLabel(nome, { exact: true }).check();
        if (acesso) await a.getByLabel(`Acesso em ${nome}`, { exact: true }).selectOption(acesso);
      }
      const campoDaDescricao = a.getByLabel('Descrição (opcional)', { exact: true });
      if (descricao !== null) {
        // O link do WhatsApp leva o convite de agora: digitar a descrição não o troca, porque ela não vai no link.
        const whatsapp = a.getByRole('link', { name: /^Mandar pelo WhatsApp de / });
        const antes = await whatsapp.getAttribute('href');
        await campoDaDescricao.fill(descricao);
        assert.equal(await whatsapp.getAttribute('href'), antes, 'digitar a descrição não troca o convite');
        assert.equal(decodeURIComponent(antes).includes(descricao), false, 'a mensagem do WhatsApp não leva a descrição');
      }
      await a.evaluate(() => {
        window.__copiadoDuas = null;
        Object.defineProperty(navigator, 'clipboard', {
          value: { writeText: async (texto) => { window.__copiadoDuas = texto; } },
          configurable: true,
        });
      });
      await a.getByRole('button', { name: 'Copiar convite', exact: true }).click();
      await esperarAte(async () => Boolean(await a.evaluate(() => window.__copiadoDuas)), 'o convite foi copiado');
      const link = await a.evaluate(() => window.__copiadoDuas);
      await esperarSemPendencia(a, 'o registro do convite subiu');
      if (descricao !== null) assert.equal(await campoDaDescricao.inputValue(), '', 'o campo fica vazio para o convite seguinte');
      return link;
    };

    await passo('pessoas em duas equipes: a Predial passa às 18:00, e Ana entra nela por "Adicionar de outra equipe", com o mesmo id e a marca nas duas escalas', async () => {
      const lista = (await lerDoArmazem(a, 'equipes')).lista;
      const [eletronica, predial] = ['Eletrônica', 'Predial'].map((nome) => lista.find((item) => item.nome === nome));
      const [conexaoE, conexaoP] = [await lerDoArmazem(a, `${eletronica.prefixo}conexao`), await lerDoArmazem(a, `${predial.prefixo}conexao`)];
      const arquivo = ({ dono, repo, caminho }) => `${dono}/${repo}/${caminho}`;
      const docE = await documentoDe(a, eletronica.prefixo);
      const ana = idDe(docE, 'Ana Lima');
      Object.assign(duas, { eletronica, predial, conexaoE, conexaoP, arquivoE: arquivo(conexaoE), arquivoP: arquivo(conexaoP), ana });
      assert.equal(ajustesDe(docE).horaPassagem, '08:00', 'a Eletrônica passa o celular às 08:00');

      // A hora da Predial muda na hora com o modo administrador (sem ele, ela vira uma proposta, como no passo da hora).
      await escolherEquipe(a, 'Predial');
      await a.getByLabel('Modo administrador').check();
      await a.goto(`${base}#/ajustes/escala`);
      await a.getByLabel('Hora da passagem do celular').fill('18:00');
      await a.getByRole('button', { name: 'Salvar ajustes da escala', exact: true }).click();
      await avisoDe(a, 'Ajustes da escala salvos.').waitFor();
      await a.goto(`${base}#/ajustes/aparelho`);
      await a.getByLabel('Modo administrador').uncheck();
      assert.equal(ajustesDe(await documentoDe(a, predial.prefixo)).horaPassagem, '18:00', 'a Predial passa o celular às 18:00');

      // Em Pessoas, na Predial, "Adicionar de outra equipe" oferece quem da Eletrônica ainda não está nela (Carla saiu).
      await a.goto(`${base}#/pessoas`);
      await a.getByText('Diego Alves').waitFor();
      await a.getByRole('button', { name: 'Adicionar de outra equipe', exact: true }).click();
      const folha = a.locator('dialog.folha');
      await folha.getByRole('heading', { name: 'Equipe Eletrônica' }).waitFor();
      assert.deepEqual(await folha.locator('.opcao-pessoa-nome').allInnerTexts(), ['Ana Lima', 'Bruno Reis'], 'quem da Eletrônica não está na Predial');
      assert.deepEqual(await regioesVivasEm(a, 'dialog.folha'), UMA_REGIAO_VIVA, 'a folha tem uma região viva só');
      await capturar(a, '23a-adicionar-de-outra-equipe');
      await folha.getByRole('button', { name: /^Ana Lima/ }).click();
      // O aviso só sai depois das duas escalas gravadas e sincronizadas.
      await avisoDe(a, 'Ana Lima entrou no revezamento, com o cadastro da equipe Eletrônica.').waitFor();
      await folha.waitFor({ state: 'detached' });
      await esperarFoco(a, 'H1', 'depois de adicionar de outra equipe');

      const [depoisE, depoisP] = [await documentoDe(a, eletronica.prefixo), await documentoDe(a, predial.prefixo)];
      assert.equal(depoisP.pessoas[ana]?.nome, 'Ana Lima', 'Ana entra na Predial com o id da Eletrônica');
      assert.equal(depoisP.vinculos[`${ana}/${duas.arquivoE}`]?.ativo, true, 'a marca da Predial aponta para a Eletrônica');
      assert.equal(depoisE.vinculos[`${ana}/${duas.arquivoP}`]?.ativo, true, 'e a da Eletrônica, a equipe de origem, para a Predial');
      const [remotoE, remotoP] = [await noArquivo('escala.json', conexaoE.chave), await noArquivo('predial.json', conexaoP.chave)];
      assert.equal(remotoP.pessoas[ana]?.nome, 'Ana Lima', 'Ana subiu na Predial');
      assert.equal(remotoP.vinculos[`${ana}/${duas.arquivoE}`]?.ativo, true, 'as duas marcas subiram antes do aviso');
      assert.equal(remotoE.vinculos[`${ana}/${duas.arquivoP}`]?.ativo, true);

      // A tela de Ana, na Predial, diz que ela está também na Eletrônica, com o mesmo cadastro, que não se desfaz.
      await a.goto(`${base}#/pessoas/${ana}`);
      await a.getByRole('heading', { level: 2, name: 'Outras equipes' }).waitFor();
      await a.getByText('Também na equipe Eletrônica', { exact: true }).waitFor();
      await a.getByText('O mesmo cadastro nas duas equipes.', { exact: true }).waitFor();
      assert.equal(await a.getByRole('button', { name: 'Desfazer vínculo' }).count(), 0, 'o mesmo id é a mesma pessoa');
      await semAviso(a);
      await capturar(a, '23b-pessoa-em-duas-equipes');
    });

    await passo('com Ana de plantão na Predial (18:00) no dia D, "Ficar com este dia" na Eletrônica (08:00) é recusado em D e em D+1, com a frase do cruzamento, e vale em D+2', async () => {
      const { eletronica, predial, ana } = duas;
      // Um mês que nenhum passo usou, longe do AGORA: os dias D a D+3 estão sem ninguém nas duas equipes.
      let mesG = proposta.mesA;
      for (let meses = 0; meses < 6; meses += 1) mesG = mesSeguinte(mesG);
      const D = `${mesG}-10`;
      const dias = [0, 1, 2, 3].map((passos) => somarDias(D, passos));
      Object.assign(duas, { mesG, dias });
      const docE = await documentoDe(a, eletronica.prefixo);
      assert.deepEqual(dias.filter((dia) => docE.dias[dia]?.p), [], 'os dias da Eletrônica estão sem ninguém');
      assert.deepEqual(dias.filter((dia) => ausenteNoDia(docE, ana, dia)), [], 'e Ana não está ausente neles');

      // B lê as duas equipes: depois da sincronia, ele tem Ana na Predial, que passa às 18:00.
      const predialB = (await lerDoArmazem(b, 'equipes')).lista.find((item) => item.nome === 'Predial');
      duas.predialB = predialB;
      await esperarAte(async () => {
        await sincronizar(b);
        const doc = await documentoDe(b, predialB.prefixo);
        return Object.hasOwn(doc.pessoas, ana) && ajustesDe(doc).horaPassagem === '18:00';
      }, 'B recebe Ana na Predial, às 18:00', 20_000);

      // A, como Ana na Eletrônica, abre D: ainda não há plantão dela na Predial, e "Ficar com este dia" está lá.
      await escolherEquipe(a, 'Eletrônica');
      await usarComo(a, 'Ana Lima');
      const folha = a.locator('dialog.folha');
      await tocarNoDia(a, D);
      const ficar = folha.getByRole('button', { name: 'Ficar com este dia' });
      await ficar.waitFor();

      // Com a folha aberta em A, B dá D da Predial a Ana, pela Escala livre, na edição do mês.
      await b.goto(`${base}#/mes/${mesG}`);
      await b.getByLabel('Equipe', { exact: true }).selectOption({ label: 'Predial' });
      await b.getByRole('button', { name: 'Editar planilha deste mês' }).click();
      await b.getByRole('button', { name: 'Ana Lima', exact: true }).click();
      await celulaDoDia(b, D).click();
      await b.getByRole('button', { name: 'Salvar 1 alteração' }).click();
      await avisoDe(b, 'Planilha do mês atualizada.').waitFor();
      assert.equal((await documentoDe(b, predialB.prefixo)).dias[D]?.p, ana, 'D é de Ana na Predial');

      // A decisão de A sincroniza a Predial antes e lê a cópia dela dentro da transformação: recusa, com a frase.
      const cruza = (dia) => `Você já está de sobreaviso na equipe Predial de ${diaCurto(D)}, às 18:00 até ${diaCurto(dias[1])}, às 18:00, `
        + `horário que cruza com o plantão de ${diaCurto(dia)}.`;
      await ficar.click();
      await folha.locator('.faixa-alerta').getByText(cruza(D), { exact: true }).waitFor();
      assert.equal((await documentoDe(a, eletronica.prefixo)).dias[D]?.p ?? null, null, 'nada foi gravado em D');
      assert.equal((await documentoDe(a, predial.prefixo)).dias[D]?.p, ana, 'a cópia da Predial em A é a de agora');
      await capturar(a, '23c-ficar-recusado-pela-outra-equipe');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });

      // D+1: o plantão da Predial vai até as 18:00 dele, e a folha já diz por quê no lugar do botão.
      await tocarNoDia(a, dias[1]);
      await folha.getByText(cruza(dias[1]), { exact: true }).waitFor();
      assert.equal(await folha.getByRole('button', { name: 'Ficar com este dia' }).count(), 0, 'sem o botão em D+1');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });

      // D+2 começa às 08:00, e o plantão da Predial acabou às 18:00 da véspera: vale.
      await tocarNoDia(a, dias[2]);
      await folha.getByRole('button', { name: 'Ficar com este dia' }).click();
      await avisoDe(a, `Você ficou com ${diaCurto(dias[2])}.`).waitFor();
      assert.equal((await documentoDe(a, eletronica.prefixo)).dias[dias[2]]?.p, ana, 'D+2 é de Ana na Eletrônica');
    });

    await passo('um aparelho que só tem a Eletrônica não dá dia a Ana: a folha e a escolha da Escala livre pedem a consulta à Predial, e o construtor trava o mês', async () => {
      const { mesG, dias, ana, arquivoP } = duas;
      // C tem a escala dele, sem GitHub, e a Eletrônica (o passo do rascunho de outra escala), em que ele é Ana.
      const eletronicaC = (await lerDoArmazem(c, 'equipes')).lista[1];
      await esperarAte(async () => {
        await sincronizar(c);
        return (await documentoDe(c, eletronicaC.prefixo)).vinculos[`${ana}/${arquivoP}`]?.ativo === true;
      }, 'a marca de Ana na Predial chega a C', 20_000);
      await escolherEquipe(c, 1);
      const consulta = (quem, para) => `${quem} também está na escala da equipe Predial, que este aparelho não lê. ${para}, `
        + 'peça a quem administra as equipes um convite de consulta à equipe Predial.';
      const folha = c.locator('dialog.folha');
      await tocarNoDia(c, dias[3]);
      await folha.getByText(consulta('Você', 'Para ficar com dias aqui'), { exact: true }).waitFor();
      assert.equal(await folha.getByRole('button', { name: 'Ficar com este dia' }).count(), 0, 'Ana não fica com o dia neste aparelho');
      // A escolha da Escala livre (C entrou sem restrição) desabilita Ana, com a mesma frase, na voz de quem escala.
      await folha.getByRole('button', { name: 'Mudar a pessoa deste dia' }).click();
      const opcaoDeAna = folha.getByRole('button', { name: /^Ana Lima/ });
      assert.equal(await opcaoDeAna.isDisabled(), true, 'Ana não recebe o dia neste aparelho');
      await opcaoDeAna.getByText(consulta('Ana Lima', 'Para escalar Ana Lima'), { exact: true }).waitFor();
      assert.equal(await folha.getByRole('button', { name: /^Bruno Reis/ }).isDisabled(), false, 'Bruno, que não está em outra equipe, pode');
      assert.deepEqual(await regioesVivasEm(c, 'dialog.folha'), UMA_REGIAO_VIVA, 'a escolha tem uma região viva só');
      await capturar(c, '23d-sem-consulta-a-outra-equipe');
      await folha.getByRole('button', { name: 'Cancelar' }).click();
      await esperarFoco(c, 'dia-mudar-pessoa', 'depois de cancelar a escolha');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await folha.waitFor({ state: 'detached' });

      // O construtor trava o mês: Publicar e Propor desabilitados, com a frase junto deles e no painel do saldo.
      await c.goto(`${base}#/montar/${mesG}`);
      await esperarOMes(c, mesG);
      const travado = consulta('Você', 'Para montar o mês');
      await c.locator('#construtor-bloqueio').getByText(travado, { exact: true }).waitFor();
      await painelDoSaldo(c).locator('.faixa-alerta').getByText(travado, { exact: true }).waitFor();
      for (const nome of [`Publicar a escala de ${nomeDoMes(mesG)}`, `Propor a escala de ${nomeDoMes(mesG)}`]) {
        assert.equal(await c.getByRole('button', { name: nome }).isDisabled(), true, `${nome}: desabilitado`);
      }
      assert.deepEqual(await regioesDaProposta(c), TRES_REGIOES_VIVAS, 'a frase do mês travado não é região viva');
      await capturar(c, '23e-mes-travado');
    });

    await passo('a faixa de conflito: o plantão de Ana na Predial que cruza o dela na Eletrônica, gravado por outro aparelho, aparece em Mês e, uma vez, em Agora, para quem lê as duas equipes', async () => {
      const { predial, ana, mesG, dias, conexaoP } = duas;
      // O conflito que passa pela corrida entre dois arquivos (dominio/vinculos.js, O QUE NÃO SE GARANTE): outro aparelho
      // dá a Ana o D+2 da Predial sem ver que ela já está nele na Eletrônica. A tela sincroniza a outra equipe antes de
      // decidir, e por ela a corrida não se provoca: o arquivo da Predial é gravado direto no GitHub falso.
      const chaveP = deBase64Url(conexaoP.chave);
      const remoto = await decifrar(chaveP, JSON.parse(github.arquivos.get('predial.json').conteudo));
      const comConflito = atribuirDias(remoto, [dias[2]], ana, proximoCarimbo(maiorCarimbo(remoto), AGORA.getTime(), 'outro-aparelho'));
      github.gravarDireto('predial.json', JSON.stringify(await cifrar(chaveP, comConflito)));
      await esperarAte(async () => {
        await sincronizar(a);
        return (await documentoDe(a, predial.prefixo)).dias[dias[2]]?.p === ana;
      }, 'A recebe o plantão de Ana em D+2 na Predial', 20_000);

      // O nome da equipe é de cada aparelho: a frase usa o que ele dá a ela.
      const fraseCom = (eletronica) => `Ana Lima está de sobreaviso em duas equipes em horários que se cruzam: na equipe ${eletronica} `
        + `em ${diaCurto(dias[2])}, e na equipe Predial em ${diaCurto(dias[2])}. Passe ou troque um desses dias com um colega.`;
      const frase = fraseCom('Eletrônica');
      await a.goto(`${base}#/mes/${mesG}`);
      await a.locator('.faixa-alerta').getByText(frase, { exact: true }).waitFor();
      await semAviso(a);
      await capturar(a, '23f-conflito-em-mes');
      await a.goto(`${base}#/`);
      await a.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
      await a.getByText(frase, { exact: true }).waitFor();
      assert.equal(await a.getByText(frase, { exact: true }).count(), 1, 'o cruzamento visto das duas equipes aparece uma vez');
      await capturar(a, '23g-conflito-em-agora');

      // B também lê as duas equipes e vê a faixa; C, que não lê a Predial, não tem como ver o conflito.
      await esperarAte(async () => {
        await sincronizar(b);
        return (await documentoDe(b, duas.predialB.prefixo)).dias[dias[2]]?.p === ana && (await documentoDe(b, '')).dias[dias[2]]?.p === ana;
      }, 'B recebe os dois plantões', 20_000);
      // B entrou na Eletrônica pelo convite sem o nome dela, e a chama pelo nome que o arquivo sugere.
      const fraseDeB = fraseCom((await lerDoArmazem(b, 'equipes')).lista.find((item) => item.prefixo === '').nome);
      await b.goto(`${base}#/`);
      await b.getByText(fraseDeB, { exact: true }).waitFor();
      assert.equal(await b.getByText(fraseDeB, { exact: true }).count(), 1, 'em B, também uma vez');
      await c.goto(`${base}#/mes/${mesG}`);
      await c.locator('.calendario').waitFor();
      assert.equal(await c.getByText(/em duas equipes em horários que se cruzam/).count(), 0, 'C não lê a Predial, e não vê o conflito');
    });

    await passo('um aparelho que entrou por um convite com a Escala livre publica o mês sem aceite: a proposta pendente some, e na edição do mês o dia que já passou fica desabilitado', async () => {
      const mesH = mesSeguinte(duas.mesG);
      const doMes = nomeDoMes(mesH);
      // A (Ana) propõe o mês: com Bruno nele, a proposta espera o aceite dele.
      await a.goto(`${base}#/montar/${mesH}`);
      await esperarOMes(a, mesH);
      await a.getByRole('button', { name: `Propor a escala de ${doMes}` }).click();
      await a.getByRole('heading', { level: 1, name: `Proposta de ${tituloDe(mesH).toLocaleLowerCase('pt-BR')}` }).waitFor();
      const proposto = await lerDoArmazem(a, 'documento');
      assert.equal(proposto.propostas[mesH].estado, 'pendente', 'a proposta espera o aceite de Bruno');
      await esperarSemPendencia(a, 'a proposta subiu');

      // O convite de Bruno com a Escala livre, e a Predial para consulta: sem ela, o mês ficaria travado (o passo de C).
      const link = await conviteDeA({ pessoa: 'Bruno Reis', permissoes: ['Escala livre'], extras: ['Predial'] });
      const { contexto: contextoL, pagina: l } = await abrirAparelho(navegador, base, problemas, { nome: 'L' });
      await l.goto(link);
      await l.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
      await l.goto(`${base}#/montar/${mesH}`);
      await esperarOMes(l, mesH);
      await l.getByText(`${maiuscula(doMes)} já tem uma proposta esperando aceite: ela está aqui para você mudar. Propor de novo põe a nova no lugar dela.`,
        { exact: true }).waitFor();
      const publicar = l.getByRole('button', { name: `Publicar a escala de ${doMes}` });
      assert.match(await publicar.getAttribute('class'), /\bbotao-primario\b/, 'com a Escala livre, Publicar é o primário');
      assert.match(await l.getByRole('button', { name: `Propor a escala de ${doMes}` }).getAttribute('class'), /\bbotao-secundario\b/,
        'e o Propor, secundário');
      assert.equal(await l.locator('main .botao-primario').count(), 1, 'um primário só');
      assert.deepEqual(await regioesDaProposta(l), TRES_REGIOES_VIVAS, 'o Publicar usa a região do resultado do Propor');
      const rascunho = await pessoasDoCalendario(l, proposto, mesH);
      assert.deepEqual(rascunho, proposto.propostas[mesH].dias, 'o rascunho começa pela proposta pendente');
      await capturar(l, '24a-construtor-publicar');
      await publicar.click();
      const dialogo = l.locator('dialog.dialogo');
      await dialogo.getByRole('heading', { name: `Publicar a escala de ${doMes}?` }).waitFor();
      await dialogo.getByText(`A escala de ${doMes} passa a valer para todos agora, sem o aceite dos colegas. A proposta de ${doMes} que espera aceite será descartada.`,
        { exact: true }).waitFor();
      await capturar(l, '24b-publicar-confirmacao');
      await dialogo.getByRole('button', { name: 'Publicar a escala' }).click();
      await avisoDe(l, `Escala de ${doMes} publicada. Ela já vale para todos.`).waitFor();
      await esperarAte(async () => new URL(l.url()).hash === `#/mes/${mesH}`, 'o Publicar leva ao Mês');

      // A escala aceita é a do rascunho nos dias que não acabaram, e a proposta foi descartada: no aparelho e no GitHub.
      const publicado = await lerDoArmazem(l, 'documento');
      const { horaPassagem } = ajustesDe(publicado);
      const abertos = diasDoMes(mesH).filter((dia) => !diaEncerrado(dia, AGORA, horaPassagem));
      assert.equal(publicado.propostas[mesH].estado, 'descartada', 'a proposta pendente foi descartada');
      assert.deepEqual(abertos.filter((dia) => (publicado.dias[dia]?.p ?? null) !== rascunho[dia]), [], 'a escala aceita é a do rascunho');
      const remoto = await noGitHub();
      assert.equal(remoto.propostas[mesH].estado, 'descartada', 'o descarte subiu');
      assert.deepEqual(abertos.filter((dia) => (remoto.dias[dia]?.p ?? null) !== rascunho[dia]), [], 'e a escala também');
      await l.locator('.calendario').waitFor();
      assert.equal(await l.getByText(/esperando aceite|aceitar a escala|aceitarem a escala/).count(), 0, 'Mês não fala mais da proposta');

      // Na edição do mês da Escala livre, o dia que já passou não se pinta, e a frase diz que o passado é do administrador.
      const { mesA } = proposta;
      const grade = gradeDoMes(...mesA.split('-').map(Number), ajustesDe(publicado).primeiroDia).flat().filter((dia) => dia.startsWith(`${mesA}-`));
      const passado = grade.find((dia) => diaEncerrado(dia, AGORA, horaPassagem));
      const aberto = grade.find((dia) => !diaEncerrado(dia, AGORA, horaPassagem));
      await l.goto(`${base}#/mes/${mesA}`);
      await l.getByRole('button', { name: 'Editar planilha deste mês' }).click();
      await l.getByText(/^Escala livre: escolha a pessoa abaixo e toque nos dias que ainda não passaram\./).waitFor();
      if (passado) {
        await l.getByText(/Os dias que já passaram ficam como estão: só o modo administrador muda o passado\.$/).waitFor();
        assert.equal(await celulaDoDia(l, passado).isDisabled(), true, `${passado}: o dia que já passou fica desabilitado`);
      }
      assert.equal(await celulaDoDia(l, aberto).isDisabled(), false, `${aberto}: o dia que não acabou se pinta`);
      // O toque inverte o dia: o que já mostra a pessoa do pincel fica sem ninguém, e o toque seguinte o devolve.
      const pincel = (await l.getByRole('group', { name: 'Pessoa para preencher os dias' })
        .getByRole('button', { pressed: true }).innerText()).trim();
      const quemNoDia = async () => (await celulaDoDia(l, aberto).getAttribute('aria-label')).split(': ')[1].split('. ')[0];
      const tocarEsperando = async (esperado, descricao) => {
        await celulaDoDia(l, aberto).click();
        await esperarAte(async () => (await quemNoDia()) === esperado, `${aberto}: ${descricao}`);
      };
      if ((await quemNoDia()) !== pincel) await tocarEsperando(pincel, 'o dia passa à pessoa do pincel');
      await tocarEsperando('ninguém', 'o toque no dia que já é da pessoa do pincel o deixa sem ninguém');
      await tocarEsperando(pincel, 'o toque seguinte o devolve à pessoa do pincel');
      await capturar(l, '24c-escala-livre-no-mes');
      await l.getByRole('button', { name: 'Cancelar edição' }).click();
      await contextoL.close();
      PAGINAS.delete('L');
    });

    await passo('sem a Escala livre, o construtor não oferece publicar, e Mês e a folha do dia não mudam dias sem aceite', async () => {
      const mesI = mesSeguinte(mesSeguinte(mesSeguinte(duas.mesG)));
      const doMes = nomeDoMes(mesI);
      const link = await conviteDeA({ pessoa: 'Ana Lima', permissoes: ['Montar escalas'], extras: ['Predial'] });
      const { contexto: contextoM, pagina: m } = await abrirAparelho(navegador, base, problemas, { nome: 'M' });
      await m.goto(link);
      await m.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
      await m.goto(`${base}#/montar/${mesI}`);
      await esperarOMes(m, mesI);
      assert.match(await m.getByRole('button', { name: `Propor a escala de ${doMes}` }).getAttribute('class'), /\bbotao-primario\b/,
        'sem a Escala livre, Propor é o primário');
      assert.equal(await m.getByRole('button', { name: /^Publicar/ }).count(), 0, 'e não há Publicar');
      await capturar(m, '24d-construtor-sem-escala-livre');
      await m.goto(`${base}#/mes/${mesI}`);
      await m.getByRole('link', { name: 'Montar a escala do mês' }).waitFor();
      assert.equal(await m.getByRole('button', { name: 'Editar planilha deste mês' }).count(), 0, 'nem a edição do mês');
      const folha = m.locator('dialog.folha');
      await celulaDoDia(m, `${mesI}-15`).click();
      await folha.getByRole('heading', { name: rotuloDoDia(`${mesI}-15`) }).waitFor();
      assert.equal(await folha.getByRole('button', { name: 'Mudar a pessoa deste dia' }).count(), 0, 'nem a mudança do dia');
      await folha.getByRole('button', { name: 'Fechar' }).click();
      await contextoM.close();
      PAGINAS.delete('M');
    });

    await passo('vincular dois cadastros feitos à mão grava a marca dos dois lados, com os ids cruzados; desfazer, com confirmação, desliga as duas', async () => {
      const { eletronica, predial, arquivoE, arquivoP, conexaoE, conexaoP } = duas;
      await escolherEquipe(a, 'Predial');
      const [docP, docE] = [await documentoDe(a, predial.prefixo), await documentoDe(a, eletronica.prefixo)];
      const [diego, bruno] = [idDe(docP, 'Diego Alves'), idDe(docE, 'Bruno Reis')];
      await a.goto(`${base}#/pessoas/${diego}`);
      await a.getByRole('heading', { level: 2, name: 'Outras equipes' }).waitFor();
      await a.getByText('Diego não está em outra equipe deste aparelho.', { exact: true }).waitFor();
      await a.getByRole('button', { name: 'Vincular a um cadastro de outra equipe' }).click();
      const folha = a.locator('dialog.folha');
      await folha.getByRole('heading', { name: 'Equipe Eletrônica' }).waitFor();
      assert.deepEqual(await folha.locator('.opcao-pessoa-nome').allInnerTexts(), ['Bruno Reis'], 'Ana já está nas duas, e não se oferece');
      await capturar(a, '25a-vincular-cadastro');
      await folha.getByRole('button', { name: /^Bruno Reis/ }).click();
      await avisoDe(a, 'O cadastro de Diego Alves ficou vinculado ao de Bruno Reis, da equipe Eletrônica.').waitFor();
      await a.getByText('Também na equipe Eletrônica', { exact: true }).waitFor();
      await a.getByText('Vinculado ao cadastro de Bruno Reis, de lá.', { exact: true }).waitFor();
      await semAviso(a);
      const marcas = async () => [
        (await documentoDe(a, predial.prefixo)).vinculos[`${diego}/${arquivoE}`],
        (await documentoDe(a, eletronica.prefixo)).vinculos[`${bruno}/${arquivoP}`],
      ].map((marca) => marca && { pessoa: marca.pessoa, ativo: marca.ativo });
      assert.deepEqual(await marcas(), [{ pessoa: bruno, ativo: true }, { pessoa: diego, ativo: true }], 'os ids cruzados, nas duas escalas');
      await capturar(a, '25b-pessoa-vinculada');

      await a.getByRole('button', { name: 'Desfazer vínculo' }).click();
      const dialogo = a.locator('dialog.dialogo');
      await dialogo.getByRole('heading', { name: 'Desfazer o vínculo com a equipe Eletrônica?' }).waitFor();
      await dialogo.getByRole('button', { name: 'Desfazer vínculo' }).click();
      await avisoDe(a, 'O vínculo de Diego Alves com a equipe Eletrônica foi desfeito.').waitFor();
      await a.getByText('Diego não está em outra equipe deste aparelho.', { exact: true }).waitFor();
      await esperarEquipeSemPendencia(a, predial.prefixo, 'a Predial subiu');
      await esperarEquipeSemPendencia(a, eletronica.prefixo, 'a Eletrônica subiu');
      const desligadas = [{ pessoa: bruno, ativo: false }, { pessoa: diego, ativo: false }];
      assert.deepEqual(await marcas(), desligadas, 'as duas marcas desligadas, e a reconciliação não as religou');
      const [remotoP, remotoE] = [await noArquivo('predial.json', conexaoP.chave), await noArquivo('escala.json', conexaoE.chave)];
      assert.deepEqual([remotoP.vinculos[`${diego}/${arquivoE}`], remotoE.vinculos[`${bruno}/${arquivoP}`]].map((marca) => ({ pessoa: marca.pessoa, ativo: marca.ativo })),
        desligadas, 'e no GitHub');
    });

    await passo('licença: o convite dá Participa com a Escala livre na Predial; Mudar acesso põe a Eletrônica em consulta, tira a Escala livre da Predial e o Modo administrador das duas, e o convidado segue na sincronia', async () => {
      const { eletronica, predial, conexaoE, conexaoP } = duas;
      const acessoDe = (documento, id) => documento.acessos?.[id]
        && { somenteLeitura: documento.acessos[id].somenteLeitura, perms: documento.acessos[id].perms };
      await escolherEquipe(a, 'Eletrônica');
      const link = await conviteDeA({ pessoa: 'Bruno Reis', permissoes: ['Modo administrador'], extras: [{ nome: 'Predial', acesso: 'livre' }] });
      const { id } = lerConvite(link);
      await esperarEquipeSemPendencia(a, predial.prefixo, 'o acesso da Predial subiu antes de o convidado entrar');
      assert.deepEqual(acessoDe(await documentoDe(a, predial.prefixo), id), { somenteLeitura: false, perms: ['livre', 'admin'] },
        'a escolha da Predial vai num registro de acesso');
      assert.equal((await documentoDe(a, predial.prefixo)).convites[id].nome, 'Bruno Reis (consulta)', 'o registro do convite guarda o que o link dá');
      assert.equal(acessoDe(await documentoDe(a, eletronica.prefixo), id), undefined, 'a principal segue o link');
      await semAviso(a);
      await a.getByLabel('Acesso em Predial', { exact: true }).waitFor();
      await capturar(a, '26a-convite-acesso-por-equipe');

      // O convidado: na Predial, o registro manda sobre o link (que dá só consulta), e Bruno participa com a Escala livre.
      const { contexto: contextoN, pagina: n } = await abrirAparelho(navegador, base, problemas, { nome: 'N' });
      await n.goto(link);
      await n.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
      const permissoesEm = async (equipe) => {
        await escolherEquipe(n, equipe);
        await n.goto(`${base}#/ajustes/permissoes`);
        await n.getByRole('heading', { level: 1, name: 'Permissões', exact: true }).waitFor();
        const marcada = (rotulo) => n.getByLabel(rotulo, { exact: true }).isChecked();
        return { trocar: await marcada('Trocar e passar dias de sobreaviso'), livre: await marcada('Escala livre'), admin: await marcada('Modo administrador') };
      };
      assert.deepEqual(await permissoesEm('Predial'), { trocar: true, livre: true, admin: true }, 'a Predial participa, com a Escala livre');
      assert.deepEqual(await permissoesEm('Eletrônica'), { trocar: true, livre: false, admin: true }, 'a Eletrônica, como o link deu');
      await n.goto(`${base}#/ajustes/aparelho`);
      await n.getByLabel('Modo administrador', { exact: true }).check();
      await avisoDe(n, 'Modo administrador ativado neste aparelho.').waitFor();

      // A vê o uso, e muda o acesso da licença. O item fica aberto antes da sincronia: ela redesenha a lista
      // (aoReceber), e ele continua aberto, agora com o selo "Usado".
      await a.goto(`${base}#/convite`);
      const antes = 'Eletrônica: participa, com Widget na tela inicial e Modo administrador · Predial: participa, com Escala livre e Modo administrador';
      const linha = a.locator('.convite-linha').filter({ hasText: antes });
      await abrirConvite(linha);
      await linha.getByText('Disponível', { exact: true }).waitFor();
      await a.locator('.topo-direita').getByRole('button', { name: 'Sincronizar agora' }).click();
      await esperarAte(async () => (await documentoDe(a, eletronica.prefixo)).convites[id].usadoPor !== null, 'A soube do uso do convite', 15_000);
      await linha.getByText('Usado', { exact: true }).waitFor();
      assert.equal(await a.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0,
        'a lista de convites, com Mudar acesso, cabe na largura do celular');
      await linha.getByRole('button', { name: 'Mudar acesso' }).click();
      const folha = a.locator('dialog.folha');
      await folha.getByRole('heading', { name: 'Mudar o acesso de Bruno Reis' }).waitFor();
      const [naEletronica, naPredial] = [folha.getByRole('group', { name: 'Eletrônica' }), folha.getByRole('group', { name: 'Predial' })];
      assert.equal(await naPredial.getByLabel('Participa da escala').isChecked(), true);
      assert.equal(await naPredial.getByLabel('Escala livre', { exact: true }).isChecked(), true);
      assert.equal(await naEletronica.getByLabel('Montar escalas', { exact: true }).isVisible(), true);
      await capturar(a, '26b-mudar-acesso');
      await naEletronica.getByLabel('Só consulta').check();
      assert.equal(await naEletronica.getByLabel('Montar escalas', { exact: true }).isVisible(), false, 'na consulta, as permissões de editar somem');
      await naEletronica.getByLabel('Modo administrador', { exact: true }).uncheck();
      await naPredial.getByLabel('Escala livre', { exact: true }).uncheck();
      await naPredial.getByLabel('Modo administrador', { exact: true }).uncheck();
      await capturar(a, '26c-mudar-acesso-consulta');
      await folha.getByRole('button', { name: 'Salvar acesso' }).click();
      await avisoDe(a, 'Acesso salvo. O aparelho que entrou por este convite passa a segui-lo na próxima sincronia dele.').waitFor();
      await folha.waitFor({ state: 'detached' });
      const depois = 'Eletrônica: só consulta, com Widget na tela inicial · Predial: participa, sem permissões a mais';
      await a.locator('.convite-linha').filter({ hasText: depois }).getByRole('button', { name: 'Mudar acesso' }).waitFor();
      const esperado = [{ somenteLeitura: true, perms: ['widget'] }, { somenteLeitura: false, perms: [] }];
      assert.deepEqual([acessoDe(await documentoDe(a, eletronica.prefixo), id), acessoDe(await documentoDe(a, predial.prefixo), id)], esperado,
        'o acesso novo nas duas escalas');
      const [remotoE, remotoP] = [await noArquivo('escala.json', conexaoE.chave), await noArquivo('predial.json', conexaoP.chave)];
      assert.deepEqual([acessoDe(remotoE, id), acessoDe(remotoP, id)], esperado, 'e no GitHub, antes do aviso');

      // O convidado sincroniza: a Eletrônica fica só para consulta, a Predial sem a Escala livre, e o modo administrador desliga.
      const listaN = (await lerDoArmazem(n, 'equipes')).lista;
      const prefixoN = listaN.find((item) => item.nome === 'Eletrônica').prefixo;
      await n.goto(base);
      await n.locator('.topo-direita').getByRole('button', { name: 'Sincronizar agora' }).click();
      await esperarAte(async () => acessoDe(await documentoDe(n, prefixoN), id)?.somenteLeitura === true, 'a mudança chegou ao convidado', 15_000);
      await esperarAte(async () => (await n.evaluate(() => localStorage.getItem('sobreavisado:admin'))) === null,
        'sem o administrador em nenhuma equipe, o modo desliga', 15_000);
      assert.deepEqual(await permissoesEm('Eletrônica'), { trocar: false, livre: false, admin: false }, 'a Eletrônica só para consulta');
      assert.deepEqual(await permissoesEm('Predial'), { trocar: true, livre: false, admin: false }, 'a Predial sem a Escala livre');
      await n.goto(`${base}#/ajustes/aparelho`);
      await n.getByLabel('Equipe', { exact: true }).waitFor();
      assert.equal(await n.getByLabel('Modo administrador', { exact: true }).count(), 0, 'e o interruptor some');
      await contextoN.close();
      PAGINAS.delete('N');
    });

    await passo('descrição do convite: não vai no link nem às claras, sobe nas duas escalas; o item fechado mostra só ela, o aberto alinha os botões; Editar descrição troca e apaga', async () => {
      const { predial, conexaoE, conexaoP } = duas;
      await escolherEquipe(a, 'Eletrônica');
      const texto = 'Celular novo do Bruno, turno B';
      const link = await conviteDeA({ pessoa: 'Bruno Reis', permissoes: [], extras: [{ nome: 'Predial', acesso: 'participa' }], descricao: texto });
      const { id } = lerConvite(link);
      // A carga crua do link, e não o que lerConvite devolve: ele filtra os campos, e esconderia um campo a mais.
      const carga = Buffer.from(link.slice(link.indexOf('#convite=') + '#convite='.length), 'base64url').toString('utf8');
      assert.ok(carga.includes('"token"') && carga.includes('"chave"'), 'a carga decodificada é a do convite');
      assert.equal(carga.includes(texto), false, 'o link não leva a descrição');
      await esperarEquipeSemPendencia(a, predial.prefixo, 'a descrição subiu na Predial');
      const descricoesNoGitHub = async () => [
        (await noArquivo('escala.json', conexaoE.chave)).descricoes[id], (await noArquivo('predial.json', conexaoP.chave)).descricoes[id],
      ];
      const [naEletronica, naPredial] = await descricoesNoGitHub();
      assert.deepEqual([naEletronica?.texto, naPredial?.texto], [texto, texto], 'a descrição sobe nas duas escalas do convite');
      for (const caminho of ['escala.json', 'predial.json']) {
        assert.equal((await noArquivo(caminho, caminho === 'escala.json' ? conexaoE.chave : conexaoP.chave)).formato, 10, `${caminho} no formato 10`);
        assert.equal(github.arquivos.get(caminho).conteudo.includes('Celular novo'), false, `a descrição não vai às claras em ${caminho}`);
      }

      // Fechado, o item mostra só a descrição; os botões ficam escondidos até ele abrir.
      const linha = a.locator('.convite-linha').filter({ has: a.locator('summary', { hasText: texto }) });
      assert.equal((await linha.locator('summary').innerText()).trim(), texto, 'o item fechado mostra só a descrição');
      assert.equal(await linha.getByRole('button', { name: 'Revogar' }).isVisible(), false, 'fechado, sem botões');
      await semAviso(a);
      await capturar(a, '27a-convites-retraidos');

      // Aberto: o selo e os detalhes, e os botões numa grade de colunas iguais, sem o selo no meio.
      await abrirConvite(linha);
      await linha.getByText('Disponível', { exact: true }).waitFor();
      await linha.getByText('Bruno Reis', { exact: true }).waitFor();
      assert.equal(await linha.locator('.convite-acoes .selo').count(), 0, 'o selo não fica entre os botões');
      // No celular: "Editar descrição" na linha toda, e os outros dois lado a lado, em colunas iguais e nas mesmas
      // bordas; nenhum rótulo quebra de linha, a 390 px e a 360 px (largura comum no Android), e a página não rola de lado.
      const perto = (x, y) => Math.abs(x - y) <= 1;
      const conferirGrade = async (largura) => {
        await a.setViewportSize({ width: largura, height: 844 });
        const caixas = await linha.locator('.convite-acoes .botao').evaluateAll((botoes) => botoes.map((botao) => {
          const { top, left, width, height } = botao.getBoundingClientRect();
          return { rotulo: botao.textContent.trim(), top, left, width, height };
        }));
        assert.deepEqual(caixas.map((caixa) => caixa.rotulo), ['Editar descrição', 'Mudar acesso', 'Revogar']);
        const [editar, mudar, revogar] = caixas;
        assert.ok(perto(mudar.width, revogar.width), `${largura} px: as duas colunas têm a mesma largura (${mudar.width} e ${revogar.width})`);
        assert.ok(perto(mudar.top, revogar.top) && mudar.left < revogar.left, `${largura} px: Mudar acesso e Revogar ficam lado a lado`);
        assert.ok(perto(editar.left, mudar.left) && perto(editar.left + editar.width, revogar.left + revogar.width),
          `${largura} px: Editar descrição ocupa a linha toda, nas mesmas bordas da grade`);
        assert.ok(caixas.every((caixa) => perto(caixa.height, editar.height)),
          `${largura} px: nenhum rótulo quebra de linha (${caixas.map((caixa) => caixa.height).join(', ')})`);
        assert.ok(caixas.every((caixa) => caixa.height >= 44), `${largura} px: cada botão tem o alvo de toque de 44 px`);
        assert.equal(await a.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0,
          `${largura} px: o item aberto cabe na largura do celular`);
      };
      await conferirGrade(360);
      await conferirGrade(390);
      await capturar(a, '27b-convite-aberto', linha);

      // Editar descrição: a folha abre preenchida, e o texto novo sobe nas duas escalas, com carimbo maior.
      await linha.getByRole('button', { name: 'Editar descrição' }).click();
      const folha = a.locator('dialog.folha');
      await folha.getByRole('heading', { name: 'Editar a descrição do convite de Bruno Reis' }).waitFor();
      const campo = folha.getByLabel('Descrição (opcional)', { exact: true });
      assert.equal(await campo.inputValue(), texto, 'a folha abre com a descrição de agora');
      await capturar(a, '27c-editar-descricao');
      const trocado = 'Celular do Bruno, turno C';
      await campo.fill(trocado);
      await folha.getByRole('button', { name: 'Salvar descrição' }).click();
      await avisoDe(a, 'Descrição salva.').waitFor();
      await folha.waitFor({ state: 'detached' });
      const aberto = a.locator('.convite-linha').filter({ has: a.locator('details[open]') });
      assert.equal((await aberto.locator('summary').innerText()).trim(), trocado, 'o item mostra o texto novo e continua aberto');
      const trocados = await descricoesNoGitHub();
      assert.deepEqual(trocados.map((registro) => registro?.texto), [trocado, trocado], 'o texto novo nas duas escalas, antes do aviso');
      assert.ok(trocados.every((registro, indice) => registro.t > [naEletronica, naPredial][indice].t), 'com carimbo maior');

      // Apagar: a lápide fica nas duas escalas, e o item volta a mostrar o título e a data.
      await aberto.getByRole('button', { name: 'Editar descrição' }).click();
      await folha.getByLabel('Descrição (opcional)', { exact: true }).fill('');
      await folha.getByRole('button', { name: 'Salvar descrição' }).click();
      await avisoDe(a, 'Descrição removida.').waitFor();
      await folha.waitFor({ state: 'detached' });
      const apagados = await descricoesNoGitHub();
      assert.deepEqual(apagados.map((registro) => registro?.texto), ['', ''], 'a lápide nas duas escalas');
      // Só o começo: o Node roda noutro fuso que a página, e a data do fim é a da página.
      assert.ok((await aberto.locator('summary').innerText()).trim().startsWith('Bruno Reis · '), 'sem descrição, o título e a data');

      // O summary leva o anel de foco de quem navega pelo teclado.
      await aberto.locator('summary').focus();
      await a.keyboard.press('Shift+Tab');
      await a.keyboard.press('Tab');
      const foco = await a.evaluate(() => ({
        noSummary: document.activeElement?.tagName === 'SUMMARY', contorno: getComputedStyle(document.activeElement).outlineStyle,
      }));
      assert.deepEqual(foco, { noSummary: true, contorno: 'solid' }, 'o summary focado pelo teclado mostra o anel');
    });

    await passo('quem usa o aparelho do convite: "Ninguém em especial" entra sem pessoa e travado, nem o modo administrador solta; Mudar acesso põe Ana Lima, "Qualquer pessoa" destrava, e o convidado segue na sincronia', async () => {
      const { eletronica, predial, conexaoE, conexaoP, ana } = duas;
      await escolherEquipe(a, 'Eletrônica');
      const NINGUEM = 'Ninguém em especial (fora da escala)';
      const link = await conviteDeA({ pessoa: NINGUEM, permissoes: ['Modo administrador'], extras: [{ nome: 'Predial', acesso: 'participa' }] });
      await a.getByText('Ao abrir este link, o app entra sem pessoa da escala e não deixa escolher uma, nem nas outras equipes do convite.', { exact: true }).waitFor();
      // A carga crua do link: a versão 2, que o app de antes da 0.8.0 recusa (ele entraria destravado), com o ninguém e sem pessoa.
      const carga = JSON.parse(Buffer.from(link.slice(link.indexOf('#convite=') + '#convite='.length), 'base64url').toString('utf8'));
      assert.deepEqual([carga.v, carga.ninguem, Object.hasOwn(carga, 'pessoa')], [2, true, false], 'o link vai na versão 2, com o ninguém');
      const { id } = lerConvite(link);
      await esperarEquipeSemPendencia(a, predial.prefixo, 'o registro do convite subiu na Predial');
      const [registroE, registroP] = [(await noArquivo('escala.json', conexaoE.chave)).convites[id], (await noArquivo('predial.json', conexaoP.chave)).convites[id]];
      assert.deepEqual([registroE.ninguem, registroE.pessoa, registroE.nome], [true, null, 'Ninguém em especial'], 'o registro da principal');
      assert.deepEqual([registroP.ninguem, registroP.nome], [true, 'Ninguém em especial (consulta)'], 'e o da extra');

      // O convidado entra sem pessoa e travado nas duas equipes; Agora não manda escolher a pessoa, e Ajustes diz por quê.
      const { contexto: contextoT, pagina: t } = await abrirAparelho(navegador, base, problemas, { nome: 'T' });
      await t.goto(link);
      await t.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
      assert.equal(await t.getByText('Diga em Ajustes quem usa este aparelho', { exact: false }).count(), 0, 'Agora não manda escolher a pessoa');
      const listaT = (await lerDoArmazem(t, 'equipes')).lista;
      const [prefixoE, prefixoP] = ['Eletrônica', 'Predial'].map((nome) => listaT.find((item) => item.nome === nome).prefixo);
      // A primeira equipe guarda quem usa o aparelho em "aparelho" ({eu, euTravado}); as outras, em "<prefixo>eu" ({eu, travado}).
      const quemUsa = async (prefixo) => {
        if (prefixo === '') {
          const { eu, euTravado } = await lerDoArmazem(t, 'aparelho');
          return [eu, euTravado];
        }
        const { eu, travado } = await lerDoArmazem(t, `${prefixo}eu`);
        return [eu, travado];
      };
      assert.deepEqual([await quemUsa(prefixoE), await quemUsa(prefixoP)], [[null, true], [null, true]], 'sem pessoa e travado nas duas');
      const SEM_PESSOA = 'O convite deste aparelho não o liga a ninguém da escala. Para mudar, peça a quem convidou você.';
      const PESSOAL = 'Validado pelo convite pessoal. Para mudar, peça a quem convidou você.';
      const conferirTravado = async (equipe, quem, porque) => {
        await escolherEquipe(t, equipe);
        const bloco = t.locator('.campo').filter({ has: t.getByText(`Quem usa este aparelho (${equipe})`, { exact: true }) });
        await bloco.getByText(quem, { exact: true }).waitFor();
        await bloco.getByText(porque, { exact: true }).waitFor();
        assert.equal(await t.getByLabel(/Quem usa este aparelho/).count(), 0, `${equipe}: sem o campo de escolher`);
      };
      await conferirTravado('Predial', 'Ninguém em especial', SEM_PESSOA);
      await conferirTravado('Eletrônica', 'Ninguém em especial', SEM_PESSOA);
      await t.getByLabel('Modo administrador', { exact: true }).check();
      await avisoDe(t, 'Modo administrador ativado neste aparelho.').waitFor();
      await conferirTravado('Eletrônica', 'Ninguém em especial', SEM_PESSOA);
      await semAviso(t);
      await capturar(t, '28a-ninguem-em-especial');

      // A sabe do uso antes de gravar (sem isso, a gravação dele levaria um 409), e muda a pessoa para Ana Lima.
      await a.goto(`${base}#/convite`);
      await a.locator('.topo-direita').getByRole('button', { name: 'Sincronizar agora' }).click();
      await esperarAte(async () => (await documentoDe(a, eletronica.prefixo)).convites[id].usadoPor !== null, 'A soube do uso do convite', 15_000);
      await esperarEquipeSemPendencia(a, predial.prefixo, 'a Predial de A em dia');
      const linha = a.locator('.convite-linha').filter({ has: a.locator('summary', { hasText: 'Ninguém em especial · ' }) });
      await abrirConvite(linha);
      await linha.getByRole('button', { name: 'Mudar acesso' }).click();
      const folha = a.locator('dialog.folha');
      await folha.getByRole('heading', { name: 'Mudar o acesso do convite sem pessoa' }).waitFor();
      const seletor = folha.getByLabel('Quem usa o aparelho do convite', { exact: true });
      assert.equal(await seletor.locator('option:checked').innerText(), NINGUEM, 'a folha abre com quem usa agora');
      await folha.getByText('O aparelho do convite fica sem pessoa da escala, aqui e nas outras equipes do convite.', { exact: true }).waitFor();
      await seletor.selectOption({ label: 'Ana Lima' });
      await folha.getByText('O aparelho do convite fica com Ana Lima, sem deixar trocar.', { exact: true }).waitFor();
      await capturar(a, '28b-mudar-pessoa');
      await folha.getByRole('button', { name: 'Salvar acesso' }).click();
      const SALVO = 'Convite salvo. O aparelho que entrou por ele passa a seguir a mudança na próxima sincronia dele.';
      await avisoDe(a, SALVO).waitFor();
      await folha.waitFor({ state: 'detached' });
      const identidadeNoGitHub = async () => {
        const registro = (await noArquivo('escala.json', conexaoE.chave)).identidades[id];
        return registro && { pessoa: registro.pessoa, ninguem: registro.ninguem };
      };
      assert.deepEqual(await identidadeNoGitHub(), { pessoa: ana, ninguem: false }, 'a pessoa nova no GitHub, antes do aviso');
      assert.equal(Object.hasOwn((await noArquivo('predial.json', conexaoP.chave)).identidades, id), false, 'ela mora só na principal');
      const aberto = a.locator('.convite-linha').filter({ has: a.locator('details[open]') });
      assert.ok((await aberto.locator('summary').innerText()).trim().startsWith('Ana Lima · '), 'o item leva o nome de quem usa agora');

      // O convidado sincroniza: Ana nas duas equipes (na Predial, a mesma Ana), e travado.
      await t.goto(base);
      await t.locator('.topo-direita').getByRole('button', { name: 'Sincronizar agora' }).click();
      await esperarAte(async () => (await quemUsa(prefixoE))[0] === ana, 'a pessoa nova chegou ao convidado', 15_000);
      assert.deepEqual([await quemUsa(prefixoE), await quemUsa(prefixoP)], [[ana, true], [ana, true]], 'Ana, travada, nas duas');
      await conferirTravado('Eletrônica', 'Ana Lima', PESSOAL);
      await conferirTravado('Predial', 'Ana Lima', PESSOAL);

      // "Qualquer pessoa": o convidado destrava e fica com quem estava, e pode trocar em Ajustes.
      await semAviso(a);
      await aberto.getByRole('button', { name: 'Mudar acesso' }).click();
      await folha.getByRole('heading', { name: 'Mudar o acesso de Ana Lima' }).waitFor();
      await folha.getByLabel('Quem usa o aparelho do convite', { exact: true }).selectOption({ label: 'Qualquer pessoa (escolhe no aparelho)' });
      await folha.getByRole('button', { name: 'Salvar acesso' }).click();
      await avisoDe(a, SALVO).waitFor();
      await folha.waitFor({ state: 'detached' });
      assert.deepEqual(await identidadeNoGitHub(), { pessoa: null, ninguem: false }, 'qualquer pessoa, no GitHub');
      await t.goto(base);
      await t.locator('.topo-direita').getByRole('button', { name: 'Sincronizar agora' }).click();
      await esperarAte(async () => (await quemUsa(prefixoE))[1] === false, 'o convidado destravou', 15_000);
      assert.deepEqual(await quemUsa(prefixoE), [ana, false], 'destravado, com quem estava');
      await escolherEquipe(t, 'Eletrônica');
      const campoDoEu = t.getByLabel('Quem usa este aparelho (Eletrônica)', { exact: true });
      assert.equal(await campoDoEu.locator('option:checked').innerText(), 'Ana Lima', 'e o campo de escolher volta, com Ana');

      // Outro convite "Ninguém em especial" no aparelho destravado: a tela de entrar diz o que ele faz antes de aplicar.
      const outro = await conviteDeA({ pessoa: NINGUEM, permissoes: [] });
      await t.goto(outro);
      await t.getByRole('heading', { level: 1, name: 'Entrar na escala' }).waitFor();
      await t.getByText('Convite sem pessoa da escala. O app entra sem nome e não deixa escolher um.', { exact: true }).waitFor();
      // As faixas que não valem (sem Super administrador, sem pessoa) não deixam rastro: nada de "undefined" nem "false".
      assert.doesNotMatch(await t.locator('#conteudo').innerText(), /undefined|false/, 'a tela de entrar não escreve o que não vale');
      await capturar(t, '28c-entrar-sem-pessoa');
      await t.getByRole('button', { name: 'Manter meu acesso' }).click();
      await t.getByRole('heading', { level: 1, name: 'De sobreaviso agora' }).waitFor();
      assert.deepEqual(await quemUsa(prefixoE), [ana, false], 'mantido, nada mudou');
      await contextoT.close();
      PAGINAS.delete('T');
    });

    await passo('nenhuma exceção, nenhum erro de console, nenhuma violação de CSP; o único 409 é o das edições simultâneas; o relógio continuou parado', async () => {
      // Esperados: a falha de gravação que os passos provocam de propósito, os erros de rede
      // do modo sem rede, o 404 da primeira leitura do arquivo da escala, que ainda não
      // existe quando se liga ao GitHub (o app trata como "escala nova"), e o 401 do token
      // errado. O resto é defeito.
      const esperado = (texto) => /ERR_INTERNET_DISCONNECTED|Failed to fetch|net::ERR/.test(texto)
        || /status of 404 .*\/api-falsa\/repos\/[^/]+\/[^/]+\/contents\/(?:escala|predial)\.json\)$/.test(texto)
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
      // E os aparelhos que já fecharam também rodaram no AGORA: todo convite das escalas de A foi criado, usado e
      // revogado nele (os aparelhos D, sem o relógio parado, gravavam a hora de quem roda o teste).
      for (const prefixo of ['', duas.predial.prefixo]) {
        const fora = Object.entries((await lerDoArmazem(a, `${prefixo}documento`)).convites)
          .filter(([, convite]) => [convite.criadoEm, convite.usadoEm ?? AGORA.getTime(), convite.revogadoEm ?? AGORA.getTime()]
            .some((instante) => instante !== AGORA.getTime()))
          .map(([id]) => id);
        assert.deepEqual(fora, [], `os convites da escala ${prefixo || 'principal'} de A, todos no AGORA`);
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

