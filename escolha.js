// Escolhas antes de correr, estilo seleção de videogame (tarefa 2.2, T11).
//
// A ordem e o que vale são decididos no núcleo (entrada_da_sessao.h). Aqui cada
// etapa só vira uma tela: tocou numa carta, já passa pra próxima.

import {
  LISTA, RESULTADO, cadastrar, circuitos, comTexto, corrigir, lerTexto, nomes, remover,
  salvarCadastros,
} from './cadastros.js';
import { desenharMapa } from './mapa.js';

const el = (id) => document.getElementById(id);

// Na ordem do enum Clima, em sessao.h.
const CLIMAS = [
  ['Ensolarado', 'sol'], ['Nublado', 'nuvem'], ['Chuva', 'chuva'],
  ['Pista seca', 'pista-seca'], ['Pista molhada', 'pista-molhada'],
];
// Na ordem do enum Canto. O superior é a frente do kart.
const CANTOS = ['Frente esquerdo', 'Frente direito', 'Trás esquerdo', 'Trás direito'];

let nucleo = null;
let aoCorrer = null;
let aoSair = null;
let cantoAtual = 0;
let editando = false; // com o lápis ligado, tocar numa carta muda em vez de escolher

export function prepararEscolha(opcoes) {
  ({ nucleo, aoCorrer, aoSair } = opcoes);
  el('voltar').addEventListener('click', () => {
    if (nucleo._voltar_etapa()) mostrarEtapa();
    else aoSair();
  });
  el('cancelar-cadastro').addEventListener('click', () => el('novo-cadastro').close());
}

export function comecarEscolha() {
  nucleo._nova_entrada();
  cantoAtual = 0;
  mostrarEtapa();
}

// O que foi escolhido, pra guardar junto com a sessão (T46).
export function lerEscolhas(nucleo) {
  return {
    piloto: lerTexto(nucleo, 'piloto_escolhido'),
    circuito: lerTexto(nucleo, 'circuito_escolhido'),
    clima: nucleo._clima_escolhido(),
    tipoDeKart: lerTexto(nucleo, 'tipo_de_kart_escolhido'),
    tipoDePneu: lerTexto(nucleo, 'tipo_de_pneu_escolhido'),
    pneus: CANTOS.map((_, canto) => lerTexto(nucleo, 'pneu_do_canto', canto)),
  };
}

// Escolhe tudo de novo, na mesma ordem. Devolve false se algo não valer mais.
export function refazerEscolhas(nucleo, escolhas) {
  nucleo._nova_entrada();
  const jaExiste = nomes(nucleo, LISTA.circuitos).includes(escolhas.circuito);
  return Boolean(
    comTexto(nucleo, 'escolher_piloto', escolhas.piloto) &&
    (jaExiste ? comTexto(nucleo, 'escolher_circuito', escolhas.circuito)
      : nucleo._escolher_circuito_novo()) &&
    lerTexto(nucleo, 'circuito_escolhido') === escolhas.circuito &&
    nucleo._escolher_clima(escolhas.clima) &&
    comTexto(nucleo, 'escolher_tipo_de_kart', escolhas.tipoDeKart) &&
    comTexto(nucleo, 'escolher_tipo_de_pneu', escolhas.tipoDePneu) &&
    escolhas.pneus.every((codigo, canto) => !codigo ||
      nucleo.ccall('escolher_pneu', 'number', ['number', 'string'], [canto, codigo])) &&
    nucleo._concluir_pneus());
}

// ---------- Peças da tela ----------

function criar(nome, propriedades = {}, ...filhos) {
  const elemento = Object.assign(document.createElement(nome), propriedades);
  elemento.append(...filhos);
  return elemento;
}

function icone(nome) {
  const molde = document.createElement('template');
  molde.innerHTML = `<svg class="icone" aria-hidden="true"><use href="#i-${nome}"/></svg>`;
  return molde.content.firstChild;
}

