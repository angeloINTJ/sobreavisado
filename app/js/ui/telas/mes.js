/**
 * mes.js — o calendário do mês, com a foto de quem fica com o celular em
 * cada dia, e as edições que se fazem olhando o mês inteiro.
 *
 * Tocar num dia abre a folha do dia (ui/dia.js). Em modo de troca (iniciado
 * pela folha, "Trocar com outro dia"), tocar num dia troca as pessoas dos
 * dois dias e sai do modo; a faixa no topo diz o que está acontecendo e
 * oferece cancelar.
 *
 * Embaixo, quantos dias cada um tem no mês: o revezamento justo se confere
 * aqui, e os dias sem ninguém aparecem como pendência.
 *
 * Um ponto no canto do dia diz que alguém está ausente (dominio/ausencias.js).
 * É de tinta-2, sem cor por pessoa (AGENTS.md, desvios registrados); os nomes
 * vão no rótulo do dia e na folha dele.
 *
 * O calendário é a escala aceita. A escala nova de um mês é uma proposta até
 * todos aceitarem (dominio/propostas.js): uma faixa no alto diz quem falta e
 * leva à proposta, e diz quando o mês ainda não tem escala aceita (os dias
 * ficam sem ninguém). "Montar a escala do mês" abre o modelo já neste mês.
 */
import { trocarDias } from '../../dominio/edicao.js';
import { ajustesDe, nomeDe, pessoasAtivas } from '../../dominio/escala.js';
import { chaveDe, diaDaSemana, diasDaSemana } from '../../dominio/datas.js';
import { contagemDoMes, mes as gradeDoMes, pessoaDoDia } from '../../dominio/plantao.js';
import { DIAS_CURTOS, diaCurto, diaLongo, maiuscula, primeiroNome, tituloDoMes } from '../../dominio/textos.js';
import { ausentesDoDia } from '../ausencia.js';
import { avisar, botao, botaoIcone, cabecalho, estadoVazio, faixa, secao, selo } from '../componentes.js';
import { abrirDia } from '../dia.js';
import { h } from '../dom.js';
import { avatar } from '../pessoa.js';
import { faixaDoMes, mesDePlantao, rotaDoModelo } from '../proposta.js';
import { linhaDeSincronia } from '../sincronia.js';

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

/** Troca os dois dias e sai do modo de troca. */
async function fazerTroca(ctx, chave) {
  const origem = ctx.troca;
  ctx.cancelarTroca();
  if (origem === chave) return;
  const documento = ctx.estado.documento;
  const [pessoaA, pessoaB] = [pessoaDoDia(documento, origem), pessoaDoDia(documento, chave)];
  if (pessoaA === pessoaB) {
    avisar('Os dois dias já são da mesma pessoa: nada a trocar.');
    return;
  }
  await ctx.estado.editar((doc, carimbo) => trocarDias(doc, origem, chave, carimbo));
  avisar(`Trocado: ${diaCurto(origem)} com ${nomeDe(ctx.estado.documento, pessoaDoDia(ctx.estado.documento, origem))}, ${diaCurto(chave)} com ${nomeDe(ctx.estado.documento, pessoaDoDia(ctx.estado.documento, chave))}.`);
}

/** A grade do mês. */
function calendario(ctx, ano, mes) {
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const { primeiroDia } = ajustesDe(documento);
  const hoje = chaveDe(agora);
  const cabecalhoDosDias = diasDaSemana(hoje, primeiroDia).map((chave) => diaDaSemana(chave));

  return h('div', { class: 'calendario', role: 'group', 'aria-label': tituloDoMes(ano, mes) },
    h('div', { class: 'calendario-semana calendario-nomes', 'aria-hidden': 'true' },
      cabecalhoDosDias.map((dia) => h('span', {}, DIAS_CURTOS[dia]))),
    gradeDoMes(documento, ano, mes, hoje, primeiroDia).map((semana) => h('div', { class: 'calendario-semana' },
      semana.map((dia) => {
        const pessoa = dia.pessoa && documento.pessoas[dia.pessoa] ? documento.pessoas[dia.pessoa] : null;
        const nome = pessoa ? pessoa.nome : 'ninguém';
        // Quem está ausente no dia: o ponto é para quem vê, os nomes vão no rótulo.
        const ausentes = ausentesDoDia(documento, dia.chave);
        return h('button', {
          class: 'calendario-dia', type: 'button',
          dataset: { fora: dia.doMes ? undefined : '', troca: ctx.troca === dia.chave ? '' : undefined, ausencia: ausentes.length ? '' : undefined },
          'aria-current': dia.hoje ? 'date' : null,
          'aria-label': `${maiuscula(diaLongo(dia.chave))}${dia.hoje ? ', hoje' : ''}: ${nome}${ausentes.length ? `. Ausentes: ${ausentes.join(', ')}` : ''}`,
          onclick: () => (ctx.troca ? fazerTroca(ctx, dia.chave) : abrirDia(ctx, dia.chave)),
        },
        h('span', { class: 'calendario-numero' }, String(Number(dia.chave.slice(8)))),
        avatar(pessoa, 32),
        h('span', { class: 'calendario-nome' }, pessoa ? primeiroNome(pessoa.nome) : ''));
      }))),
  );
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
      ctx.troca && faixa(h('div', { class: 'pilha-curta' },
        h('p', {}, `Toque no dia que vai trocar com ${diaCurto(ctx.troca)}.`),
        botao({ rotulo: 'Cancelar troca', aoClicar: () => ctx.cancelarTroca() })), 'neutro', { role: 'status' }),
      grade,
      // O ponto não diz sozinho o que é: a legenda só aparece quando há um à vista.
      grade.querySelector('[data-ausencia]') && h('p', { class: 'apoio-texto' },
        'O ponto marca um dia com alguém ausente. Toque no dia para ver quem. ', h('a', { href: '#/ausencias' }, 'Ver as ausências')),
      h('div', { class: 'acoes' },
        botao({ rotulo: 'Montar a escala do mês', peso: 'primario', icone: 'modelo', href: rotaDoModelo(chave) }),
        botao({ rotulo: 'Passar dias para outra pessoa', icone: 'trocar', href: '#/passar' }),
      ),
      resumo(ctx, ano, mes),
      linhaDeSincronia(ctx),
    ],
  };
}
