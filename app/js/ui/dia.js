/**
 * dia.js — a folha de um dia: quem fica com o celular, quem está ausente, o
 * pedido que espera resposta e o que a proposta do mês põe no dia, e o que
 * quem usa o aparelho pode fazer com ele.
 *
 * O QUE SE FAZ NUM DIA
 * --------------------
 * A escala aceita só muda por decisão (estado.decidir), e o dia de uma pessoa
 * só vai para outra quando a outra aceita no app dela. Por isso a folha
 * oferece:
 *   - no dia de quem usa o aparelho: "Passar este dia" (Passar dias, já com
 *     ele) e "Trocar com outro dia" (o segundo toque, no mês, escolhe o dia da
 *     outra pessoa), que criam pedidos (dominio/pedidos.js);
 *   - no dia de outra pessoa: "Mandar mensagem", pelo WhatsApp;
 *   - no dia sem ninguém: "Ficar com este dia", só para quem usa o aparelho,
 *     por decisão (edicao.ficarComDia); quando o domínio recusaria (a pessoa
 *     está ausente), a folha diz por quê no lugar do botão;
 *   - no dia que já passou: só a leitura.
 * Sem saber quem usa o aparelho, a folha pergunta ali mesmo e se redesenha com
 * as ações da pessoa. O dia que já está num pedido esperando resposta mostra o
 * pedido e não oferece outro: o domínio recusaria.
 *
 * AS OUTRAS EQUIPES
 * -----------------
 * Quem está de plantão em outra equipe num horário que cruza o dia não fica
 * com ele (dominio/vinculos.js): a prévia de "Ficar com este dia" e as opções
 * da Escala livre conferem as escalas de fora lidas na hora do desenho
 * (ui/vinculo.js), e a decisão sincroniza as outras equipes antes e lê as
 * cópias delas dentro da transformação, a cada tentativa. O modo
 * administrador também confere, mas só os dias que não acabaram.
 *
 * A ESCALA LIVRE
 * --------------
 * Com a permissão Escala livre, e o modo administrador desligado, a folha do
 * dia que não acabou oferece "Mudar a pessoa deste dia": a folha passa a
 * mostrar quem fica com o celular, com quem não pode ficar com o dia
 * desabilitado e com o motivo (o de mudarDiasLivre, a própria decisão,
 * conferida na hora do desenho), e "Ninguém". Escolher grava na hora, por
 * decisão, sem o aceite dos colegas; escolher quem já está no dia não grava
 * nada; "Cancelar" volta à folha do dia. O dia que já passou é do modo
 * administrador.
 *
 * Quem está ausente aparece em texto ("Ausentes neste dia: Ana (férias)"): a
 * ausência não muda a escala. O feriado ativo também ("Feriado: Natal."), que
 * o calendário só marca com um sublinhado (ui/feriado.js). A proposta do mês
 * que espera aceite aparece quando muda o dia: ela só vale com o aceite de todos.
 *
 * A falha de "Ficar com este dia" entra numa região viva só, no mesmo item da
 * grade que o botão (o padrão de telas/ausencias.js). A escolha da Escala livre
 * tem a sua, que só existe enquanto a folha mostra a escolha: a folha nunca
 * tem duas.
 */
import { linkDoWhatsApp } from '../dominio/contatos.js';
import { definirDias, ficarComDia, mudarDiasLivre } from '../dominio/edicao.js';
import { ajustesDe, nomeDe, pessoasAtivas } from '../dominio/escala.js';
import { diaEncerrado, pessoaDoDia } from '../dominio/plantao.js';
import { diaCurto, diaLongo, maiuscula, primeiroNome } from '../dominio/textos.js';
import { ausentesDoDia } from './ausencia.js';
import { abrirFolha, avisar, botao, campo, faixa, secao } from './componentes.js';
import { fraseDaFalha, tomDaRecusa } from './decisao.js';
import { h, preencher } from './dom.js';
import { feriadoDoDia, fraseDoFeriado } from './feriado.js';
import { podeEditarEquipe } from './hora.js';
import { pedidosDoDia, resumoDoPedido, rotaDePassar, rotaDoPedido } from './pedido.js';
import { pessoaDoAparelho, seletorDeQuemUsa } from './pessoa.js';
import { adminAtivo, podeVer } from './permissoes.js';
import { nomeDoMes, opcaoDoDia, rotaDaProposta } from './proposta.js';
import { escalasDeFora, sincronizarOutras } from './vinculo.js';