// O nome entra sempre como texto, nunca como HTML: quem escreve é o usuário.
function carta({ nome, detalhe, desenho, marcada = false, classe = '', aoTocar, aoEditar }) {
  const texto = criar('span', { textContent: nome });
  if (detalhe) texto.append(criar('small', { textContent: detalhe }));
  const mudar = editando && aoEditar;
  const botao = criar('button', {
    className: `carta ${classe} ${mudar ? 'editavel' : ''}`,
    onclick: mudar ? aoEditar : aoTocar,
  }, desenho, texto);
  if (mudar) {
    botao.append(lapis());
    botao.setAttribute('aria-label', `Mudar ${nome}`);
  } else {
    botao.setAttribute('aria-pressed', marcada);
  }
  return botao;
}

function lapis() {
  const desenho = icone('lapis');
  desenho.classList.add('lapis');
  return desenho;
}

// O botão que liga e desliga o lápis. Sem nada cadastrado, não há o que mudar.
function botaoDeEditar(lista) {
  if (nomes(nucleo, lista).length === 0) return [];
  const trocar = () => { editando = !editando; redesenhar(); };
  return [editando
    ? botao({ nome: 'Pronto', desenho: 'certo', aoTocar: trocar })
    : botao({ nome: 'Editar', desenho: 'lapis', classe: 'botao-pequeno', aoTocar: trocar })];
}

function botao({ nome, desenho, classe = 'botao', aoTocar }) {
  return criar('button', { className: classe, onclick: aoTocar },
    icone(desenho), criar('span', { textContent: nome }));
}

function montar({ pergunta, explicacao = '', tipo, opcoes, rodape = [] }) {
  el('pergunta').textContent = editando ? 'O que quer mudar?' : pergunta;
  el('explicacao').textContent = editando ? 'Toque pra corrigir o nome ou apagar.' : explicacao;
  el('opcoes').className = `opcoes ${tipo}`;
  el('opcoes').replaceChildren(...opcoes);
  el('rodape-da-escolha').replaceChildren(...rodape);
}

function guardar() {
  avisar(salvarCadastros(nucleo) ? ''
    : 'Este navegador não deixou guardar. Os cadastros valem só até fechar a página.');
}

function avisar(texto) {
  el('aviso-da-escolha').hidden = texto === '';
  el('aviso-da-escolha').querySelector('span').textContent = texto;
}

// ---------- Etapas ----------

// Mostra de novo a mesma etapa, com o que mudou.
function redesenhar() {
  // Na ordem do enum Etapa, em entrada_da_sessao.h.
  [mostrarPilotos, mostrarCircuitos, mostrarClimas, mostrarKarts, mostrarTiposDePneu,
    mostrarPneus, mostrarResumo][nucleo._etapa()]();
}

function mostrarEtapa() {
  editando = false;
  redesenhar();

  const etapa = nucleo._etapa();
  const total = 6;
  el('progresso').setAttribute('aria-valuenow', etapa);
  el('progresso').style.setProperty('--feito', etapa / total);
  window.scrollTo(0, 0);
  el('pergunta').focus({ preventScroll: true }); // o leitor de tela lê a pergunta nova
}

function escolherTexto(funcao, nome) {
  if (comTexto(nucleo, funcao, nome)) mostrarEtapa();
}

// Etapas de lista simples: uma carta por nome e a carta de cadastrar outro.
function cartasDaLista({ lista, funcao, escolhido, desenho, novo }) {
  const atual = lerTexto(nucleo, escolhido);
  const cartas = nomes(nucleo, lista).map((nome) => carta({
    nome,
    desenho: icone(desenho(nome)),
    marcada: nome === atual,
    aoTocar: () => escolherTexto(funcao, nome),
    aoEditar: () => abrirEdicao({ titulo: novo.titulo, lista, nome }),
  }));
  return editando ? cartas : [...cartas, cartaDeCadastrar({ lista, funcao, novo })];
}

