/**
 * mes.js — o calendário do mês, com a foto de quem fica com o celular em
 * cada dia, e as edições que se fazem olhando o mês inteiro.
 *
 * Tocar num dia abre a folha do dia (ui/dia.js). Em modo de troca (iniciado
 * pela folha, "Trocar com outro dia", num dia de quem usa o aparelho), o
 * segundo toque escolhe o dia da outra pessoa e cria o pedido de troca
 * (dominio/pedidos.js), que abre na tela dele para ir pelo WhatsApp: a escala
 * só muda quando a outra pessoa aceita. O segundo dia tem de ser de outra
 * pessoa, não vazio, não encerrado, e sem ausência de quem o receberia (o
 * domínio confere); senão, a faixa no topo diz por quê e o modo continua,
 * para tocar em outro. O modo só termina com o pedido guardado: se guardar
 * falha, a faixa diz isso e continua. Tocar no mesmo dia, ou em "Cancelar
 * troca", sai.
 *
 * Embaixo, quantos dias cada um tem no mês: o revezamento justo se confere
 * aqui, e os dias sem ninguém aparecem como pendência.
 *
 * Um ponto no canto do dia diz que alguém está ausente (dominio/ausencias.js).
 * É de tinta-2, sem cor por pessoa (AGENTS.md, desvios registrados); os nomes
 * vão no rótulo do dia e na folha dele. O número do dia de feriado ativo fica
 * sublinhado (ui/feriado.js), com "Feriado: Natal" no rótulo, e a legenda sob
 * o calendário explica o ponto e o sublinhado quando há um deles à vista; os
 * dias dos meses vizinhos que a grade mostra também são marcados.
 *
 * O calendário é a escala aceita. A escala nova de um mês é uma proposta até
 * todos aceitarem (dominio/propostas.js): uma faixa no alto diz quem falta e
 * leva à proposta, e diz quando o mês ainda não tem escala aceita (os dias
 * ficam sem ninguém). "Montar a escala do mês" abre o construtor da escala
 * (telas/construtor.js) já neste mês.
 * Embaixo das ações, o acesso aos pedidos de troca (ui/pedido.js).
 */
import { ajustesDe, nomeDe, pessoasAtivas } from '../../dominio/escala.js';
import { chaveDe, diaDaSemana, diasDaSemana } from '../../dominio/datas.js';
import { criarPedido } from '../../dominio/pedidos.js';
import { contagemDoMes, diaEncerrado, mes as gradeDoMes, pessoaDoDia } from '../../dominio/plantao.js';
import { DIAS_CURTOS, diaCurto, diaLongo, maiuscula, primeiroNome, tituloDoMes } from '../../dominio/textos.js';
import { novoId } from '../../estado.js';
import { ausentesDoDia } from '../ausencia.js';
import { avisar, botao, botaoIcone, cabecalho, estadoVazio, faixa, secao, selo } from '../componentes.js';
import { abrirDia } from '../dia.js';
import { h } from '../dom.js';
import { LEGENDA_DO_FERIADO, feriadosAtivosEntre, fraseDoFeriado } from '../feriado.js';
import { acessoAosPedidos, rotaDoPedido } from '../pedido.js';
import { avatar, pessoaDoAparelho } from '../pessoa.js';
import { faixaDoMes, mesDePlantao, rotaDoConstrutor } from '../proposta.js';
import { linhaDeSincronia } from '../sincronia.js';

/** O carimbo da conferência que não grava (a prévia do pedido de troca). */
const SEM_GRAVAR = Object.freeze({ t: 0, por: '' });
const FALHA_AO_GUARDAR = 'Não foi possível guardar o pedido neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';

const FORMATO = /^(\d{4})-(\d{2})$/;

/** O mês pedido na rota ("2026-12"), ou o mês de hoje. */
function mesPedido(parametro, agora) {
  const achado = FORMATO.exec(parametro ?? '');
  const mes = achado ? Number(achado[2]) : agora.getMonth() + 1;
  return achado && mes >= 1 && mes <= 12
    ? { ano: Number(achado[1]), mes }
    : { ano: agora.getFullYear(), mes: agora.getMonth() + 1 };
}

/** A rota de um mês. */
export function rotaDoMes(ano, mes) {
  return `#/mes/${ano}-${String(mes).padStart(2, '0')}`;
}

/** O mês vizinho. */
function vizinho(ano, mes, passo) {
  const indice = ano * 12 + (mes - 1) + passo;
  return { ano: Math.floor(indice / 12), mes: (indice % 12) + 1 };
}

/** Diz, na faixa da troca (uma região viva), por que o dia tocado não serve, e o modo continua. */
function mostrarMotivoDaTroca(motivo) {
  const lugar = document.getElementById('troca-motivo');
  if (lugar) lugar.textContent = motivo;
  else avisar(motivo);
}