/** O carimbo das conferências que não gravam (as prévias de ficarComDia e de mudarDiasLivre). */
const SEM_GRAVAR = Object.freeze({ t: 0, por: '' });
const FALHA_NA_DECISAO = 'Não foi possível terminar a decisão neste aparelho. Libere espaço no navegador, abra o app de novo e confira o dia.';

/** O pedido que ocupa o dia: a frase e o link para ele. */
function pedidosNoDia(documento, pedidos, eu) {
  if (!pedidos.length) return null;
  return h('div', { class: 'pilha-curta' },
    h('p', { class: 'corpo-texto' }, pedidos.length === 1 ? 'Este dia está num pedido esperando resposta:' : 'Este dia está em pedidos esperando resposta:'),
    pedidos.map(({ id, pedido }) => h('a', { href: rotaDoPedido(id) }, resumoDoPedido(documento, pedido, eu))));
}

/** O que a proposta do mês, esperando aceite, põe no dia, quando é outra coisa que a escala aceita. */
function propostaNoDia(documento, chave, dono) {
  const mes = chave.slice(0, 7);
  const proposta = Object.hasOwn(documento.propostas, mes) ? documento.propostas[mes] : null;
  if (proposta?.estado !== 'pendente') return null;
  const naProposta = Object.hasOwn(proposta.dias, chave) ? proposta.dias[chave] : null;
  if (naProposta === dono) return null;
  const doMes = nomeDoMes(mes);
  return h('p', { class: 'corpo-texto' },
    `Na proposta de ${doMes}, que espera aceite: ${naProposta === null ? 'ninguém' : nomeDe(documento, naProposta)}. `,
    h('a', { href: rotaDaProposta(mes) }, `Ver a proposta de ${doMes}`));
}

/**
 * "Ficar com este dia": a decisão e a região viva da falha. Com a decisão
 * feita, a folha fecha e o aviso diz o que ficou gravado; recusada, a folha
 * fica, com o motivo, e uma sincronia traz o que a decisão leu.
 */
function ficarComEsteDia(ctx, chave, eu, fechar) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const regiao = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
  const rotulo = 'Ficar com este dia';
  const ficar = botao({
    rotulo, peso: 'primario', icone: 'pessoa', largo: true,
    aoClicar: async () => {
      if (ficar.disabled) return;
      ficar.disabled = true;
      ficar.lastChild.textContent = 'Ficando com o dia…';
      regiao.replaceChildren();
      let resultado;
      try {
        await sincronizarOutras(ctx, equipeId);
        resultado = await estado.decidir((documento, carimbo, agora) => ficarComDia(documento, eu.id, chave, agora, carimbo,
          escalasDeFora(ctx, equipeId)));
      } catch (erro) {
        console.error(erro);
        resultado = { feito: false, motivo: null };
      }
      if (resultado.feito) {
        fechar();
        // A decisão redesenhou a tela de trás, e o dia que abriu a folha não existe mais: sem isso, o foco cairia no <body>.
        document.querySelector('#conteudo h1')?.focus({ preventScroll: true });
        avisar(`Você ficou com ${diaCurto(chave)}.`);
        return;
      }
      const frase = resultado.motivo === null ? FALHA_NA_DECISAO : (fraseDaFalha(resultado.motivo) ?? resultado.motivo);
      // A folha pode ter sido fechada, ou redesenhada, durante a decisão: aí a frase vai no aviso passageiro.
      if (regiao.isConnected) regiao.replaceChildren(faixa(frase, tomDaRecusa(resultado.motivo)));
      else avisar(frase);
      ficar.disabled = false;
      ficar.lastChild.textContent = rotulo;
      estado.sincronizarAgora();
    },
  });
  // A região e o botão são UM item da grade: vazia, a região não abre uma folga a mais.
  return h('div', {}, regiao, h('div', { class: 'acoes' }, ficar));
}

/**
 * O seletor de "quem usa este aparelho" dentro da folha. Escolher redesenha a
 * folha, e o foco vai para a primeira ação dela; sem ação (a pessoa está
 * ausente no dia, por exemplo), para o botão de fechar: o título da tela fica
 * atrás da folha, onde o foco não chega.
 */
function seletorDaFolha(ctx, corpo, explicacao) {
  const foco = () => corpo.querySelector('.acoes :is(button, a)') ?? corpo.closest('dialog')?.querySelector('.folha-cabeca button') ?? null;
  return seletorDeQuemUsa(ctx, { id: 'dia-eu', explicacao, foco });
}