function cartaDeCadastrar({ lista, funcao, novo }) {
  return carta({
    nome: novo.carta,
    desenho: icone('nova'),
    classe: 'nova',
    aoTocar: () => abrirCadastro({
      ...novo, lista, aoSalvar: (nome) => escolherTexto(funcao, nome),
    }),
  });
}

// ---------- Piloto ----------

// A ordem vem de fora ao favoritar: assim as cartas não trocam de lugar debaixo
// do dedo. Na próxima vez que a tela abrir, o principal já vem primeiro.
function mostrarPilotos(ordem = nomes(nucleo, LISTA.pilotos)) {
  const [principal] = nomes(nucleo, LISTA.pilotos);
  const novo = principal
    ? { carta: 'Convidado novo', titulo: 'Nome do convidado', dica: 'Peça a permissão dele antes' }
    : { carta: 'Seu nome', titulo: 'Qual é o seu nome?', dica: 'Como quer aparecer' };
  const cartas = ordem.map((nome) => cartaDePiloto(nome, nome === principal, ordem));
  if (!editando) {
    cartas.push(cartaDeCadastrar({ lista: LISTA.pilotos, funcao: 'escolher_piloto', novo }));
  }
  montar({
    pergunta: 'Quem vai correr?',
    explicacao: explicacaoDosPilotos(ordem.length),
    tipo: 'cartas',
    opcoes: cartas,
    rodape: botaoDeEditar(LISTA.pilotos),
  });
}

function explicacaoDosPilotos(quantos) {
  if (quantos === 0) return 'Comece com o seu nome. Ele fica só neste celular.';
  return quantos === 1 ? '' : 'A estrela marca o piloto principal.';
}

function cartaDePiloto(nome, ehPrincipal, ordem) {
  const cartaDele = carta({
    nome,
    detalhe: ehPrincipal ? 'Piloto principal' : 'Convidado',
    desenho: icone('piloto'),
    marcada: nome === lerTexto(nucleo, 'piloto_escolhido'),
    aoTocar: () => escolherTexto('escolher_piloto', nome),
    aoEditar: () => abrirEdicao({ titulo: 'Nome do piloto', lista: LISTA.pilotos, nome }),
  });
  if (editando) return cartaDele;

  const estrela = criar('button', {
    className: 'estrela',
    onclick: () => {
      comTexto(nucleo, 'tornar_principal', nome);
      guardar();
      mostrarPilotos(ordem);
      el('opcoes').children[ordem.indexOf(nome)].querySelector('.estrela').focus();
    },
  }, icone('estrela'));
  estrela.setAttribute('aria-label', `${nome}: piloto principal`);
  estrela.setAttribute('aria-pressed', ehPrincipal);
  return criar('div', { className: 'com-estrela' }, cartaDele, estrela);
}

function mostrarKarts() {
  montar({
    pergunta: 'Qual kart?',
    tipo: 'cartas',
    opcoes: cartasDaLista({
      lista: LISTA.karts,
      funcao: 'escolher_tipo_de_kart',
      escolhido: 'tipo_de_kart_escolhido',
      desenho: () => 'kart',
      novo: { carta: 'Kart novo', titulo: 'Tipo de kart', dica: 'Ex.: 125 cc' },
    }),
    rodape: botaoDeEditar(LISTA.karts),
  });
}

function mostrarTiposDePneu() {
  montar({
    pergunta: 'Qual tipo de pneu?',
    tipo: 'cartas',
    opcoes: cartasDaLista({
      lista: LISTA.tiposDePneu,
      funcao: 'escolher_tipo_de_pneu',
      escolhido: 'tipo_de_pneu_escolhido',
      desenho: (nome) => (nome === 'Chuva' ? 'pneu-chuva' : 'pneu'),
      novo: { carta: 'Tipo novo', titulo: 'Tipo de pneu', dica: 'Ex.: marca e modelo' },
    }),
    rodape: botaoDeEditar(LISTA.tiposDePneu),
  });
}

