/**
 * permissoes.js — leitura e verificação das permissões concedidas no convite
 * (e bloqueio de rotas/ações fora do que foi liberado).
 *
 * As permissões de cada equipe são as que valem nela (equipes.js): as do
 * registro de acesso da escala, quando quem convidou as mudou depois de emitir
 * o convite, ou as guardadas na entrada. A Escala livre (`livre`) dá também
 * Montar escalas: quem publica o mês sem aceite monta o mês.
 */
import { acessoDaLicenca, permissoesDoPrincipal } from '../dominio/acessos.js';
import { PERMISSOES_DO_CONVITE } from '../dominio/convite.js';
import { ehPrincipalDaLicenca, identidadeDaLicenca } from '../dominio/identidades.js';
import { listarNomes } from '../dominio/textos.js';
import { botao, cabecalho, estadoVazio } from './componentes.js';
import { modoAdmin } from './preferencias.js';

const EXIGEM_EDICAO = new Set(['escala', 'feriados', 'pessoas', 'montar', 'livre', 'convidar']);
const LIVRES_DE_EDICAO = new Set(['equipes', 'sincronia', 'widget', 'admin']);

/**
 * Diz se a permissão só vale onde o aparelho edita a escala (podeVer): numa
 * equipe só de consulta ela não serve, a não ser pelo Modo administrador, que
 * libera tudo sozinho.
 */
export function exigeEdicao(permissao) {
  return EXIGEM_EDICAO.has(permissao);
}

/** Descrição de cada permissão selecionável ao gerar um convite. */
export const DESCRICAO_DAS_PERMISSOES = [
  { id: 'equipes', rotulo: 'Equipes e conexões', ajuda: 'Criar, renomear, remover e ligar equipes ao GitHub.', padrao: false },
  { id: 'escala', rotulo: 'Ajustes da escala', ajuda: 'Propor mudança da hora de passagem e mudar o começo da semana.', padrao: false },
  { id: 'feriados', rotulo: 'Feriados', ajuda: 'Ligar, desligar ou marcar feriados na escala.', padrao: false },
  { id: 'pessoas', rotulo: 'Cadastro de pessoas', ajuda: 'Cadastrar, editar, reordenar ou remover pessoas do revezamento.', padrao: false },
  { id: 'montar', rotulo: 'Montar escalas', ajuda: 'Montar, refazer e descartar propostas mensais da escala.', padrao: false },
  { id: 'livre', rotulo: 'Escala livre', ajuda: 'Publicar a escala do mês e mudar dias que ainda não passaram, sem o aceite dos colegas.', padrao: false },
  { id: 'sincronia', rotulo: 'Sincronia e GitHub', ajuda: 'Ver dados do repositório, trocar chave/token ou sair da escala.', padrao: false },
  { id: 'convidar', rotulo: 'Convidar colegas', ajuda: 'Gerar e compartilhar links de convite para outras pessoas.', padrao: false },
  { id: 'widget', rotulo: 'Widget na tela inicial', ajuda: 'Baixar e configurar o widget Android com a escala.', padrao: true },
  { id: 'admin', rotulo: 'Modo administrador', ajuda: 'Ativar modo administrador para editar qualquer dia e histórico.', padrao: false },
];

/** Verdadeiro se a equipe permite a permissão informada (null = irrestrito). A Escala livre dá Montar escalas. */
export function temPermissao(ctx, permissao, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return true;
  const lista = ctx.equipes?.permissoes?.(equipeId) ?? null;
  if (lista === null) return true;
  return lista.includes(permissao) || (permissao === 'montar' && lista.includes('livre'));
}

/** Verdadeiro se este convite autoriza o uso do modo administrador na equipe. */
export function podeUsarAdmin(ctx, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return true;
  return temPermissao(ctx, 'admin', equipeId);
}