/** O que quem usa o aparelho pode fazer num dia que ainda não acabou. */
function acoesDoDia(ctx, chave, { documento, dono, eu, pedidos, agora, fechar, corpo }) {
  const podeEditar = podeEditarEquipe(ctx);
  if (!pessoasAtivas(documento).length) return h('p', { class: 'apoio-texto' }, 'Cadastre as pessoas do revezamento em Pessoas.');

  if (dono === null) {
    if (!podeEditar) return null;
    if (!eu) return seletorDaFolha(ctx, corpo, 'Para ficar com este dia, diga quem usa este aparelho.');
    const { motivo } = ficarComDia(documento, eu.id, chave, agora, SEM_GRAVAR, escalasDeFora(ctx));
    return motivo ? h('p', { class: 'corpo-texto' }, motivo) : ficarComEsteDia(ctx, chave, eu, fechar);
  }

  if (eu?.id === dono) {
    if (!podeEditar) return null;
    // O dia num pedido esperando resposta já mostra o pedido: um pedido novo com ele seria recusado.
    if (pedidos.length) return null;
    return h('div', { class: 'acoes' },
      botao({ rotulo: 'Passar este dia', icone: 'passar', largo: true, aoClicar: () => { fechar(); ctx.navegar(rotaDePassar([chave])); } }),
      botao({ rotulo: 'Trocar com outro dia', icone: 'trocar', largo: true, aoClicar: () => { fechar(); ctx.iniciarTroca(chave); } }));
  }

  const pessoa = Object.hasOwn(documento.pessoas, dono) ? documento.pessoas[dono] : null;
  const conversa = pessoa?.telefone
    ? linkDoWhatsApp(pessoa.telefone, `Oi, ${primeiroNome(pessoa.nome)}. Sobre o sobreaviso de ${diaLongo(chave)}: `)
    : null;
  return [
    conversa && h('div', { class: 'acoes' },
      botao({ rotulo: `Mandar mensagem para ${primeiroNome(pessoa.nome)}`, icone: 'mensagem', href: conversa, alvo: '_blank', largo: true })),
    podeEditar && !eu && seletorDaFolha(ctx, corpo, 'Se este dia é seu, diga quem usa este aparelho para passar ou trocar o dia.'),
  ];
}

/** Edição direta de um dia pelo administrador (inclusive meses passados). */
function edicaoDeAdmin(ctx, chave, { documento, dono, fechar }) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const ativas = pessoasAtivas(documento);
  const removidaNoDia = dono && Object.hasOwn(documento.pessoas, dono) && documento.pessoas[dono].removida
    ? { id: dono, nome: `${documento.pessoas[dono].nome} (saiu)` }
    : null;
  const selecao = h('select', { name: 'pessoa' },
    h('option', { value: '', selected: dono === null }, 'Ninguém'),
    ativas.map((pessoa) => h('option', { value: pessoa.id, selected: dono === pessoa.id }, pessoa.nome)),
    removidaNoDia && h('option', { value: removidaNoDia.id, selected: dono === removidaNoDia.id }, removidaNoDia.nome),
  );
  const regiao = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
  const salvar = botao({ rotulo: 'Salvar dia', peso: 'primario', icone: 'feito', largo: true, tipo: 'submit' });
  const formulario = h('form', { class: 'formulario', novalidate: true },
    campo({ id: 'dia-admin-pessoa', rotulo: 'Pessoa neste dia', controle: selecao }),
    h('div', {}, regiao, h('div', { class: 'acoes' }, salvar)),
  );
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (salvar.disabled) return;
    const escolha = selecao.value || null;
    salvar.disabled = true;
    salvar.lastChild.textContent = 'Salvando…';
    regiao.replaceChildren();
    let resultado;
    try {
      await sincronizarOutras(ctx, equipeId);
      resultado = await estado.decidir((doc, carimbo, agora) => definirDias(doc, { [chave]: escolha }, carimbo,
        { agora, escalas: escalasDeFora(ctx, equipeId) }));
    } catch (erro) {
      console.error(erro);
      resultado = { feito: false, motivo: null };
    }
    if (resultado.feito) {
      fechar();
      document.querySelector('#conteudo h1')?.focus({ preventScroll: true });
      avisar(escolha ? `Dia ${diaCurto(chave)} atualizado para ${nomeDe(estado.documento, escolha)}.` : `Dia ${diaCurto(chave)} ficou sem ninguém.`);
      return;
    }
    const frase = resultado.motivo === null ? FALHA_NA_DECISAO : (fraseDaFalha(resultado.motivo) ?? resultado.motivo);
    if (regiao.isConnected) regiao.replaceChildren(faixa(frase, tomDaRecusa(resultado.motivo)));
    else avisar(frase);
    salvar.disabled = false;
    salvar.lastChild.textContent = 'Salvar dia';
    estado.sincronizarAgora();
  });
  return secao('Editar como administrador', formulario);
}