/**
 * O segundo toque do modo de troca: cria o pedido de troca do dia de quem usa
 * o aparelho (`ctx.troca`) com o dia tocado, de outra pessoa, e abre a tela do
 * pedido. O dia que não serve fica com o motivo na faixa, e o modo continua.
 */
async function fazerTroca(ctx, chave) {
  const { estado } = ctx;
  const origem = ctx.troca;
  const eu = pessoaDoAparelho(estado);
  if (origem === chave || !eu) {
    ctx.cancelarTroca();
    return;
  }
  const documento = estado.documento;
  const agora = new Date();
  const dono = pessoaDoDia(documento, chave);
  const doDia = maiuscula(diaCurto(chave));
  const id = novoId();
  const dados = { de: eu.id, para: dono, entrega: [origem], recebe: [chave] };
  let motivo = null;
  if (diaEncerrado(chave, agora, ajustesDe(documento).horaPassagem)) motivo = `${doDia} já passou. Toque num dia que ainda vem.`;
  else if (dono === null) motivo = `${doDia} está sem ninguém, e não há com quem trocar. Toque num dia de outra pessoa.`;
  else if (dono === eu.id) motivo = `${doDia} também é seu. Toque num dia de outra pessoa.`;
  // As regras do pedido (o dia de origem ainda é seu, ausências, outro pedido no dia) são as do domínio.
  else motivo = criarPedido(documento, id, dados, agora, SEM_GRAVAR).motivo;
  if (motivo) {
    mostrarMotivoDaTroca(motivo);
    return;
  }

  // O modo só termina com o pedido guardado: se guardar falha, ou o domínio recusa na gravação, a faixa
  // continua na tela com o modo ligado, e o motivo nela, para tocar de novo.
  let recusado = null;
  try {
    await estado.editar((doc, carimbo) => {
      const resultado = criarPedido(doc, id, dados, agora, carimbo);
      recusado = resultado.motivo;
      return resultado.documento;
    });
  } catch (erro) {
    console.error(erro);
    mostrarMotivoDaTroca(FALHA_AO_GUARDAR);
    return;
  }
  // A escala pode ter mudado entre a conferência e a gravação (uma sincronia no meio).
  if (recusado) {
    mostrarMotivoDaTroca(recusado);
    return;
  }
  ctx.troca = null;
  avisar(`Pedido de troca salvo. Mande para ${primeiroNome(nomeDe(estado.documento, dono))} pelo WhatsApp.`);
  ctx.navegar(rotaDoPedido(id));
}

/** A grade do mês. */
function calendario(ctx, ano, mes) {
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const { primeiroDia } = ajustesDe(documento);
  const hoje = chaveDe(agora);
  const cabecalhoDosDias = diasDaSemana(hoje, primeiroDia).map((chave) => diaDaSemana(chave));
  const semanas = gradeDoMes(documento, ano, mes, hoje, primeiroDia);
  // Os feriados ativos da grade inteira, com os dias dos meses vizinhos: eles aparecem com a pessoa, e o sublinhado vale para todos.
  const feriados = feriadosAtivosEntre(documento, semanas[0][0].chave, semanas.at(-1).at(-1).chave);

  return h('div', { class: 'calendario', role: 'group', 'aria-label': tituloDoMes(ano, mes) },
    h('div', { class: 'calendario-semana calendario-nomes', 'aria-hidden': 'true' },
      cabecalhoDosDias.map((dia) => h('span', {}, DIAS_CURTOS[dia]))),
    semanas.map((semana) => h('div', { class: 'calendario-semana' },
      semana.map((dia) => {
        const pessoa = dia.pessoa && documento.pessoas[dia.pessoa] ? documento.pessoas[dia.pessoa] : null;
        const nome = pessoa ? pessoa.nome : 'ninguém';
        // Quem está ausente no dia: o ponto é para quem vê, os nomes vão no rótulo.
        const ausentes = ausentesDoDia(documento, dia.chave);
        const feriado = feriados.get(dia.chave);
        return h('button', {
          class: 'calendario-dia', type: 'button',
          dataset: {
            fora: dia.doMes ? undefined : '', troca: ctx.troca === dia.chave ? '' : undefined, ausencia: ausentes.length ? '' : undefined,
            feriado: feriado === undefined ? undefined : '',
          },
          'aria-current': dia.hoje ? 'date' : null,
          'aria-label': [
            `${maiuscula(diaLongo(dia.chave))}${dia.hoje ? ', hoje' : ''}: ${nome}`,
            feriado !== undefined && fraseDoFeriado(feriado),
            ausentes.length > 0 && `Ausentes: ${ausentes.join(', ')}`,
          ].filter(Boolean).join('. '),
          onclick: () => (ctx.troca ? fazerTroca(ctx, dia.chave) : abrirDia(ctx, dia.chave)),
        },
        h('span', { class: 'calendario-numero' }, String(Number(dia.chave.slice(8)))),
        avatar(pessoa, 32),
        h('span', { class: 'calendario-nome' }, pessoa ? primeiroNome(pessoa.nome) : ''));
      }))),
  );
}

