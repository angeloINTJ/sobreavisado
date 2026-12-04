/**
 * sorteio.mjs — o gerador pseudoaleatório com semente dos testes sorteados.
 *
 * Os testes que sorteiam casos (as propriedades da mesclagem, a justiça da
 * escala sugerida) precisam do mesmo sorteio em toda rodada e em toda
 * máquina: o caso que falha tem de voltar igual para ser investigado, e por
 * isso nenhum deles usa Math.random. O gerador é o mulberry32, que cabe em
 * poucas linhas e só usa inteiros de 32 bits.
 *
 * Ele saiu de tests/mesclagem.test.mjs sem mudar uma conta: com a mesma
 * semente, os casos sorteados de lá saem iguais aos de antes.
 */

/**
 * Um gerador com semente (mulberry32): a mesma semente, os mesmos casos.
 * @param {number} semente
 * @returns {{inteiro: (n: number) => number, escolher: <T>(lista: T[]) => T}}
 *   inteiro(n) sorteia de 0 a n - 1; escolher(lista) sorteia um item da lista
 */
export function sorteador(semente) {
  let estado = semente >>> 0;
  const proximo = () => {
    estado = (estado + 0x6D2B79F5) >>> 0;
    let x = estado;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return { inteiro: (n) => Math.floor(proximo() * n), escolher: (lista) => lista[Math.floor(proximo() * lista.length)] };
}
