/**
 * acesso.js — o acesso de uma licença (um convite emitido) em cada equipe
 * deste aparelho, para o formulário do convite, o painel de convites emitidos e
 * a folha "Mudar acesso" (telas/conexao.js). Só lê e calcula: quem grava é a
 * tela, com registrarConvite e definirAcesso, depois de conferir com
 * podeDarAcesso ou podeGravarAcesso (permissoes.js).
 *
 * O acesso de agora de uma licença numa equipe é o de dominio/acessos.js
 * (acessoDaLicenca): o registrado; sem registro, o que o link deu.
 *
 * A EMISSÃO NUMA EQUIPE EXTRA
 * ---------------------------
 * O link não diz o acesso de cada equipe extra: quem entra por ele fica só com
 * consulta nela e com o Modo administrador do principal (equipes.js). O
 * formulário deixa escolher, por equipe extra, só consulta, participar ou
 * participar com a Escala livre, e a escolha vai num registro de acesso na
 * escala de lá, que manda sobre o que o link deu (emissaoNaExtra). Ele só é
 * gravado quando a escolha difere do que o link dá, e só onde este aparelho
 * convida; o registro do convite na extra guarda sempre o que o link deu.
 *
 * Quem convida sem poder conceder o Modo administrador numa equipe extra não a
 * põe num convite com ele (opcoesDaExtra): o link o leva a ela, e o registro
 * de acesso que o tiraria só chega depois do link, se a sincronia de quem
 * convidou der certo.
 */
import { MARCA_DA_EXTRA, acessoDaLicenca, permissoesDaExtra, permissoesDoPrincipal } from '../dominio/acessos.js';
import { PERMISSOES_DO_CONVITE } from '../dominio/convite.js';
import { listarNomes, maiuscula } from '../dominio/textos.js';
import {
  DESCRICAO_DAS_PERMISSOES, exigeEdicao, permissoesQuePodeConceder, podeDarAcesso, podeEditarAcesso, podeVer,
} from './permissoes.js';

const ROTULO = new Map(DESCRICAO_DAS_PERMISSOES.map((perm) => [perm.id, perm.rotulo]));

const FORA_PELO_ADMIN = 'Com o Modo administrador marcado, esta equipe fica de fora: o convite o levaria a ela, e este aparelho não pode concedê-lo lá. Para incluí-la, desmarque o Modo administrador.';
const SO_CONSULTA = 'Este aparelho não convida nesta equipe: nela, o convite dá só consulta.';
const SEM_LIVRE = 'Este aparelho não tem a Escala livre nesta equipe para conceder.';

/**
 * As equipes deste aparelho, ligadas ao GitHub, em que a licença está, na ordem
 * da lista de equipes: o acesso de agora, por que este aparelho não pode mudá-lo
 * (null quando pode) e as permissões que ele concede lá.
 * @param {object} ctx
 * @param {string} conviteId
 * @returns {Array<{id: string, nome: string, acesso: object, motivo: string|null, concediveis: string[]}>}
 */
export function equipesDaLicenca(ctx, conviteId) {
  const ligadas = (ctx.equipes?.todas ?? []).filter((entrada) => entrada.estado?.ligada);
  const doPrincipal = permissoesDoPrincipal(ligadas.map((entrada) => entrada.estado.documento), conviteId);
  return ligadas
    .map((entrada) => ({ entrada, acesso: acessoDaLicenca(entrada.estado.documento, conviteId, doPrincipal) }))
    .filter(({ acesso }) => acesso)
    .map(({ entrada, acesso }) => ({
      id: entrada.id,
      nome: entrada.nome,
      acesso,
      motivo: podeEditarAcesso(ctx, entrada.id, conviteId),
      concediveis: permissoesQuePodeConceder(ctx, entrada.id),
    }));
}

/** Diz se duas listas de permissões têm as mesmas, em qualquer ordem. */
function mesmasPermissoes(a, b) {
  return [...new Set(a)].sort().join() === [...new Set(b)].sort().join();
}

/**
 * Diz se dois acessos são o mesmo: só consulta ou não, e as mesmas permissões,
 * em qualquer ordem; as não registradas (null) só são iguais a outras não
 * registradas. Serve à folha "Mudar acesso" para saber se o acesso de agora
 * mudou noutro aparelho desde que ela abriu.
 * @param {{somenteLeitura: boolean, perms: string[]|null}} a
 * @param {{somenteLeitura: boolean, perms: string[]|null}} b
 * @returns {boolean}
 */
