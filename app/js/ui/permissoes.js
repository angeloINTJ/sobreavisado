/**
 * permissoes.js — leitura e verificação das permissões concedidas no convite
 * (e bloqueio de rotas/ações fora do que foi liberado).
 */
import { PERMISSOES_DO_CONVITE } from '../dominio/convite.js';
import { botao, cabecalho, estadoVazio } from './componentes.js';
import { modoAdmin } from './preferencias.js';

const EXIGEM_EDICAO = new Set(['escala', 'feriados', 'pessoas', 'montar', 'convidar']);
const LIVRES_DE_EDICAO = new Set(['equipes', 'sincronia', 'widget', 'admin']);

/** Descrição de cada permissão selecionável ao gerar um convite. */
export const DESCRICAO_DAS_PERMISSOES = [
  { id: 'equipes', rotulo: 'Equipes e conexões', ajuda: 'Criar, renomear, remover e ligar equipes ao GitHub.', padrao: false },
  { id: 'escala', rotulo: 'Ajustes da escala', ajuda: 'Propor mudança da hora de passagem e mudar o começo da semana.', padrao: false },
  { id: 'feriados', rotulo: 'Feriados', ajuda: 'Ligar, desligar ou marcar feriados na escala.', padrao: false },
  { id: 'pessoas', rotulo: 'Cadastro de pessoas', ajuda: 'Cadastrar, editar, reordenar ou remover pessoas do revezamento.', padrao: false },
  { id: 'montar', rotulo: 'Montar escalas', ajuda: 'Montar, refazer e descartar propostas mensais da escala.', padrao: false },
  { id: 'sincronia', rotulo: 'Sincronia e GitHub', ajuda: 'Ver dados do repositório, trocar chave/token ou sair da escala.', padrao: false },
  { id: 'convidar', rotulo: 'Convidar colegas', ajuda: 'Gerar e compartilhar links de convite para outras pessoas.', padrao: false },
  { id: 'widget', rotulo: 'Widget na tela inicial', ajuda: 'Baixar e configurar o widget Android com a escala.', padrao: true },
  { id: 'admin', rotulo: 'Modo administrador', ajuda: 'Ativar modo administrador para editar qualquer dia e histórico.', padrao: false },
];

/** Verdadeiro se a equipe permite a permissão informada (null = irrestrito). */
export function temPermissao(ctx, permissao, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return true;
  const lista = ctx.equipes?.permissoes?.(equipeId) ?? null;
  if (lista === null) return true;
  return lista.includes(permissao);
}

/** Verdadeiro se este convite autoriza o uso do modo administrador na equipe. */
export function podeUsarAdmin(ctx, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return true;
  return temPermissao(ctx, 'admin', equipeId);
}

/** Lista de permissões que este aparelho pode conceder em convites da equipe. */
export function permissoesQuePodeConceder(ctx, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return [...PERMISSOES_DO_CONVITE];
  if (!podeVer(ctx, 'convidar', equipeId)) return [];
  const proprias = ctx.equipes?.permissoes?.(equipeId) ?? null;
  if (proprias === null) return [...PERMISSOES_DO_CONVITE];
  return PERMISSOES_DO_CONVITE.filter((id) => proprias.includes(id));
}

/** Verdadeiro se este aparelho tem acesso irrestrito/completo na equipe. */
export function temAcessoTotalNaEquipe(ctx, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return true;
  if (ctx.equipes?.ehSomenteLeitura?.(equipeId)) return false;
  const proprias = ctx.equipes?.permissoes?.(equipeId) ?? null;
  return proprias === null || PERMISSOES_DO_CONVITE.every((id) => proprias.includes(id));
}

/** Verdadeiro se este aparelho pode gerar convite de Super administrador. */
export function podeCriarSuperAdmin(ctx) {
  return Boolean(podeVer(ctx, 'convidar') && temAcessoTotalNaEquipe(ctx, ctx.equipes?.ativa.id));
}

/** Equipes extras conectadas em que este aparelho tem acesso total para elevar no Super admin. */
export function equipesParaSuperAdmin(ctx) {
  const ativaId = ctx.equipes?.ativa.id;
  return (ctx.equipes?.todas ?? [])
    .filter((entrada) => entrada.id !== ativaId && entrada.estado.ligada && temAcessoTotalNaEquipe(ctx, entrada.id));
}

