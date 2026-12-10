/**
 * passar.js — pedir para passar os seus dias a outra pessoa: os de um período
 * (férias, folga, cobertura), ou os que já vêm escolhidos (o atalho do aviso
 * de sobreaviso em dia de ausência, "Passar este dia" na folha do dia, pela
 * rota #/passar?dias=AAAA-MM-DD,...).
 *
 * Só quem tem o dia pede: "Dias de" é quem usa este aparelho, e sem saber
 * quem é, a tela pergunta ali mesmo. O que se grava é um pedido
 * (dominio/pedidos.js) com os dias da pessoa que ainda não acabaram; a escala
 * só muda quando a outra pessoa aceita no app dela. Gravado o pedido, a tela
 * dele abre, para mandá-lo pelo WhatsApp. Não há "ninguém" para receber: um
 * dia sem ninguém não é pedido de ninguém.
 *
 * A prévia diz quais dias vão e, quando o pedido não pode ser feito (a outra
 * pessoa está ausente num deles, um dia já está noutro pedido), por quê, com a
 * frase do domínio; o botão diz o número. A prévia e a falha ao guardar moram
 * numa região viva só, junto do botão e no mesmo item da grade que ele (o
 * padrão de telas/ausencias.js).
 *
 * Quem recebe os dias tem de estar livre neles nas outras equipes
 * (dominio/vinculos.js): a prévia e a gravação conferem as escalas de fora
 * deste aparelho (ui/vinculo.js), a da gravação lida dentro da edição.
 *
 * Formulário: não é redesenhado quando a escala sincroniza.
 */
import { ehChave, somarDias } from '../../dominio/datas.js';
import { ajustesDe, listaDeDias, nomeDe, pessoasAtivas } from '../../dominio/escala.js';
import { criarPedido, diasDaPessoa } from '../../dominio/pedidos.js';
import { diaDePlantao, diaEncerrado } from '../../dominio/plantao.js';
import { agruparDias, intervaloDeDias, listarDias, maiuscula, primeiroNome } from '../../dominio/textos.js';
import { novoId } from '../../estado.js';
import { avisar, botao, cabecalho, campo, estadoVazio, faixa, mostrarErros } from '../componentes.js';
import { h, preencher } from '../dom.js';
import { acessoIndisponivel, podeEditarEquipe, podeVer } from '../permissoes.js';
import { rotaDoPedido } from '../pedido.js';
import { pessoaDoAparelho, seletorDeQuemUsa } from '../pessoa.js';
import { escalasDeFora } from '../vinculo.js';

const TITULO = 'Passar dias para outra pessoa';
/** O carimbo da conferência que não grava (a prévia do pedido). */
const SEM_GRAVAR = Object.freeze({ t: 0, por: '' });
const FALHA_AO_GUARDAR = 'Não foi possível guardar o pedido neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';

/**
 * Os dias que vieram escolhidos na rota (#/passar?dias=...), em ordem e sem
 * repetição, ou null sem a lista. Uma lista com um dia que não existe vale
 * como nenhuma: a tela volta ao período.
 * @returns {string[]|null}
 */
function diasDaRota() {
  const consulta = location.hash.split('?')[1] ?? '';
  const texto = new URLSearchParams(consulta).get('dias');
  if (!texto) return null;
  const dias = listaDeDias(texto.split(','));
  return dias?.length ? dias : null;
}

/** "1 dia", "3 dias". */
const quantosDias = (quantos) => (quantos === 1 ? '1 dia' : `${quantos} dias`);

/**
 * @param {object} ctx
 * @returns {{titulo: string, conteudo: Node[], formulario: true}}
 */