export function mesmoAcesso(a, b) {
  if (a.somenteLeitura !== b.somenteLeitura) return false;
  if (a.perms === null || b.perms === null) return a.perms === b.perms;
  return mesmasPermissoes(a.perms, b.perms);
}

/**
 * As equipes em que o acesso escolhido difere do de agora: só elas são
 * gravadas. O acesso sem permissões registradas (convite de antes da 0.5.4)
 * muda com qualquer escolha, porque passa a ser explícito.
 * @param {Array<{id: string, acesso: {somenteLeitura: boolean, perms: string[]|null}}>} equipes as de equipesDaLicenca
 * @param {Record<string, {somenteLeitura: boolean, perms: string[]}>} escolhas equipe -> o acesso escolhido
 * @returns {Array<{equipeId: string, acesso: {somenteLeitura: boolean, perms: string[]}}>}
 */
export function mudancasDaLicenca(equipes, escolhas) {
  return equipes
    .filter(({ id, acesso }) => {
      if (!Object.hasOwn(escolhas, id)) return false;
      const escolha = escolhas[id];
      return acesso.perms === null || acesso.somenteLeitura !== escolha.somenteLeitura || !mesmasPermissoes(acesso.perms, escolha.perms);
    })
    .map(({ id }) => ({ equipeId: id, acesso: { somenteLeitura: escolhas[id].somenteLeitura, perms: [...escolhas[id].perms] } }));
}

/**
 * O acesso de uma equipe extra escolhido no formulário do convite: 'nenhum'
 * (fora do convite), 'consulta', 'participa' ou 'livre' (participa com a
 * Escala livre). O Modo administrador do convite principal vale também na
 * extra, como na entrada (equipes.js), se este aparelho pode concedê-lo lá; a
 * Escala livre, só se pode concedê-la lá.
 * @param {'nenhum'|'consulta'|'participa'|'livre'} escolha
 * @param {string[]} permsDoPrincipal as permissões marcadas para a equipe principal
 * @param {string[]} concediveis o que este aparelho concede na equipe extra (permissoesQuePodeConceder)
 * @returns {{somenteLeitura: boolean, perms: string[]}|null} null fora do convite
 */
export function acessoDaEquipeExtra(escolha, permsDoPrincipal, concediveis) {
  if (!['consulta', 'participa', 'livre'].includes(escolha)) return null;
  const perms = [];
  if (escolha === 'livre' && concediveis.includes('livre')) perms.push('livre');
  if (permsDoPrincipal.includes('admin') && concediveis.includes('admin')) perms.push('admin');
  return { somenteLeitura: escolha === 'consulta', perms };
}

/**
 * O que a emissão do convite grava numa equipe extra (veja A EMISSÃO NUMA
 * EQUIPE EXTRA): as permissões do registro do convite, que são as que o link dá
 * lá, e o registro de acesso, quando a escolha difere disso e este aparelho
 * pode dá-la (podeDarAcesso); sem poder, vale o que o link dá.
 * @param {object} ctx
 * @param {string} equipeId a equipe extra
 * @param {'consulta'|'participa'|'livre'} escolha
 * @param {string[]} permsDoPrincipal as permissões marcadas para a equipe principal
 * @returns {{perms: string[], acesso: {somenteLeitura: boolean, perms: string[]}|null}}
 */
export function emissaoNaExtra(ctx, equipeId, escolha, permsDoPrincipal) {
  const doLink = { somenteLeitura: true, perms: permissoesDaExtra(permsDoPrincipal) ?? [] };
  const escolhido = acessoDaEquipeExtra(escolha, permsDoPrincipal, permissoesQuePodeConceder(ctx, equipeId)) ?? doLink;
  const muda = mudancasDaLicenca([{ id: equipeId, acesso: doLink }], { [equipeId]: escolhido }).length > 0;
  return { perms: doLink.perms, acesso: muda && podeDarAcesso(ctx, equipeId, escolhido) === null ? escolhido : null };
}