/**
 * Lista de permissões que este aparelho pode conceder em convites da equipe:
 * as que ele tem, e Montar escalas quando tem a Escala livre, que a dá
 * (temPermissao). Ninguém concede o que não tem.
 */
export function permissoesQuePodeConceder(ctx, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return [...PERMISSOES_DO_CONVITE];
  if (!podeVer(ctx, 'convidar', equipeId)) return [];
  const proprias = ctx.equipes?.permissoes?.(equipeId) ?? null;
  if (proprias === null) return [...PERMISSOES_DO_CONVITE];
  return PERMISSOES_DO_CONVITE.filter((id) => proprias.includes(id) || (id === 'montar' && proprias.includes('livre')));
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

/**
 * Verdadeiro se alguma equipe do aparelho permite o modo administrador: o
 * Super administrador, a equipe sem convite (a que o próprio aparelho criou) e
 * a que tem `admin` no acesso que vale. Sem nenhuma, app.js desliga a
 * preferência, para o modo não voltar calado se a permissão voltar.
 */
export function adminPermitidoEmAlguma(ctx) {
  if (ctx.equipes?.ehSuperAdmin) return true;
  return (ctx.equipes?.todas ?? []).some((entrada) => entrada.permissoes === null || entrada.permissoes?.includes('admin'));
}

const ROTULO = new Map(DESCRICAO_DAS_PERMISSOES.map((perm) => [perm.id, perm.rotulo]));
const rotulos = (ids) => listarNomes(ids.map((id) => ROTULO.get(id) ?? id));

const SEM_CONVIDAR = 'Este aparelho não pode convidar nesta equipe, e por isso não muda o acesso dos convites dela.';

/**
 * Por que este aparelho não pode dar um acesso numa equipe, numa frase para a
 * tela; null quando pode. Ninguém concede o que não tem: quem dá precisa de
 * Convidar colegas na equipe, e o acesso cabe nas permissões que ele concede lá
 * (permissoesQuePodeConceder). É a conferência do convite que se emite agora
 * (telas/conexao.js grava o acesso de uma equipe extra), e a parte do acesso
 * novo de podeEditarAcesso.
 * @param {object} ctx
 * @param {string} equipeId
 * @param {{somenteLeitura: boolean, perms: string[]}} novo
 * @returns {string|null}
 */
export function podeDarAcesso(ctx, equipeId, novo) {
  if (!podeVer(ctx, 'convidar', equipeId)) return SEM_CONVIDAR;
  const teto = new Set(permissoesQuePodeConceder(ctx, equipeId));
  const novas = novo.perms.filter((perm) => !teto.has(perm));
  if (novas.length > 0) return `Você não pode conceder ${rotulos(novas)}.`;
  return null;
}

/**
 * Por que este aparelho não pode mudar o acesso de um convite emitido numa
 * equipe (dominio/acessos.js), numa frase para a tela; null quando pode.
 * Ninguém concede o que não tem: quem muda precisa de Convidar colegas na
 * equipe, e o acesso de agora e o novo (`novo`, quando a tela já o tem) cabem
 * nas permissões que ele concede (permissoesQuePodeConceder). O convite do
 * próprio aparelho não se muda daqui, e o de Super administrador e o revogado
 * só se revogam. O acesso de agora é o de dominio/acessos.js (acessoDaLicenca:
 * o registrado; sem registro, o que o link deu, com o Modo administrador que a
 * equipe extra leva do principal); sem as permissões registradas (o convite de
 * antes da 0.5.4), só quem concede tudo o muda.
 * @param {object} ctx
 * @param {string} equipeId
 * @param {string} conviteId
 * @param {{somenteLeitura: boolean, perms: string[]}|null} [novo]
 * @returns {string|null}
 */
export function podeEditarAcesso(ctx, equipeId, conviteId, novo = null) {
  if (!podeVer(ctx, 'convidar', equipeId)) return SEM_CONVIDAR;
  const entrada = ctx.equipes?.porId?.(equipeId);
  const documento = entrada?.estado?.documento;
  const convite = documento?.convites && Object.hasOwn(documento.convites, conviteId) ? documento.convites[conviteId] : null;
  if (!convite) return 'Este convite não está nesta equipe.';
  if (conviteId === (entrada.conviteId ?? entrada.estado?.conexao?.conviteId)) {
    return 'Este é o convite deste aparelho. Para mudar o seu acesso, peça a quem convidou você.';
  }
  if (convite.superAdmin) return 'O acesso de Super administrador não muda. Para mudar, revogue este convite e mande outro.';
  if (convite.revogado) return 'Este convite foi revogado. Para dar acesso de novo, mande outro convite.';
  const teto = new Set(permissoesQuePodeConceder(ctx, equipeId));
  const documentos = (ctx.equipes?.todas ?? []).map((item) => item.estado?.documento);
  const atual = acessoDaLicenca(documento, conviteId, permissoesDoPrincipal(documentos, conviteId)).perms;
  if (atual === null) {
    if (PERMISSOES_DO_CONVITE.every((perm) => teto.has(perm))) return null;
    return 'Este convite tem permissões que não foram registradas. Só quem tem acesso total na equipe muda o acesso dele.';
  }
  const alemDoTeto = atual.filter((perm) => !teto.has(perm));
  if (alemDoTeto.length > 0) return `Este convite tem ${rotulos(alemDoTeto)}, que você não pode conceder.`;
  return novo ? podeDarAcesso(ctx, equipeId, novo) : null;
}

/**
 * A conferência de antes de GRAVAR um acesso (dominio/acessos.js, definirAcesso):
 * a de podeEditarAcesso, com o acesso novo obrigatório, para o teto dele nunca
 * ficar de fora. A tela que só pergunta se mostra o editor usa podeEditarAcesso.
 * @param {object} ctx
 * @param {string} equipeId
 * @param {string} conviteId
 * @param {{somenteLeitura: boolean, perms: string[]}} novo
 * @returns {string|null}
 * @throws {TypeError} sem o acesso novo
 */
export function podeGravarAcesso(ctx, equipeId, conviteId, novo) {
  if (!novo || typeof novo.somenteLeitura !== 'boolean' || !Array.isArray(novo.perms)) {
    throw new TypeError('Para gravar um acesso, diga qual é o acesso novo.');
  }
  return podeEditarAcesso(ctx, equipeId, conviteId, novo);
}

/**
 * Por que este aparelho não pode mudar quem usa o aparelho de um convite
 * emitido (dominio/identidades.js), numa frase para a tela; null quando pode.
 * A pessoa muda na escala principal da licença, onde ela existe, e com as
 * mesmas recusas do acesso (podeEditarAcesso): quem não concede o que o
 * convite tem não troca a pessoa dele, porque daria esse acesso a outra pessoa.
 * @param {object} ctx
 * @param {string} equipeId
 * @param {string} conviteId
 * @returns {string|null}
 */
export function podeEditarPessoa(ctx, equipeId, conviteId) {
  const documento = ctx.equipes?.porId?.(equipeId)?.estado?.documento;
  const convite = documento?.convites && Object.hasOwn(documento.convites, conviteId) ? documento.convites[conviteId] : null;
  if (convite && !convite.superAdmin && !ehPrincipalDaLicenca(documento, conviteId)) {
    return 'A pessoa deste convite muda na equipe em que ele foi emitido.';
  }
  return podeEditarAcesso(ctx, equipeId, conviteId);
}

/**
 * A conferência de antes de GRAVAR quem usa o aparelho de um convite
 * (definirIdentidade): a de podeEditarPessoa, e a pessoa nova na escala.
 * @param {object} ctx
 * @param {string} equipeId
 * @param {string} conviteId
 * @param {{pessoa: string|null, ninguem: boolean}} nova
 * @returns {string|null}
 * @throws {TypeError} sem a identidade nova
 */
export function podeGravarPessoa(ctx, equipeId, conviteId, nova) {
  if (!nova || typeof nova.ninguem !== 'boolean' || (nova.pessoa !== null && typeof nova.pessoa !== 'string')) {
    throw new TypeError('Para gravar quem usa o aparelho do convite, diga quem é.');
  }
  const motivo = podeEditarPessoa(ctx, equipeId, conviteId);
  if (motivo || nova.pessoa === null) return motivo;
  const pessoas = ctx.equipes?.porId?.(equipeId)?.estado?.documento?.pessoas ?? {};
  const ativa = Object.hasOwn(pessoas, nova.pessoa) && !pessoas[nova.pessoa].removida;
  return ativa ? null : 'Esta pessoa saiu da escala. Escolha outra.';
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

/**
 * Verdadeiro se o aparelho pode escolher/trocar quem usa o aparelho nesta
 * equipe. A trava do convite (uma pessoa, ou "Ninguém em especial") só muda
 * pelo convite: o modo administrador não a solta (decisão do dono do projeto,
 * 2026-12-10; dominio/identidades.js). A trava é a da equipe perguntada; sem
 * ela no contexto (os testes), vale a do estado do contexto.
 */
export function podeEscolherUsuario(ctx, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return true;
  const aparelho = ctx.equipes?.porId?.(equipeId)?.estado?.aparelho ?? ctx.estado?.aparelho;
  if (aparelho?.euTravado) return false;
  if (adminAtivo(ctx, equipeId)) return true;
  return podeEditarEquipe(ctx, equipeId);
}

/**
 * Como quem usa o aparelho está travado numa equipe, para a tela dizer por
 * quê (dominio/identidades.js; equipes.js, QUEM USA O APARELHO):
 *   null        sem trava, ou o Super administrador, que não fica preso;
 *   'pessoa'    numa pessoa da escala, a do convite;
 *   'ninguem'   sem pessoa, porque o convite é "Ninguém em especial";
 *   'consulta'  sem pessoa, porque nesta equipe o convite é só de consulta;
 *   'fora'      sem pessoa, porque a do convite não está nesta escala.
 * O convite se lê como a regra do aparelho o lê: da escala principal da
 * licença neste aparelho; sem ela, do registro do convite na própria equipe.
 * @param {object} ctx
 * @param {string} [equipeId]
 * @returns {null|'pessoa'|'ninguem'|'consulta'|'fora'}
 */
export function travaDeQuemUsa(ctx, equipeId = ctx.equipes?.ativa.id) {
  if (ctx.equipes?.ehSuperAdmin) return null;
  const entrada = ctx.equipes?.porId?.(equipeId) ?? null;
  const estado = entrada?.estado ?? ctx.estado;
  const aparelho = estado?.aparelho;
  if (!aparelho?.euTravado) return null;
  if (aparelho.eu !== null) return 'pessoa';
  // Como a regra do aparelho a lê (equipes.js): a licença é a do convite na conexão.
  const licencaDe = (item) => item?.estado?.conexao?.conviteId ?? null;
  const conviteId = estado.conexao?.conviteId ?? null;
  const principal = conviteId ? (ctx.equipes?.todas ?? []).find((item) => licencaDe(item) === conviteId
    && item.estado?.ligada && ehPrincipalDaLicenca(item.estado.documento, conviteId)) ?? null : null;
  const identidade = principal ? identidadeDaLicenca(principal.estado.documento, conviteId) : null;
  const convites = estado.documento?.convites ?? {};
  const proprio = conviteId && Object.hasOwn(convites, conviteId) ? convites[conviteId] : null;
  if (identidade ? identidade.ninguem : proprio?.ninguem === true) return 'ninguem';
  if (identidade?.pessoa) return 'fora';
  return ctx.equipes?.ehSomenteLeitura?.(equipeId) ? 'consulta' : 'fora';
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