function mostrarClimas() {
  const atual = nucleo._clima_escolhido();
  montar({
    pergunta: 'Como está o clima?',
    tipo: 'cartas',
    opcoes: CLIMAS.map(([nome, desenho], i) => carta({
      nome,
      desenho: icone(desenho),
      marcada: i === atual,
      aoTocar: () => { if (nucleo._escolher_clima(i)) mostrarEtapa(); },
    })),
  });
}

// ---------- Circuito ----------

function mostrarCircuitos() {
  const conhecidos = emOrdemDePista(circuitos(nucleo));
  const novo = () => { if (nucleo._escolher_circuito_novo()) mostrarEtapa(); };
  const quantos = conhecidos.filter((circuito) => !circuito.inversoDe).length;

  montar({
    pergunta: 'Onde vai correr?',
    explicacao: quantos === 0
      ? 'Dê a primeira volta e a pista entra na sua coleção.'
      : `${quantos === 1 ? '1 pista descoberta' : `${quantos} pistas descobertas`}. Corra numa nova pra aumentar a coleção.`,
    tipo: conhecidos.length > 0 ? 'carrossel' : 'cartas',
    opcoes: conhecidos.length > 0
      ? conhecidos.map((circuito) => cartaDeCircuito(circuito, conhecidos))
      : [carta({ nome: 'Pista nova', desenho: icone('circuito'), aoTocar: novo })],
    rodape: [
      ...(conhecidos.length > 0 && !editando
        ? [botao({ nome: 'Pista nova', desenho: 'nova', classe: 'botao secundario', aoTocar: novo })]
        : []),
      ...botaoDeEditar(LISTA.circuitos),
    ],
  });
  // Só dá pra desenhar depois que o mapa está na tela e tem tamanho.
  for (const [i, circuito] of conhecidos.entries()) {
    const canvas = el('opcoes').children[i].querySelector('canvas');
    desenharMapa(canvas, { circuito: circuito.contorno, trajeto: [], largada: circuito.largada });
  }
}

// A pista corrida por último é a mais provável: vem na frente. O inverso fica
// logo depois da original, como se fosse o "1.1" dela.
function emOrdemDePista(todos) {
  return todos.filter((circuito) => !circuito.inversoDe).reverse().flatMap((original) =>
    [original, ...todos.filter((circuito) => circuito.inversoDe === original.nome)]);
}

function cartaDeCircuito({ nome, inversoDe }, conhecidos) {
  const temInverso = conhecidos.some((outro) => outro.inversoDe === nome);
  const bloco = criar('div', { className: 'circuito' }, carta({
    nome,
    detalhe: inversoDe ? 'Sentido contrário' : '',
    desenho: criar('canvas', { ariaHidden: 'true' }),
    marcada: nome === lerTexto(nucleo, 'circuito_escolhido'),
    aoTocar: () => escolherTexto('escolher_circuito', nome),
    // O nome do inverso vem do original, então nele só dá pra apagar.
    aoEditar: () => (inversoDe
      ? confirmarApagar({ lista: LISTA.circuitos, nome })
      : abrirEdicao({
        titulo: 'Nome do circuito',
        lista: LISTA.circuitos,
        nome,
        aviso: temInverso ? 'O sentido contrário também será apagado.' : '',
      })),
  }));
  if (!editando && !inversoDe && !temInverso) {
    bloco.append(botao({
      nome: 'Correr ao contrário',
      desenho: 'inverter',
      classe: 'botao-pequeno',
      aoTocar: () => {
        comTexto(nucleo, 'criar_inverso', nome);
        guardar();
        escolherTexto('escolher_circuito', `${nome} inverso`);
      },
    }));
  }
  return bloco;
}

// ---------- Pneus por canto (opcional) ----------

const pneuDoCanto = (canto) => lerTexto(nucleo, 'pneu_do_canto', canto);