/**
 * Por que o formulário do convite não oferece, numa equipe extra, a própria
 * equipe (`fora`), o Participa (`participa`) ou a Escala livre (`livre`); null
 * em cada uma que oferece. A equipe fica de fora quando o link levaria a ela o
 * Modo administrador que este aparelho não concede lá (veja A EMISSÃO NUMA
 * EQUIPE EXTRA): conta o link, e não o registro de acesso, que chega depois.
 * @param {object} ctx
 * @param {string} equipeId a equipe extra
 * @param {string[]} permsDoPrincipal as permissões marcadas para a equipe principal
 * @returns {{fora: string|null, participa: string|null, livre: string|null}}
 */
export function opcoesDaExtra(ctx, equipeId, permsDoPrincipal) {
  const convida = podeVer(ctx, 'convidar', equipeId);
  const concediveis = permissoesQuePodeConceder(ctx, equipeId);
  const levaAdmin = (permissoesDaExtra(permsDoPrincipal) ?? []).includes('admin');
  return {
    fora: levaAdmin && !concediveis.includes('admin') ? FORA_PELO_ADMIN : null,
    participa: convida ? null : SO_CONSULTA,
    livre: convida ? (concediveis.includes('livre') ? null : SEM_LIVRE) : SO_CONSULTA,
  };
}

/**
 * O acesso escolhido na folha "Mudar acesso" para uma equipe: só consulta ou
 * participa, e as permissões marcadas, na ordem de PERMISSOES_DO_CONVITE. Na
 * consulta saem as que só valem onde se edita (exigeEdicao), e nunca entra o
 * que este aparelho não concede.
 * @param {'consulta'|'participa'} modo
 * @param {string[]} marcadas
 * @param {string[]} concediveis
 * @returns {{somenteLeitura: boolean, perms: string[]}}
 */
export function acessoEscolhido(modo, marcadas, concediveis) {
  const somenteLeitura = modo === 'consulta';
  return {
    somenteLeitura,
    perms: PERMISSOES_DO_CONVITE.filter((perm) => marcadas.includes(perm) && concediveis.includes(perm) && !(somenteLeitura && exigeEdicao(perm))),
  };
}

/**
 * O acesso numa equipe, em palavras: "participa, com Escala livre", "só consulta".
 * @param {{somenteLeitura: boolean, perms: string[]|null}} acesso
 * @returns {string}
 */
export function fraseDoAcesso({ somenteLeitura, perms }) {
  if (perms === null) return 'permissões não registradas (convite anterior)';
  const com = perms.length > 0 ? `, com ${listarNomes(perms.map((id) => ROTULO.get(id) ?? id))}` : '';
  if (somenteLeitura) return `só consulta${com}`;
  return com ? `participa${com}` : 'participa, sem permissões a mais';
}

/**
 * A linha do convite emitido que diz o acesso dele: numa equipe só, "Participa,
 * com Montar escalas e Escala livre"; em várias, "Eletrônica: participa, com
 * Escala livre · Predial: só consulta". Com o registro do convite (`convite`),
 * entram também as equipes extras dele em que este aparelho não o registrou
 * (porque não editava nelas): pelo nome, quando é o de uma equipe daqui, com o
 * que o link deu lá.
 * @param {object} ctx
 * @param {string} conviteId
 * @param {{equipesExtras?: string[], perms?: string[]|null}|null} [convite]
 * @returns {string|null} null quando o convite não está em nenhuma equipe deste aparelho
 */
export function resumoDaLicenca(ctx, conviteId, convite = null) {
  const equipes = equipesDaLicenca(ctx, conviteId);
  const registradas = new Set(equipes.map(({ nome }) => nome));
  const daqui = new Set((ctx.equipes?.todas ?? []).map(({ nome }) => nome));
  const semRegistro = (convite?.equipesExtras ?? [])
    .filter((nome) => daqui.has(nome) && !registradas.has(nome))
    .map((nome) => ({ nome, acesso: { somenteLeitura: true, perms: permissoesDaExtra(convite.perms) } }));
  const todas = [...equipes, ...semRegistro];
  if (todas.length === 0) return null;
  if (todas.length === 1) return maiuscula(fraseDoAcesso(todas[0].acesso));
  return todas.map(({ nome, acesso }) => `${nome}: ${fraseDoAcesso(acesso)}`).join(' · ');
}

/** O nome de uma licença sem a marca da equipe extra: "Ana Lima (consulta)" vira "Ana Lima". */
export function semMarcaDaExtra(nome) {
  return nome.endsWith(MARCA_DA_EXTRA) ? nome.slice(0, -MARCA_DA_EXTRA.length) : nome;
}