export function telaPassar(ctx) {
  if (!podeEditarEquipe(ctx)) return acessoIndisponivel(TITULO, { href: '#/mes', rotulo: 'Mês' });
  const { estado, agora } = ctx;
  const equipeId = ctx.equipes?.ativa?.id;
  const cabeca = cabecalho({ titulo: TITULO, voltar: { href: '#/mes', rotulo: 'Mês' } });
  const documento = estado.documento;
  const pessoas = pessoasAtivas(documento);
  if (pessoas.length < 1) {
    return { titulo: TITULO, formulario: true, conteudo: [cabeca, estadoVazio('Cadastre as pessoas do revezamento primeiro.',
      podeVer(ctx, 'pessoas') && botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))] };
  }
  const eu = pessoaDoAparelho(estado);
  if (!eu) {
    return {
      titulo: TITULO,
      formulario: true,
      conteudo: [cabeca, seletorDeQuemUsa(ctx, {
        id: 'passar-eu',
        explicacao: 'Só quem tem o dia pede para passá-lo. Diga quem usa este aparelho; dá para mudar depois em Ajustes.',
        foco: () => document.getElementById('passar-para'),
      })],
    };
  }
  const outras = pessoas.filter((pessoa) => pessoa.id !== eu.id);
  if (!outras.length) {
    return { titulo: TITULO, formulario: true, conteudo: [cabeca, estadoVazio('Não há outra pessoa no revezamento para receber os dias. Cadastre quem divide o celular com você.',
      botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))] };
  }

  const escolhidos = diasDaRota();
  const primeiro = primeiroNome(eu.nome);
  const id = novoId();
  const para = h('select', { name: 'para' }, outras.map((pessoa) => h('option', { value: pessoa.id }, pessoa.nome)));
  const hoje = diaDePlantao(agora, ajustesDe(documento).horaPassagem);
  const inicio = h('input', { type: 'date', name: 'inicio', value: hoje });
  const fim = h('input', { type: 'date', name: 'fim', value: somarDias(hoje, 6) });
  // Dois espaços (a prévia e a falha ao guardar) numa região viva só; a faixa que entra neles não leva `role`.
  const previa = h('div');
  const falha = h('div');
  const avisos = h('div', { class: 'faixa-viva', 'aria-live': 'polite' }, previa, falha);
  const enviar = botao({ rotulo: 'Pedir para passar os dias', peso: 'primario', icone: 'passar', tipo: 'submit' });

  /** Os erros do período (só sem dias escolhidos). */
  const erros = () => {
    if (escolhidos) return {};
    const achados = {};
    if (!ehChave(inicio.value)) achados.inicio = 'Escolha o primeiro dia.';
    if (!ehChave(fim.value)) achados.fim = 'Escolha o último dia.';
    else if (ehChave(inicio.value) && fim.value < inicio.value) achados.fim = 'O último dia vem antes do primeiro. Escolha um dia depois dele.';
    return achados;
  };

  /** Os dias de quem usa o aparelho que vão no pedido: os escolhidos, ou os do período, que ainda não acabaram. */
  const diasQueVao = (atual, quando) => {
    if (!escolhidos) return diasDaPessoa(atual, eu.id, inicio.value, fim.value, quando);
    const { horaPassagem } = ajustesDe(atual);
    return escolhidos.filter((dia) => atual.dias[dia]?.p === eu.id && !diaEncerrado(dia, quando, horaPassagem));
  };

  /** Redesenha a prévia e o botão com o que está no formulário e na escala de agora. */
  const atualizar = () => {
    const atual = estado.documento;
    const quando = new Date();
    let texto = null;
    let motivo = null;
    let quantos = 0;
    if (Object.keys(erros()).length) {
      texto = 'Escolha um período válido para ver quais dias vão.';
    } else {
      const dias = diasQueVao(atual, quando);
      quantos = dias.length;
      if (!quantos) {
        texto = escolhidos
          ? `Nenhum destes dias é mais de ${primeiro}, ou eles já passaram.`
          : `${primeiro} não tem dia de ${intervaloDeDias(inicio.value, fim.value)} que ainda não passou.`;
      } else {
        motivo = criarPedido(atual, id, { de: eu.id, para: para.value, entrega: dias }, quando, SEM_GRAVAR, escalasDeFora(ctx, equipeId)).motivo;
        texto = `${primeiroNome(nomeDe(atual, para.value))} fica com ${quantosDias(quantos)} de ${primeiro}: ${listarDias(dias)}.`;
      }
    }
    preencher(previa, motivo ? faixa(motivo, 'alerta') : h('p', { class: 'corpo-texto' }, texto));
    enviar.disabled = quantos === 0 || Boolean(motivo);
    enviar.lastChild.textContent = quantos > 0 ? `Pedir para passar ${quantosDias(quantos)}` : 'Pedir para passar os dias';
  };

  const dosDias = escolhidos
    ? h('div', { class: 'campo' },
      h('span', { class: 'campo-rotulo' }, 'Os dias'),
      h('ul', { class: 'lista-simples', id: 'passar-dias' }, agruparDias(escolhidos).map((bloco) => h('li', { class: 'linha-bloco' },
        h('span', {}, maiuscula(intervaloDeDias(bloco.inicio, bloco.fim))),
        h('span', { class: 'apoio-texto' }, quantosDias(bloco.dias))))),
      h('a', { href: '#/passar' }, 'Escolher um período'))
    : h('div', { class: 'grade-periodo' },
      campo({ id: 'passar-inicio', rotulo: 'Primeiro dia', controle: inicio }),
      campo({ id: 'passar-fim', rotulo: 'Último dia', controle: fim }));

  const formulario = h('form', { class: 'formulario', novalidate: true },
    h('p', { class: 'apoio-texto' }, `Os dias de ${primeiro} vão para outra pessoa quando ela aceitar o pedido no app dela. Até lá, a escala não muda.`),
    h('div', { class: 'campo' },
      h('span', { class: 'campo-rotulo' }, 'Dias de'),
      h('p', { class: 'corpo-texto' }, eu.nome),
      h('p', { class: 'campo-ajuda' }, 'Quem usa este aparelho: só quem tem o dia pede para passá-lo. Para mudar, abra Ajustes.')),
    campo({ id: 'passar-para', rotulo: 'Passam para', controle: para }),
    dosDias,
    // A região viva e as ações são UM item da grade: vazia, a região não abre uma folga a mais.
    h('div', {}, avisos, h('div', { class: 'acoes' }, enviar, botao({ rotulo: 'Cancelar', peso: 'discreto', href: '#/mes' }))),
  );
  formulario.addEventListener('input', atualizar);
  formulario.addEventListener('change', atualizar);
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    preencher(falha);
    if (mostrarErros(formulario, erros())) return;
    const quando = new Date();
    const dados = { de: eu.id, para: para.value, entrega: diasQueVao(estado.documento, quando) };
    enviar.disabled = true;
    enviar.lastChild.textContent = 'Pedindo…';
    let motivo = null;
    try {
      await estado.editar((doc, carimbo) => {
        const resultado = criarPedido(doc, id, dados, quando, carimbo, escalasDeFora(ctx, equipeId));
        motivo = resultado.motivo;
        return resultado.documento;
      });
    } catch (erro) {
      console.error(erro);
      preencher(falha, faixa(FALHA_AO_GUARDAR, 'perigo'));
      atualizar();
      return;
    }
    // A escala pode ter mudado desde a prévia (uma sincronia no meio): a prévia refeita diz o quê, com a frase do domínio.
    if (motivo) {
      atualizar();
      return;
    }
    avisar(`Pedido salvo. Agora mande para ${primeiroNome(nomeDe(estado.documento, dados.para))} pelo WhatsApp.`);
    ctx.navegar(rotaDoPedido(id));
  });

  atualizar();
  return { titulo: TITULO, formulario: true, conteudo: [cabeca, formulario] };
}
