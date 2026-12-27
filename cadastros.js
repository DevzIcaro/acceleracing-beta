// Guarda os cadastros no celular (tarefa 2.2) e os devolve pro núcleo ao abrir.
//
// Quem manda é o núcleo: aqui só se copia o que está lá. Fica no localStorage,
// que já vem no navegador e não sai do aparelho. Tem nome de piloto e desenho
// de circuito, que são dados pessoais (LGPD): não mandar pra nenhum lugar.

const CHAVE = 'acceleracing-cadastros';
const VERSAO = 1;

// Os mesmos números de lista(), em alvos/pwa/ponte.cpp.
export const LISTA = { pilotos: 0, circuitos: 1, karts: 2, tiposDePneu: 3, pneus: 4 };

// Os mesmos números de ResultadoDoCadastro, em cadastros.h.
export const RESULTADO = { criado: 0, vazio: 1, jaExiste: 2, substituido: 3, corrigido: 4 };

export const comTexto = (nucleo, funcao, ...textos) =>
  nucleo.ccall(funcao, 'number', textos.map(() => 'string'), textos);

export const lerTexto = (nucleo, funcao, ...numeros) =>
  nucleo.ccall(funcao, 'string', numeros.map(() => 'number'), numeros);

export function nomes(nucleo, lista) {
  return Array.from({ length: nucleo._tamanho_da_lista(lista) }, (_, i) =>
    lerTexto(nucleo, 'nome_na_lista', lista, i));
}

export const cadastrar = (nucleo, lista, nome) =>
  nucleo.ccall('cadastrar', 'number', ['number', 'string'], [lista, nome]);

export const corrigir = (nucleo, lista, antigo, novo) =>
  nucleo.ccall('corrigir', 'number', ['number', 'string', 'string'], [lista, antigo, novo]);

export const remover = (nucleo, lista, nome) =>
  nucleo.ccall('remover', 'number', ['number', 'string'], [lista, nome]);

export function circuitos(nucleo) {
  return nomes(nucleo, LISTA.circuitos).map((nome, i) => ({
    nome,
    inversoDe: lerTexto(nucleo, 'inverso_de', i),
    contorno: Array.from({ length: nucleo._pontos_do_circuito(i) }, (_, ponto) => ({
      latitude: nucleo._latitude_do_circuito(i, ponto),
      longitude: nucleo._longitude_do_circuito(i, ponto),
    })),
    largada: {
      latitude: nucleo._latitude_da_largada_do_circuito(i),
      longitude: nucleo._longitude_da_largada_do_circuito(i),
      rumo: nucleo._rumo_da_largada_do_circuito(i),
    },
  }));
}

// Devolve false se o navegador não deixar guardar (ex.: aba anônima).
export function salvarCadastros(nucleo) {
  const dados = {
    versao: VERSAO,
    pilotos: nomes(nucleo, LISTA.pilotos), // o primeiro é o principal
    karts: nomes(nucleo, LISTA.karts),
    tiposDePneu: nomes(nucleo, LISTA.tiposDePneu),
    pneus: nomes(nucleo, LISTA.pneus),
    circuitos: circuitos(nucleo),
  };
  try {
    localStorage.setItem(CHAVE, JSON.stringify(dados));
    return true;
  } catch {
    return false;
  }
}

export function carregarCadastros(nucleo) {
  let dados = null;
  try {
    dados = JSON.parse(localStorage.getItem(CHAVE));
  } catch { /* sem armazenamento ou texto estragado: começa vazio */ }
  if (dados?.versao !== VERSAO) return;

  for (const nome of textos(dados.pilotos)) cadastrar(nucleo, LISTA.pilotos, nome);
  for (const nome of textos(dados.karts)) cadastrar(nucleo, LISTA.karts, nome);
  // Os tipos que já vêm prontos podem ter sido apagados ou corrigidos: vale o que
  // foi salvo, na ordem em que foi salvo.
  if (Array.isArray(dados.tiposDePneu)) {
    for (const nome of nomes(nucleo, LISTA.tiposDePneu)) remover(nucleo, LISTA.tiposDePneu, nome);
    for (const nome of textos(dados.tiposDePneu)) cadastrar(nucleo, LISTA.tiposDePneu, nome);
  }
  for (const nome of textos(dados.pneus)) cadastrar(nucleo, LISTA.pneus, nome);
  for (const circuito of lista(dados.circuitos).filter(circuitoInteiro)) {
    recriarCircuito(nucleo, circuito);
  }
}

// O que está guardado pode ter se estragado. Um pedaço ruim é pulado: sem isto,
// ele impediria o app de abrir pra sempre.
const lista = (valor) => (Array.isArray(valor) ? valor : []);
const textos = (valor) => lista(valor).filter((nome) => typeof nome === 'string');
const temPosicao = (lugar) =>
  Number.isFinite(lugar?.latitude) && Number.isFinite(lugar?.longitude);

function circuitoInteiro(circuito) {
  return typeof circuito?.nome === 'string' && typeof circuito.inversoDe === 'string' &&
    lista(circuito.contorno).length > 2 && circuito.contorno.every(temPosicao) &&
    temPosicao(circuito.largada) && Number.isFinite(circuito.largada.rumo);
}

function recriarCircuito(nucleo, { nome, inversoDe, contorno, largada }) {
  for (const { latitude, longitude } of contorno) {
    nucleo._ler_ponto_do_contorno(latitude, longitude);
  }
  nucleo.ccall('cadastrar_circuito', 'number', ['string', 'string', 'number', 'number', 'number'],
    [nome, inversoDe, largada.latitude, largada.longitude, largada.rumo]);
}
