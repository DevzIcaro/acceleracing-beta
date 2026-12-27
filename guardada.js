// Guarda a sessão no celular enquanto ela roda (tarefa 2.8, T46). Se o app
// fechar no meio, a corrida não se perde.
//
// Fica no IndexedDB, que já vem no navegador e grava ponto por ponto sem travar
// a tela. Tem o nome do piloto e o trajeto, que são dados pessoais (LGPD): não
// mandar pra nenhum lugar, e o piloto sempre pode apagar.

const BANCO = 'acceleracing-sessoes';

export const ESTADO = { correndo: 'correndo', encerrada: 'encerrada', salva: 'salva' };

let conexao = null;
let sessao = null; // a que está sendo guardada agora
let proximoPonto = 0;
let falhou = false;
let soltarTrava = null;

// false se o navegador não deixou guardar (ex.: sem espaço).
export const estaGuardando = () => sessao !== null && !falhou;

// 'dados' precisa ter um id. O resto é o que for preciso pra continuar depois.
export function comecarAGuardar(dados) {
  sessao = { ...dados, estado: ESTADO.correndo };
  proximoPonto = 0;
  falhou = false;
  travar(sessao.id);
  return gravar('sessoes', sessao);
}

export function continuarGuardando(dados, quantosPontos) {
  sessao = dados;
  proximoPonto = quantosPontos;
  falhou = false;
  travar(sessao.id);
}

// Guarda o ponto como veio do GPS, antes do filtro. Assim, ao reabrir, o núcleo
// refaz tudo igual.
export function guardarPonto(ponto) {
  if (!sessao) return Promise.resolve();
  return gravar('pontos', { ...ponto, sessao: sessao.id, ordem: proximoPonto++ });
}

export function mudarEstado(estado) {
  if (!sessao || sessao.estado === estado) return Promise.resolve();
  sessao = { ...sessao, estado };
  return gravar('sessoes', sessao);
}

// Devolve { dados, pontos } da sessão que ficou pra trás, ou null.
export async function procurarGuardada() {
  const banco = await abrirBanco();
  const emUso = await travasEmUso();
  for (const dados of await esperar(tabela(banco, 'sessoes').getAll())) {
    if (emUso.has(nomeDaTrava(dados.id))) continue; // está rodando em outra aba
    const pontos = (await esperar(tabela(banco, 'pontos').getAll(pontosDe(dados.id))))
      .filter(pontoInteiro);
    const daPraAbrir = dados.escolhas && pontos.length > 0;
    if (dados.estado !== ESTADO.salva && daPraAbrir) return { dados, pontos };
    await apagarGuardada(dados.id); // já está num arquivo, não gravou nada ou se estragou
  }
  return null;
}

const pontoInteiro = ({ horaMs, latitude, longitude }) =>
  [horaMs, latitude, longitude].every(Number.isFinite);

// ---------- Trava ----------

// Com o app aberto em duas abas, a outra não pode continuar nem apagar a corrida
// que está rodando nesta. O navegador solta a trava sozinho se a aba fechar.
const nomeDaTrava = (id) => `corrida-${id}`;

function travar(id) {
  soltar();
  navigator.locks?.request(nomeDaTrava(id), () => new Promise((resolver) => {
    soltarTrava = resolver;
  })).catch(() => {});
}

function soltar() {
  soltarTrava?.();
  soltarTrava = null;
}

async function travasEmUso() {
  const { held = [] } = await navigator.locks?.query() ?? {};
  return new Set(held.map(({ name }) => name));
}

// ---------- Apagar ----------


export async function apagarGuardada(id = sessao?.id) {
  if (id === undefined) return;
  if (id === sessao?.id) {
    sessao = null;
    soltar();
  }
  const transacao = (await abrirBanco()).transaction(['sessoes', 'pontos'], 'readwrite');
  transacao.objectStore('sessoes').delete(id);
  transacao.objectStore('pontos').delete(pontosDe(id));
  await terminar(transacao);
}

// ---------- IndexedDB ----------

const pontosDe = (id) => IDBKeyRange.bound([id, 0], [id, Infinity]);

const tabela = (banco, nome) => banco.transaction(nome).objectStore(nome);

// Uma falha não pode parar a corrida: ela continua na memória, como antes.
async function gravar(nome, valor) {
  try {
    const transacao = (await abrirBanco()).transaction(nome, 'readwrite');
    transacao.objectStore(nome).put(valor);
    await terminar(transacao);
  } catch {
    falhou = true;
  }
}

function abrirBanco() {
  conexao ??= new Promise((resolver, recusar) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => {
      pedido.result.createObjectStore('sessoes', { keyPath: 'id' });
      pedido.result.createObjectStore('pontos', { keyPath: ['sessao', 'ordem'] });
    };
    pedido.onsuccess = () => {
      // O navegador pode fechar a conexão sozinho: da próxima vez, abre outra.
      pedido.result.onclose = () => { conexao = null; };
      resolver(pedido.result);
    };
    pedido.onerror = () => recusar(pedido.error);
  });
  return conexao;
}

function esperar(pedido) {
  return new Promise((resolver, recusar) => {
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => recusar(pedido.error);
  });
}

function terminar(transacao) {
  return new Promise((resolver, recusar) => {
    transacao.oncomplete = () => resolver();
    transacao.onerror = () => recusar(transacao.error);
    transacao.onabort = () => recusar(transacao.error);
  });
}