function mostrarPneus() {
  const usados = CANTOS.map((_, canto) => pneuDoCanto(canto));
  const algum = usados.some((codigo) => codigo !== '');
  montar({
    pergunta: 'Quais pneus estão no kart?',
    explicacao: 'Opcional. Serve pra acompanhar o desgaste de cada pneu.',
    tipo: 'pneus',
    opcoes: [kartDeCima(usados), fichasDePneu(usados)],
    rodape: editando ? botaoDeEditar(LISTA.pneus) : [botao({
      nome: algum ? 'Continuar' : 'Pular',
      desenho: algum ? 'certo' : 'comecar',
      aoTocar: () => { if (nucleo._concluir_pneus()) mostrarEtapa(); },
    }), ...botaoDeEditar(LISTA.pneus)],
  });
}

function kartDeCima(usados) {
  const bloco = criar('div', { className: 'kart-de-cima' });
  bloco.innerHTML = `<svg viewBox="0 0 120 250" aria-hidden="true">
    <path d="M10 48H110M10 202H110M38 48 34 120 38 202M82 48 86 120 82 202M38 48 46 14H74L82 48M46 226H74"/>
    <circle cx="60" cy="92" r="13"/><path d="M44 178V140Q60 126 76 140V178Z"/></svg>`;
  bloco.append(...CANTOS.map((canto, i) => {
    const codigo = usados[i];
    const lugar = criar('button', {
      className: 'canto',
      onclick: () => { cantoAtual = i; mostrarPneus(); },
    }, codigo || 'Vazio', criar('small', { textContent: canto }));
    lugar.setAttribute('aria-pressed', i === cantoAtual);
    return lugar;
  }));
  return bloco;
}

function fichasDePneu(usados) {
  if (editando) {
    return criar('div', { className: 'fichas' }, ...nomes(nucleo, LISTA.pneus).map((codigo) => botao({
      nome: codigo,
      desenho: 'lapis',
      classe: 'botao-pequeno',
      aoTocar: () => abrirEdicao({ titulo: 'Código do pneu', lista: LISTA.pneus, nome: codigo }),
    })));
  }
  const fichas = nomes(nucleo, LISTA.pneus).map((codigo) => {
    const ficha = botao({
      nome: codigo, desenho: 'pneu', classe: 'botao-pequeno', aoTocar: () => porPneu(codigo),
    });
    const canto = usados.indexOf(codigo);
    ficha.setAttribute('aria-pressed', canto === cantoAtual);
    ficha.disabled = canto !== -1 && canto !== cantoAtual; // já está em outro canto
    return ficha;
  });
  fichas.push(botao({
    nome: 'Pneu novo',
    desenho: 'nova',
    classe: 'botao-pequeno',
    aoTocar: () => abrirCadastro({
      titulo: 'Código do pneu', dica: 'O número pintado nele', lista: LISTA.pneus, aoSalvar: porPneu,
    }),
  }));
  return criar('div', { className: 'fichas' }, ...fichas);
}

// Tocar no pneu que já está no canto tira ele de lá.
function porPneu(codigo) {
  if (pneuDoCanto(cantoAtual) === codigo) {
    nucleo._tirar_pneu(cantoAtual);
  } else if (nucleo.ccall('escolher_pneu', 'number', ['number', 'string'], [cantoAtual, codigo])) {
    const vazio = CANTOS.findIndex((_, canto) => pneuDoCanto(canto) === '');
    if (vazio !== -1) cantoAtual = vazio;
  }
  mostrarPneus();
}

// ---------- Resumo ----------

