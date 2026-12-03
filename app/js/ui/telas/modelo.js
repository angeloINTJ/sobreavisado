/**
 * modelo.js (tela) — montar a escala de um mês com a semana modelo. O que se
 * grava é uma proposta: ela só vale quando todos com dia no mês aceitarem, e
 * até lá vale a escala aceita (dominio/propostas.js).
 *
 * A pessoa escolhe o mês, monta a semana (quem fica com o celular em cada
 * dia) e diz se ela se repete igual ou girando. A prévia, ao vivo, é o mês
 * como vai ser proposto: em destaque os dias que mudam em relação à escala
 * aceita, recuados os que já passaram (ficam como estão), e numa faixa quem
 * cede o dia por ausência ("Ana está de férias: Bruno fica com sex, 4 de dez").
 *
 * "Propor a escala de janeiro" grava numa edição só (estado.editar): a
 * proposta do mês inteiro (salvarProposta), com os dias calculados no
 * documento que vai ser gravado, e o modelo, quando a semana ou a repetição
 * mudou, com a âncora de ancoraDoModelo. Sem mudar a semana, o modelo gravado
 * fica, e com ele a âncora: fevereiro continua o rodízio de janeiro. Nada aqui
 * grava na escala aceita (`dias`). Substituir uma proposta que ainda espera
 * aceite pede confirmação. Quem propõe conta como tendo aceitado, e por isso
 * a tela precisa saber quem usa o aparelho: sem isso, pergunta ali mesmo.
 *
 * É um formulário: atualiza o próprio DOM a cada mudança e não é redesenhado
 * quando a escala sincroniza, para não apagar o que está sendo montado. O
 * resumo, a proposta que já espera aceite e a falha ao guardar moram numa
 * região viva só, junto do botão e no mesmo item da grade que ele (o padrão de
 * telas/ausencias.js). A prévia em si não é viva: um mês inteiro lido a cada
 * mudança de um seletor seria ruído.
 */
import { chaveDe, diaDaSemana, diasDaSemana } from '../../dominio/datas.js';
import { salvarModelo } from '../../dominio/edicao.js';
import { ajustesDe, ordemDoRodizio, pessoasAtivas } from '../../dominio/escala.js';
import { mesmoConteudo } from '../../dominio/mesclagem.js';
import { diaEncerrado } from '../../dominio/plantao.js';
import { ancoraDoModelo, propostaDoModelo, salvarProposta, situacaoDaProposta } from '../../dominio/propostas.js';
import { NOMES_DOS_DIAS, maiuscula } from '../../dominio/textos.js';
import { avisar, botao, cabecalho, campo, confirmar, estadoVazio, faixa, secao } from '../componentes.js';
import { h, preencher } from '../dom.js';
import { pessoaDoAparelho, seletorDeQuemUsa } from '../pessoa.js';
import {
  calendarioDaProposta, escalaAceitaDoMes, fazerValerNoAparelho, frasesDasSubstituicoes, legendaDoCalendario, mesDePlantao, mesSeguinte,
  nomeDoMes, partesDoMes, rotaDaProposta, tituloDaChave,
} from '../proposta.js';
import { rotaDoMes } from './mes.js';

/** Quantos meses o seletor oferece, a partir do mês de agora. */
const MESES_OFERECIDOS = 12;
const TITULO = 'Montar a escala do mês';
const FALHA_AO_GUARDAR = 'Não foi possível guardar a proposta neste aparelho. Libere espaço no navegador, ou saia do modo anônimo, e tente de novo.';

/**
 * Um modelo para começar quando não há nenhum gravado: durante a semana, um
 * dia para cada pessoa em sequência; o fim de semana inteiro com a próxima.
 * Com três pessoas: seg A, ter B, qua C, qui A, sex B, sáb e dom C.
 */
function modeloSugerido(ordem) {
  const semana = Array(7).fill(null);
  if (!ordem.length) return semana;
  [1, 2, 3, 4, 5].forEach((dia, indice) => { semana[dia] = ordem[indice % ordem.length]; });
  const fimDeSemana = ordem[5 % ordem.length];
  semana[6] = fimDeSemana;
  semana[0] = fimDeSemana;
  return semana;
}

/**
 * A edição de "Propor a escala": a proposta do mês pelo modelo e, se a semana
 * ou a repetição mudou, o modelo com a âncora nova, numa transformação só. O
 * modelo muda quando o que seria gravado (semana, repetição e a âncora de
 * ancoraDoModelo) difere do gravado; com a semana e a repetição iguais, a
 * âncora é a gravada, e nada muda.
 * @returns {object} o documento novo
 */
function proporPeloModelo(documento, mes, { semana, girar }, autor, agora, carimbo) {
  const novo = { semana, girar, ancora: ancoraDoModelo(documento, { semana, girar }, mes) };
  const gravado = documento.modelo;
  const mudou = !gravado || !mesmoConteudo({ semana: gravado.semana, girar: gravado.girar, ancora: gravado.ancora }, novo);
  const { dias } = propostaDoModelo(documento, novo, ordemDoRodizio(documento), mes, ajustesDe(documento).primeiroDia);
  return salvarProposta(mudou ? salvarModelo(documento, novo, carimbo) : documento, mes, dias, autor, agora, carimbo);
}