/**
 * A legenda do calendário: o ponto e o sublinhado não dizem sozinhos o que são,
 * e ela só diz o que está à vista (como a legenda da proposta, ui/proposta.js).
 */
function legenda(grade) {
  const feriado = grade.querySelector('[data-feriado]');
  const ausencia = grade.querySelector('[data-ausencia]');
  if (!feriado && !ausencia) return null;
  return h('p', { class: 'apoio-texto' },
    feriado && `${LEGENDA_DO_FERIADO} `,
    ausencia && ['O ponto marca um dia com alguém ausente. Toque no dia para ver quem. ', h('a', { href: '#/ausencias' }, 'Ver as ausências')]);
}

/** Quantos dias cada um tem no mês. */
function resumo(ctx, ano, mes) {
  const documento = ctx.estado.documento;
  const { porPessoa, semNinguem } = contagemDoMes(documento, ano, mes);
  const nomeDoMes = tituloDoMes(ano, mes).split(' ')[0].toLocaleLowerCase('pt-BR');
  // As ativas na ordem do rodízio, e depois quem saiu mas ainda tem dia no mês.
  const ids = [...pessoasAtivas(documento).map((pessoa) => pessoa.id), ...Object.keys(porPessoa)];
  const linhas = [...new Set(ids)].map((id) => {
    const dias = porPessoa[id] ?? 0;
    return h('li', { class: 'linha-resumo' },
      avatar(documento.pessoas[id], 24),
      h('span', { class: 'linha-resumo-nome' }, nomeDe(documento, id)),
      h('span', { class: 'dado-texto' }, dias === 1 ? '1 dia' : `${dias} dias`));
  });
  return secao(`Dias de cada um em ${nomeDoMes}`,
    h('ul', { class: 'lista-simples' }, linhas),
    semNinguem > 0 && h('p', {}, selo(semNinguem === 1 ? '1 dia sem ninguém' : `${semNinguem} dias sem ninguém`, 'alerta')),
  );
}

/**
 * @param {object} ctx
 * @param {string} [parametro] "AAAA-MM"
 * @returns {{titulo: string, conteudo: Node[]}}
 */
export function telaMes(ctx, parametro) {
  const { estado, agora } = ctx;
  const { ano, mes } = mesPedido(parametro, agora);
  const titulo = tituloDoMes(ano, mes);
  const [antes, depois] = [vizinho(ano, mes, -1), vizinho(ano, mes, 1)];
  const ehEsteMes = ano === agora.getFullYear() && mes === agora.getMonth() + 1;

  const cabeca = cabecalho({
    titulo,
    acoes: [
      botaoIcone({ icone: 'anterior', rotulo: `Ir para ${tituloDoMes(antes.ano, antes.mes)}`, href: rotaDoMes(antes.ano, antes.mes) }),
      botaoIcone({ icone: 'proximo', rotulo: `Ir para ${tituloDoMes(depois.ano, depois.mes)}`, href: rotaDoMes(depois.ano, depois.mes) }),
    ],
    apoio: !ehEsteMes && h('a', { href: '#/mes' }, 'Voltar para o mês de hoje'),
  });

  if (pessoasAtivas(estado.documento).length === 0) {
    return {
      titulo,
      conteudo: [cabeca, estadoVazio('Cadastre as pessoas do revezamento antes de montar a escala.',
        botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))],
    };
  }

  const grade = calendario(ctx, ano, mes);
  const chave = `${ano}-${String(mes).padStart(2, '0')}`;
  return {
    titulo,
    conteudo: [
      cabeca,
      // "Ainda não tem escala aceita" só a partir do mês de agora: um mês que já passou não vai ter.
      faixaDoMes(ctx, chave, { semEscala: chave >= mesDePlantao(ctx), montar: false }),
      // O motivo de um dia que não serve entra sob a instrução, no mesmo item da grade: vazio, não abre folga.
      ctx.troca && faixa(h('div', { class: 'pilha-curta' },
        h('div', {},
          h('p', {}, `Toque no dia de outra pessoa que vai trocar com ${diaCurto(ctx.troca)}.`),
          h('p', { id: 'troca-motivo', class: 'troca-motivo' })),
        botao({ rotulo: 'Cancelar troca', aoClicar: () => ctx.cancelarTroca() })), 'neutro', { role: 'status' }),
      grade,
      legenda(grade),
      h('div', { class: 'acoes' },
        botao({ rotulo: 'Montar a escala do mês', peso: 'primario', icone: 'modelo', href: rotaDoConstrutor(chave) }),
        botao({ rotulo: 'Passar dias para outra pessoa', icone: 'passar', href: '#/passar' }),
      ),
      acessoAosPedidos(ctx),
      resumo(ctx, ano, mes),
      linhaDeSincronia(ctx),
    ],
  };
}
