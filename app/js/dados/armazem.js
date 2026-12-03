/**
 * armazem.js — onde a escala deste aparelho fica guardada: o IndexedDB.
 *
 * Um depósito de chave e valor só, com poucas chaves (dados/estado.js diz
 * quais). O IndexedDB, e não o localStorage, porque as fotos fazem o
 * documento passar do limite de alguns megabytes do localStorage em alguns
 * navegadores, e porque ele não trava a página ao gravar.
 *
 * ArmazemNaMemoria tem a mesma interface e serve aos testes no Node, que não
 * tem IndexedDB.
 */

const NOME_DO_BANCO = 'sobreavisado';
const DEPOSITO = 'chaves';

/** Uma promessa para um pedido do IndexedDB. */
function promessa(pedido) {
  return new Promise((resolver, rejeitar) => {
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => rejeitar(pedido.error);
  });
}

/** O depósito do IndexedDB. */
export class ArmazemIndexedDB {
  /** @param {IDBDatabase} banco */
  constructor(banco) {
    this.banco = banco;
  }

  /**
   * Abre (e cria, na primeira vez) o banco do app.
   * @returns {Promise<ArmazemIndexedDB>}
   */
  static async abrir() {
    const pedido = indexedDB.open(NOME_DO_BANCO, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(DEPOSITO);
    return new ArmazemIndexedDB(await promessa(pedido));
  }

  /** @param {'leitura'|'escrita'} modo */
  deposito(modo) {
    return this.banco.transaction(DEPOSITO, modo === 'escrita' ? 'readwrite' : 'readonly').objectStore(DEPOSITO);
  }

  /** @returns {Promise<unknown>} o valor, ou undefined */
  ler(chave) {
    return promessa(this.deposito('leitura').get(chave));
  }

  /** @returns {Promise<void>} */
  async gravar(chave, valor) {
    await promessa(this.deposito('escrita').put(valor, chave));
  }

  /** @returns {Promise<void>} */
  async apagar(chave) {
    await promessa(this.deposito('escrita').delete(chave));
  }
}

/** O mesmo depósito, em memória, para os testes. Guarda cópias, como o IndexedDB. */
export class ArmazemNaMemoria {
  constructor() {
    this.valores = new Map();
  }

  async ler(chave) {
    return this.valores.has(chave) ? structuredClone(this.valores.get(chave)) : undefined;
  }

  async gravar(chave, valor) {
    this.valores.set(chave, structuredClone(valor));
  }

  async apagar(chave) {
    this.valores.delete(chave);
  }
}