/**
 * @param {object} ctx
 * @param {string} [parametro] o mês da rota ("AAAA-MM"); fora dos meses oferecidos, vale o de agora
 * @returns {{titulo: string, conteudo: Node[], formulario: true}}
 */
export function telaModelo(ctx, parametro) {
  const { estado, agora } = ctx;
  const documento = estado.documento;
  const ordem = ordemDoRodizio(documento);
  const pessoas = pessoasAtivas(documento);
  const primeiro = mesDePlantao(ctx);
  const meses = Array.from({ length: MESES_OFERECIDOS }, (_, passo) => mesSeguinte(primeiro, passo));
  const inicial = meses.includes(parametro) ? parametro : primeiro;
  const voltar = { href: rotaDoMes(...partesDoMes(inicial)), rotulo: 'Mês' };
  const cabeca = cabecalho({ titulo: TITULO, voltar });

  if (!pessoas.length) {
    return {
      titulo: TITULO,
      formulario: true,
      conteudo: [cabeca, estadoVazio('Cadastre as pessoas do revezamento antes de montar a escala.',
        botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))],
    };
  }
  if (!pessoaDoAparelho(estado)) {
    return {
      titulo: TITULO,
      formulario: true,
      conteudo: [cabeca, seletorDeQuemUsa(ctx, {
        id: 'modelo-eu',
        explicacao: 'Quem monta a escala do mês conta como tendo aceitado a proposta. Diga quem usa este aparelho; dá para mudar depois em Ajustes.',
        foco: () => document.getElementById('modelo-mes'),
      })],
    };
  }

  const { primeiroDia } = ajustesDe(documento);
  const gravado = documento.modelo;
  const semanaInicial = gravado ? gravado.semana.map((id) => (id && ordem.includes(id) ? id : null)) : modeloSugerido(ordem);

  const escolhaDoMes = h('select', { name: 'mes' }, meses.map((mes) => h('option', { value: mes, selected: mes === inicial }, tituloDaChave(mes))));
  // Os sete seletores, na ordem da semana do app.
  const ordemDosDias = diasDaSemana(chaveDe(agora), primeiroDia).map(diaDaSemana);
  const seletores = new Map(ordemDosDias.map((dia) => [dia, h('select', { name: `dia-${dia}` },
    h('option', { value: '' }, 'Ninguém'),
    pessoas.map((pessoa) => h('option', { value: pessoa.id, selected: semanaInicial[dia] === pessoa.id }, pessoa.nome)),
  )]));
  const girar = h('input', { type: 'radio', name: 'repeticao', value: 'girar', checked: gravado ? gravado.girar : true });
  const igual = h('input', { type: 'radio', name: 'repeticao', value: 'igual', checked: gravado ? !gravado.girar : false });

  const previa = h('div', { class: 'previa' });
  // A região viva tem três espaços (o resumo, a proposta que já espera aceite, a falha ao guardar), que não são regiões.
  const resumo = h('p', { class: 'corpo-texto' });
  const jaEspera = h('div');
  const falha = h('div');
  const avisos = h('div', { class: 'faixa-viva', 'aria-live': 'polite' }, resumo, jaEspera, falha);
  const enviar = botao({ rotulo: 'Propor a escala', peso: 'primario', icone: 'modelo', tipo: 'submit' });
  const rotuloDoEnvio = () => `Propor a escala de ${nomeDoMes(escolhaDoMes.value)}`;

  /** O modelo como está no formulário. */
  const modeloAtual = () => ({
    semana: Array.from({ length: 7 }, (_, dia) => seletores.get(dia).value || null),
    girar: girar.checked,
  });

  /** Redesenha a prévia, o resumo e o aviso de substituição com o que está no formulário. */
  const atualizarPrevia = () => {
    const atual = estado.documento;
    const mes = escolhaDoMes.value;
    const doMes = nomeDoMes(mes);
    const { horaPassagem } = ajustesDe(atual);
    const { dias, substituicoes } = propostaDoModelo(atual, modeloAtual(), ordemDoRodizio(atual), mes, ajustesDe(atual).primeiroDia);
    const aceita = escalaAceitaDoMes(atual, mes);
    const passou = (dia) => diaEncerrado(dia, agora, horaPassagem);
    // O dia que já passou fica como está na escala aceita: é o que salvarProposta grava.
    const proposto = Object.fromEntries(Object.keys(dias).map((dia) => [dia, passou(dia) ? aceita[dia] : dias[dia]]));
    const mudam = Object.keys(proposto).filter((dia) => proposto[dia] !== aceita[dia]).length;
    const cedidos = substituicoes.filter((troca) => !passou(troca.dia));
    const calendario = calendarioDaProposta(ctx, { mes, dias: proposto, rotulo: `Prévia da escala de ${doMes}` });
    preencher(previa,
      calendario,
      legendaDoCalendario(ctx, mes, calendario, { tocavel: false }),
      cedidos.length > 0 && faixa([
        h('p', {}, 'Quem está ausente cede o dia ao próximo disponível da ordem:'),
        h('ul', { class: 'lista-simples' }, frasesDasSubstituicoes(atual, cedidos).map((frase) => h('li', { class: 'linha-bloco' }, frase))),
      ]));
    resumo.textContent = mudam === 0
      ? `Nenhum dia muda em relação à escala aceita de ${doMes}.`
      : `${mudam === 1 ? 'Muda 1 dia' : `Mudam ${mudam} dias`} em relação à escala aceita de ${doMes}.`;
    preencher(jaEspera, situacaoDaProposta(atual, mes, agora).estado === 'pendente' && faixa(
      `${maiuscula(doMes)} já tem uma proposta esperando aceite. Propor de novo põe esta no lugar dela, e quem tiver algum dia mudado precisa aceitar de novo.`, 'alerta'));
    enviar.lastChild.textContent = rotuloDoEnvio();
  };

  const formulario = h('form', { class: 'formulario', novalidate: true },
    campo({
      id: 'modelo-mes', rotulo: 'Mês', controle: escolhaDoMes,
      ajuda: 'A proposta cobre o mês inteiro e só vale quando todos com dia no mês aceitarem. Os dias que já passaram ficam como estão.',
    }),
    secao('A semana modelo',
      h('p', { class: 'apoio-texto' }, 'Quem fica com o celular em cada dia da semana. Mudando a semana ou a repetição, a primeira semana do mês fica assim; sem mudar, o rodízio continua de onde parou.'),
      h('div', { class: 'grade-semana' }, ordemDosDias.map((dia) => campo({
        id: `modelo-dia-${dia}`, rotulo: maiuscula(NOMES_DOS_DIAS[dia]), controle: seletores.get(dia),
      }))),
    ),
    h('fieldset', { class: 'campo', dataset: { campo: 'repeticao' } },
      h('legend', {}, 'Depois de cada semana'),
      h('div', { class: 'opcoes' },
        h('label', { class: 'opcao' }, girar, h('span', { class: 'opcao-texto' },
          h('span', { class: 'opcao-nome' }, 'Girar as pessoas'),
          h('span', { class: 'opcao-ajuda' }, 'Cada dia passa para a próxima pessoa da ordem do rodízio. Assim todos pegam o fim de semana.'))),
        h('label', { class: 'opcao' }, igual, h('span', { class: 'opcao-texto' },
          h('span', { class: 'opcao-nome' }, 'Repetir igual'),
          h('span', { class: 'opcao-ajuda' }, 'Toda semana fica igual ao modelo.'))),
      ),
    ),
    secao('Prévia', previa),
    // A região viva e as ações são UM item da grade: o resumo, os avisos e o botão ficam juntos.
    h('div', {}, avisos, h('div', { class: 'acoes' }, enviar, botao({ rotulo: 'Cancelar', peso: 'discreto', href: voltar.href }))),
  );

  formulario.addEventListener('change', atualizarPrevia);
  formulario.addEventListener('input', atualizarPrevia);
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    preencher(falha);
    const mes = escolhaDoMes.value;
    const doMes = nomeDoMes(mes);
    const modelo = modeloAtual();
    if (situacaoDaProposta(estado.documento, mes, new Date()).estado === 'pendente' && !(await confirmar({
      titulo: `Substituir a proposta de ${doMes}?`,
      texto: `${maiuscula(doMes)} já tem uma proposta esperando aceite. A nova fica no lugar dela, e quem tiver algum dia mudado precisa aceitar de novo.`,
      rotulo: 'Substituir a proposta',
    }))) return;
    // Quem usa o aparelho pode ter saído do revezamento enquanto a tela estava aberta.
    const autor = pessoaDoAparelho(estado);
    if (!autor) {
      preencher(falha, faixa('Quem usa este aparelho saiu do revezamento. Escolha outra pessoa em Ajustes e tente de novo.', 'perigo'));
      return;
    }
    enviar.disabled = true;
    enviar.lastChild.textContent = 'Propondo…';
    const agoraDoEnvio = new Date();
    try {
      await estado.editar((doc, carimbo) => proporPeloModelo(doc, mes, modelo, autor.id, agoraDoEnvio, carimbo));
    } catch (erro) {
      console.error(erro);
      preencher(falha, faixa(FALHA_AO_GUARDAR, 'perigo'));
      enviar.disabled = false;
      enviar.lastChild.textContent = rotuloDoEnvio();
      return;
    }
    avisar(`Proposta de ${doMes} salva. Ela vale quando todos com dia no mês aceitarem.`);
    ctx.navegar(rotaDaProposta(mes));
    await fazerValerNoAparelho(ctx, mes);
  });

  atualizarPrevia();
  return { titulo: TITULO, formulario: true, conteudo: [cabeca, formulario] };
}