function mostrarResumo() {
  const pneus = CANTOS
    .map((canto, i) => [canto, pneuDoCanto(i)])
    .filter(([, codigo]) => codigo !== '')
    .map(([canto, codigo]) => `${canto}: ${codigo}`);
  const [clima, desenhoDoClima] = CLIMAS[nucleo._clima_escolhido()];
  const linhas = [
    ['Piloto', lerTexto(nucleo, 'piloto_escolhido'), 'piloto'],
    ['Circuito', lerTexto(nucleo, 'circuito_escolhido'), 'circuito'],
    ['Clima', clima, desenhoDoClima],
    ['Kart', lerTexto(nucleo, 'tipo_de_kart_escolhido'), 'kart'],
    ['Pneu', lerTexto(nucleo, 'tipo_de_pneu_escolhido'), 'pneu'],
    ...(pneus.length > 0 ? [['Pneus no kart', pneus.join(', '), 'pneu']] : []),
  ];
  montar({
    pergunta: 'Tudo pronto!',
    explicacao: 'Confira, prenda o celular e vá pra pista.',
    tipo: '',
    opcoes: [criar('dl', { className: 'resumo' }, ...linhas.map(([nome, valor, desenho]) =>
      criar('div', {}, icone(desenho),
        criar('dt', { textContent: nome }), criar('dd', { textContent: valor }))))],
    rodape: [botao({ nome: 'Correr', desenho: 'comecar', aoTocar: aoCorrer })],
  });
}

// ---------- Cadastrar, corrigir e apagar ----------

function abrirCadastro({ titulo, dica, lista, aoSalvar }) {
  abrirCampo({
    titulo,
    dica,
    gravar: (nome) => cadastrar(nucleo, lista, nome),
    aoSalvar,
  });
}

function abrirEdicao({ titulo, lista, nome, aviso }) {
  abrirCampo({
    titulo,
    valor: nome,
    gravar: (novo) => corrigir(nucleo, lista, nome, novo),
    aoSalvar: (novo) => {
      if (lista === LISTA.pneus) trocarPneuNosCantos(nome, novo);
      redesenhar();
    },
    aoApagar: () => confirmarApagar({ lista, nome, aviso }),
  });
}

function abrirCampo({ titulo, dica = '', valor = '', gravar, aoSalvar, aoApagar }) {
  const campo = el('nome-do-cadastro');
  el('titulo-do-cadastro').textContent = titulo;
  el('erro-do-cadastro').textContent = '';
  campo.value = valor;
  campo.placeholder = dica;
  campo.oninput = () => { el('erro-do-cadastro').textContent = ''; };

  el('apagar-cadastro').hidden = !aoApagar;
  el('apagar-cadastro').onclick = () => { el('novo-cadastro').close(); aoApagar(); };
  el('novo-cadastro').querySelector('form').onsubmit = (evento) => {
    evento.preventDefault();
    const nome = campo.value.trim();
    const erro = {
      [RESULTADO.vazio]: 'Escreva um nome pra salvar.',
      [RESULTADO.jaExiste]: 'Esse já existe. Escolha na lista ou mude o nome.',
    }[gravar(nome)];
    if (erro) {
      el('erro-do-cadastro').textContent = erro;
      return;
    }
    el('novo-cadastro').close();
    guardar();
    aoSalvar(nome);
  };
  el('novo-cadastro').showModal();
}

function confirmarApagar({ lista, nome, aviso = '' }) {
  el('titulo-de-apagar').textContent = `Apagar ${nome}?`;
  el('texto-de-apagar').textContent =
    `${aviso} Sai deste celular e não dá pra desfazer. Os arquivos que você já salvou não mudam.`.trim();
  const janela = el('apagar');
  janela.returnValue = '';
  janela.onclose = () => {
    if (janela.returnValue !== 'apagar') return;
    remover(nucleo, lista, nome);
    if (lista === LISTA.pneus) trocarPneuNosCantos(nome, null);
    if (nomes(nucleo, lista).length === 0) editando = false;
    guardar();
    redesenhar();
  };
  janela.showModal();
}

// O pneu pode já estar escolhido num canto quando é corrigido ou apagado.
function trocarPneuNosCantos(antigo, novo) {
  for (const canto of CANTOS.keys()) {
    if (pneuDoCanto(canto) !== antigo) continue;
    nucleo._tirar_pneu(canto);
    if (novo) nucleo.ccall('escolher_pneu', 'number', ['number', 'string'], [canto, novo]);
  }
}