/** O id do botão "Mudar a pessoa deste dia": o foco volta a ele quando a escolha é cancelada. */
const ID_DE_MUDAR = 'dia-mudar-pessoa';

/** O botão que abre a escolha da Escala livre, no fim da folha (as ações de quem usa o aparelho vêm antes dele). */
function botaoDeMudar(mudarModo) {
  const elemento = botao({ rotulo: 'Mudar a pessoa deste dia', icone: 'editar', largo: true, aoClicar: () => mudarModo('mudar') });
  elemento.id = ID_DE_MUDAR;
  return h('div', { class: 'acoes' }, elemento);
}

/**
 * A escolha da Escala livre (veja A ESCALA LIVRE, no começo do arquivo): quem
 * fica com o celular, "Ninguém", a região viva do resultado e "Cancelar".
 */
function escolhaLivre(ctx, chave, { documento, dono, agora, fechar, mudarModo }) {
  const { estado } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const escalas = escalasDeFora(ctx);
  const regiao = h('div', { class: 'faixa-viva', 'aria-live': 'polite' });
  const doDia = maiuscula(diaCurto(chave));
  const opcoes = [];
  let emCurso = false;

  const escolher = async (pessoa) => {
    if (emCurso) return;
    // Quem já está no dia não muda nada: a folha fecha, sem gravar.
    if (pessoa === dono) {
      fechar();
      return;
    }
    emCurso = true;
    const antes = opcoes.map((opcao) => opcao.disabled);
    for (const opcao of opcoes) opcao.disabled = true;
    regiao.replaceChildren(h('p', { class: 'apoio-texto' }, 'Gravando a mudança…'));
    let resultado;
    try {
      await sincronizarOutras(ctx, equipeId);
      resultado = await estado.decidir((doc, carimbo, quando) => mudarDiasLivre(doc, { [chave]: pessoa }, quando, carimbo,
        escalasDeFora(ctx, equipeId)));
    } catch (erro) {
      console.error(erro);
      resultado = { feito: false, motivo: null };
    }
    emCurso = false;
    if (resultado.feito) {
      fechar();
      // A decisão redesenhou a tela de trás, e o dia que abriu a folha não existe mais: sem isso, o foco cairia no <body>.
      document.querySelector('#conteudo h1')?.focus({ preventScroll: true });
      avisar(pessoa === null ? `${doDia} ficou sem ninguém.` : `${doDia} ficou com ${primeiroNome(nomeDe(estado.documento, pessoa))}.`);
      return;
    }
    const frase = resultado.motivo === null ? FALHA_NA_DECISAO : (fraseDaFalha(resultado.motivo) ?? resultado.motivo);
    opcoes.forEach((opcao, indice) => { opcao.disabled = antes[indice]; });
    if (regiao.isConnected) regiao.replaceChildren(faixa(frase, tomDaRecusa(resultado.motivo)));
    else avisar(frase);
    estado.sincronizarAgora();
  };

  // O motivo de quem não pode ficar com o dia é o da própria decisão: a frase da opção é a que a recusa diria.
  const motivo = (pessoa) => mudarDiasLivre(documento, { [chave]: pessoa }, agora, SEM_GRAVAR, escalas).motivo;
  const itens = [
    ...pessoasAtivas(documento).map((pessoa) => opcaoDoDia({
      pessoa, rotulo: pessoa.nome, motivo: motivo(pessoa.id), escolhida: pessoa.id === dono, aoEscolher: () => escolher(pessoa.id),
    })),
    opcaoDoDia({ pessoa: null, rotulo: 'Ninguém', motivo: null, escolhida: dono === null, aoEscolher: () => escolher(null) }),
  ];
  for (const item of itens) opcoes.push(item.querySelector('button'));
  return h('section', { class: 'secao' },
    h('h3', { class: 'secao-titulo' }, 'Quem fica com o celular'),
    h('p', { class: 'apoio-texto' }, 'Com a Escala livre, a mudança vale na hora, sem o aceite dos colegas.'),
    h('ul', { class: 'lista-pessoas', id: 'dia-escolha-livre' }, itens),
    // A região e a ação são UM item da grade: vazia, a região não abre uma folga a mais.
    h('div', {}, regiao, h('div', { class: 'acoes' },
      botao({ rotulo: 'Cancelar', peso: 'discreto', aoClicar: () => mudarModo('dia') }))));
}

