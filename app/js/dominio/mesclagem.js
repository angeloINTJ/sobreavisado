/**
 * mesclagem.js — juntar duas cópias da escala numa só.
 *
 * Cada aparelho guarda a escala inteira e edita sem pedir licença a ninguém.
 * Quando duas cópias se encontram (na sincronia), o resultado é, registro a
 * registro (cada pessoa, cada dia, os ajustes, o modelo), o de carimbo maior.
 * Empate no carimbo `t` desempata pelo aparelho `por`, e um empate nos dois
 * (que só um defeito produziria) desempata pelo conteúdo, para a resposta
 * nunca depender de qual cópia veio primeiro.
 *
 * Com isso a mesclagem é comutativa, associativa e idempotente: os três
 * celulares podem sincronizar em qualquer ordem e terminam iguais. É o que
 * tests/mesclagem.test.mjs confere, com casos sorteados.
 *
 * O que ela NÃO faz: juntar duas edições do MESMO dia. Se duas pessoas trocam
 * o mesmo dia ao mesmo tempo, vale a última. Para uma escala de três pessoas
 * isso é o esperado, e a tela mostra quem mudou o dia.
 */

/**
 * O texto JSON de um valor com as chaves em ordem: dois objetos com o mesmo
 * conteúdo têm o mesmo texto, seja qual for a ordem em que foram montados.
 * @param {unknown} valor
 * @returns {string}
 */
export function canonico(valor) {
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  if (valor && typeof valor === 'object') {
    const pares = Object.keys(valor).sort().map((chave) => `${JSON.stringify(chave)}:${canonico(valor[chave])}`);
    return `{${pares.join(',')}}`;
  }
  return JSON.stringify(valor) ?? 'null';
}

/**
 * Diz se dois valores têm o mesmo conteúdo.
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
export function mesmoConteudo(a, b) {
  return canonico(a) === canonico(b);
}

/**
 * Diz se o registro `x` vence o registro `y`.
 * @param {{t: number, por: string}} x
 * @param {{t: number, por: string}} y
 * @returns {boolean}
 */
export function vence(x, y) {
  if (x.t !== y.t) return x.t > y.t;
  if (x.por !== y.por) return x.por > y.por;
  return canonico(x) > canonico(y);
}

/** O vencedor entre dois registros, qualquer um deles podendo faltar (null). */
function vencedor(x, y) {
  if (!x) return y ? structuredClone(y) : null;
  if (!y) return structuredClone(x);
  return structuredClone(vence(y, x) ? y : x);
}

/** Mescla dois mapas de registros (pessoas ou dias), chave a chave. */
function mesclarMapa(a, b) {
  const resultado = {};
  for (const chave of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    resultado[chave] = vencedor(a[chave], b[chave]);
  }
  return resultado;
}

/**
 * Junta duas cópias da escala. Não altera nenhuma delas.
 * @param {object} a documento normalizado
 * @param {object} b documento normalizado
 * @returns {object} documento novo
 */
export function mesclar(a, b) {
  return {
    formato: Math.max(a.formato, b.formato),
    pessoas: mesclarMapa(a.pessoas, b.pessoas),
    dias: mesclarMapa(a.dias, b.dias),
    ajustes: vencedor(a.ajustes, b.ajustes),
    modelo: vencedor(a.modelo, b.modelo),
  };
}
