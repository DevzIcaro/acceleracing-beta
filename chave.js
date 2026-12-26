// A chave deste celular, usada pra lacrar os arquivos (tarefa 2.4, T43).
//
// Fica no IndexedDB, que já vem no navegador e consegue guardar a chave sem
// que ela possa ser copiada: nem esta página lê o valor dela. Se a pessoa
// limpar os dados do navegador, a chave se perde e o celular ganha outra.

import { criarChaves } from './lacre.js';

const BANCO = 'acceleracing';
const TABELA = 'chaves';
const NOME = 'deste-aparelho';

// Cria a chave no primeiro uso. Dá erro se o navegador não deixar guardar.
export async function chavesDoAparelho() {
  const banco = await abrirBanco();
  try {
    const guardadas = await esperar(tabela(banco, 'readonly').get(NOME));
    if (guardadas) return guardadas;

    const novas = await criarChaves();
    // Com o app aberto em duas abas, a outra pode ter criado no meio do caminho.
    // Vale a que chegou primeiro, então se lê e grava na mesma transação.
    const chaves = await guardarSeForAPrimeira(banco, novas);
    // Pede pro navegador não apagar sozinho quando faltar espaço.
    navigator.storage?.persist?.().catch(() => {});
    return chaves;
  } finally {
    banco.close();
  }
}

function abrirBanco() {
  const pedido = indexedDB.open(BANCO, 1);
  pedido.onupgradeneeded = () => pedido.result.createObjectStore(TABELA);
  return esperar(pedido);
}

const tabela = (banco, modo) => banco.transaction(TABELA, modo).objectStore(TABELA);

function guardarSeForAPrimeira(banco, novas) {
  return new Promise((resolver, recusar) => {
    const chaves = tabela(banco, 'readwrite');
    let escolhidas = novas;
    const leitura = chaves.get(NOME);
    leitura.onsuccess = () => {
      if (leitura.result) escolhidas = leitura.result;
      else chaves.put(novas, NOME);
    };
    chaves.transaction.oncomplete = () => resolver(escolhidas);
    chaves.transaction.onerror = () => recusar(chaves.transaction.error);
    chaves.transaction.onabort = () => recusar(chaves.transaction.error);
  });
}

function esperar(pedido) {
  return new Promise((resolver, recusar) => {
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => recusar(pedido.error);
  });
}