/**
 * O conteúdo da folha, lido do documento de agora. No modo 'mudar', a escolha
 * da Escala livre toma o lugar das ações.
 */
function conteudoDoDia(ctx, chave, fechar, corpo, { modo, mudarModo }) {
  const { estado } = ctx;
  const agora = new Date();
  const documento = estado.documento;
  const dono = pessoaDoDia(documento, chave);
  const encerrado = diaEncerrado(chave, agora, ajustesDe(documento).horaPassagem);
  const admin = adminAtivo(ctx);
  const livre = !admin && !encerrado && podeVer(ctx, 'livre');
  const eu = podeEditarEquipe(ctx) ? pessoaDoAparelho(estado) : null;
  const ausentes = ausentesDoDia(documento, chave);
  const feriado = feriadoDoDia(documento, chave);
  const pedidos = encerrado ? [] : pedidosDoDia(documento, chave, agora, eu?.id ?? null, escalasDeFora(ctx));
  const informacoes = [
    h('p', { class: 'corpo-texto' }, dono ? `Neste dia: ${nomeDe(documento, dono)}.` : 'Ninguém escalado neste dia.'),
    encerrado && h('p', { class: 'apoio-texto' }, admin
      ? 'Este dia já passou. Com o modo administrador ativo, você pode editar o histórico.'
      : 'Este dia já passou, e fica como está na escala.'),
    feriado !== null && h('p', { class: 'corpo-texto' }, `${fraseDoFeriado(feriado)}.`),
    ausentes.length > 0 && h('p', { class: 'corpo-texto' }, `Ausentes neste dia: ${ausentes.join(', ')}.`),
  ];
  if (livre && modo === 'mudar') return [...informacoes, escolhaLivre(ctx, chave, { documento, dono, agora, fechar, mudarModo })];
  return [
    ...informacoes,
    pedidosNoDia(documento, pedidos, eu?.id ?? null),
    !encerrado && propostaNoDia(documento, chave, dono),
    !encerrado && acoesDoDia(ctx, chave, { documento, dono, eu, pedidos, agora, fechar, corpo }),
    livre && botaoDeMudar(mudarModo),
    admin && edicaoDeAdmin(ctx, chave, { documento, dono, fechar }),
  ];
}

/**
 * Abre a folha de um dia.
 * @param {object} ctx o contexto do app (app.js)
 * @param {string} chave o dia
 */
export function abrirDia(ctx, chave) {
  const { estado } = ctx;
  const rotaAoAbrir = location.hash;
  let mudouQuemUsa = false;
  const corpo = h('div', { class: 'pilha' });
  // Com a folha aberta, as telas não se redesenham (app.js): quem escolhe quem usa o aparelho aqui vê a folha nova na hora.
  const aoMudar = ({ detail }) => {
    if (detail !== 'aparelho') return;
    mudouQuemUsa = true;
    desenhar();
  };
  let fechar = () => {};
  /** 'dia', a folha do dia, ou 'mudar', a escolha da Escala livre. */
  let modo = 'dia';
  // Trocar de modo redesenha a folha, e o botão tocado sai do ar: o foco vai para a escolha, ou de volta ao botão.
  const mudarModo = (novo) => {
    modo = novo;
    desenhar();
    const alvo = modo === 'mudar'
      ? corpo.querySelector('#dia-escolha-livre button[aria-pressed="true"]:not(:disabled)')
        ?? corpo.querySelector('#dia-escolha-livre button:not(:disabled)')
        ?? corpo.querySelector('.acoes button')
      : document.getElementById(ID_DE_MUDAR);
    alvo?.focus();
  };
  function desenhar() {
    preencher(corpo, conteudoDoDia(ctx, chave, fechar, corpo, { modo, mudarModo }));
  }
  estado.addEventListener('mudou', aoMudar);
  abrirFolha({
    titulo: maiuscula(diaLongo(chave)),
    conteudo: (fecharFolha) => {
      fechar = fecharFolha;
      desenhar();
      return corpo;
    },
  }).then(() => {
    estado.removeEventListener('mudou', aoMudar);
    // A tela de trás ficou com quem usava o aparelho antes: ela se redesenha, se a pessoa continua nela.
    if (mudouQuemUsa && location.hash === rotaAoAbrir) ctx.navegar(rotaAoAbrir);
  });
}
