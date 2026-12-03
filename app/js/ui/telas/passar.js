/**
 * passar.js — passar os dias de uma pessoa para outra num período: férias,
 * folga, cobertura. É a troca do mês inteiro de uma vez, que dia a dia daria
 * muitos toques.
 *
 * A prévia diz quantos dias passam antes do toque, e o botão diz o número.
 * Formulário: não é redesenhado quando a escala sincroniza.
 */
import { chaveDe, ehChave, somarDias } from '../../dominio/datas.js';
import { passarDias } from '../../dominio/edicao.js';
import { nomeDe, pessoasAtivas } from '../../dominio/escala.js';
import { intervaloDeDias, primeiroNome } from '../../dominio/textos.js';
import { avisar, botao, cabecalho, campo, estadoVazio, mostrarErros } from '../componentes.js';
import { h, preencher } from '../dom.js';

/**
 * @param {object} ctx
 * @returns {{titulo: string, conteudo: Node[], formulario: true}}
 */
export function telaPassar(ctx) {
  const { estado, agora } = ctx;
  const titulo = 'Passar dias para outra pessoa';
  const cabeca = cabecalho({ titulo, voltar: { href: '#/mes', rotulo: 'Mês' } });
  const pessoas = pessoasAtivas(estado.documento);
  if (pessoas.length < 1) {
    return { titulo, formulario: true, conteudo: [cabeca, estadoVazio('Cadastre as pessoas do revezamento primeiro.',
      botao({ rotulo: 'Cadastrar pessoa', peso: 'primario', icone: 'mais', href: '#/pessoas/nova' }))] };
  }

  const opcoes = (comNinguem) => [
    ...pessoas.map((pessoa) => h('option', { value: pessoa.id }, pessoa.nome)),
    comNinguem && h('option', { value: '' }, 'Ninguém'),
  ];
  const de = h('select', { name: 'de' }, opcoes(false));
  const para = h('select', { name: 'para' }, opcoes(true));
  if (pessoas[1]) para.value = pessoas[1].id;
  const hoje = chaveDe(agora);
  const inicio = h('input', { type: 'date', name: 'inicio', value: hoje });
  const fim = h('input', { type: 'date', name: 'fim', value: somarDias(hoje, 6) });
  const previa = h('p', { class: 'corpo-texto', 'aria-live': 'polite' });
  const enviar = botao({ rotulo: 'Passar os dias', peso: 'primario', icone: 'trocar', tipo: 'submit' });

  const erros = () => {
    const achados = {};
    if (!ehChave(inicio.value)) achados.inicio = 'Escolha o primeiro dia.';
    if (!ehChave(fim.value)) achados.fim = 'Escolha o último dia.';
    else if (ehChave(inicio.value) && fim.value < inicio.value) achados.fim = 'O último dia vem antes do primeiro. Escolha um dia depois dele.';
    if (de.value === para.value) achados.para = 'Escolha outra pessoa para receber os dias.';
    return achados;
  };

  const simular = () => passarDias(estado.documento, de.value, para.value || null, inicio.value, fim.value, { t: 0, por: '' }).quantos;

  const atualizar = () => {
    if (Object.keys(erros()).length) {
      preencher(previa, 'Escolha duas pessoas diferentes e um período válido para ver quantos dias passam.');
      enviar.disabled = true;
      return;
    }
    const quantos = simular();
    const quem = nomeDe(estado.documento, de.value);
    preencher(previa, quantos === 0
      ? `${quem} não tem dia de ${intervaloDeDias(inicio.value, fim.value)}.`
      : `${quantos === 1 ? 'Passa 1 dia' : `Passam ${quantos} dias`} de ${primeiroNome(quem)} para ${para.value ? primeiroNome(nomeDe(estado.documento, para.value)) : 'ninguém'}.`);
    enviar.disabled = quantos === 0;
    enviar.lastChild.textContent = quantos === 1 ? 'Passar 1 dia' : `Passar ${quantos} dias`;
  };

  const formulario = h('form', { class: 'formulario', novalidate: true },
    h('p', { class: 'apoio-texto' }, 'Para férias, folga ou cobertura: os dias de uma pessoa no período vão para outra. Os outros dias não mudam.'),
    campo({ id: 'passar-de', rotulo: 'Dias de', controle: de }),
    campo({ id: 'passar-para', rotulo: 'Passam para', controle: para }),
    h('div', { class: 'grade-periodo' },
      campo({ id: 'passar-inicio', rotulo: 'Primeiro dia', controle: inicio }),
      campo({ id: 'passar-fim', rotulo: 'Último dia', controle: fim }),
    ),
    previa,
    h('div', { class: 'acoes' }, enviar, botao({ rotulo: 'Cancelar', peso: 'discreto', href: '#/mes' })),
  );
  formulario.addEventListener('input', atualizar);
  formulario.addEventListener('change', atualizar);
  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (mostrarErros(formulario, erros())) return;
    const [quem, novo, primeiro, ultimo] = [de.value, para.value || null, inicio.value, fim.value];
    let quantos = 0;
    await estado.editar((doc, carimbo) => {
      const resultado = passarDias(doc, quem, novo, primeiro, ultimo, carimbo);
      quantos = resultado.quantos;
      return resultado.documento;
    });
    avisar(quantos === 1 ? '1 dia passado.' : `${quantos} dias passados.`);
    ctx.navegar(`#/mes/${primeiro.slice(0, 7)}`);
  });

  atualizar();
  return { titulo, formulario: true, conteudo: [cabeca, formulario] };
}