/**
 * Lista todas as funcionalidades do app na equipe, marcando apenas as que estão
 * habilitadas neste aparelho.
 */
export function listarPermissoesDaEquipe(ctx, equipeId = ctx.equipes?.ativa.id) {
  return [
    {
      id: 'ver_agora',
      rotulo: 'Ver quem está de sobreaviso e a semana',
      ajuda: 'Consultar a pessoa atual, detalhes do plantão e as semanas das equipes.',
      habilitada: true,
    },
    {
      id: 'ver_escala',
      rotulo: 'Consultar mês, pessoas e ausências',
      ajuda: 'Abrir o calendário mensal, a lista de pessoas e as ausências.',
      habilitada: true,
    },
    {
      id: 'escolher_usuario',
      rotulo: 'Escolher quem usa este aparelho',
      ajuda: 'Selecionar ou trocar a própria identidade na equipe.',
      habilitada: podeEscolherUsuario(ctx, equipeId),
    },
    {
      id: 'trocas',
      rotulo: 'Trocar e passar dias de sobreaviso',
      ajuda: 'Criar, aceitar ou recusar pedidos de troca e passagem de dias.',
      habilitada: podeEditarEquipe(ctx, equipeId),
    },
    {
      id: 'ausencias',
      rotulo: 'Marcar ausências e férias',
      ajuda: 'Registrar e editar períodos de férias ou indisponibilidade.',
      habilitada: podeEditarEquipe(ctx, equipeId),
    },
    {
      id: 'aceitar_propostas',
      rotulo: 'Aceitar propostas de escala e horário',
      ajuda: 'Aprovar propostas mensais da escala e mudanças na hora da passagem.',
      habilitada: podeEditarEquipe(ctx, equipeId),
    },
    ...DESCRICAO_DAS_PERMISSOES.map((perm) => ({
      id: perm.id,
      rotulo: perm.rotulo,
      ajuda: perm.ajuda,
      habilitada: podeVer(ctx, perm.id, equipeId),
    })),
  ];
}

/** Verdadeiro quando o modo administrador está ligado E permitido pelo convite. */
export function adminAtivo(ctx, equipeId = ctx.equipes?.ativa.id) {
  return Boolean(modoAdmin() && podeUsarAdmin(ctx, equipeId));
}

/** Verdadeiro se o aparelho pode editar a equipe (admin autorizado sempre pode). */
export function podeEditarEquipe(ctx, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return true;
  return Boolean(adminAtivo(ctx, equipeId) || !ctx.equipes?.ehSomenteLeitura?.(equipeId));
}

/** Verdadeiro se o aparelho pode escolher/trocar quem usa o aparelho nesta equipe. */
export function podeEscolherUsuario(ctx, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return true;
  if (adminAtivo(ctx, equipeId)) return true;
  if (!podeEditarEquipe(ctx, equipeId)) return false;
  return !ctx.estado?.aparelho?.euTravado;
}

/**
 * Verdadeiro se a funcionalidade/categoria deve ficar visível e acessível na UI.
 */
export function podeVer(ctx, permissao, equipeId = ctx.equipes?.ativa.id) {
  if (!permissao) return true;
  if (adminAtivo(ctx, equipeId)) return true;
  if (EXIGEM_EDICAO.has(permissao)) {
    return Boolean(podeEditarEquipe(ctx, equipeId) && temPermissao(ctx, permissao, equipeId));
  }
  if (LIVRES_DE_EDICAO.has(permissao)) {
    return temPermissao(ctx, permissao, equipeId);
  }
  return false;
}

/** Tela de bloqueio exibida quando alguém abre direto uma rota fora do convite. */
export function acessoIndisponivel(titulo, voltar = { href: '#/', rotulo: 'Agora' }) {
  return {
    titulo,
    conteudo: [
      cabecalho({ titulo, voltar }),
      estadoVazio('Este ajuste não está disponível neste convite.',
        botao({ rotulo: 'Voltar para Agora', href: '#/' })),
    ],
  };
}
