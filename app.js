// Telas do app de teste (tarefas 2.1 a 2.5 e 2.8 a 2.10).
// Aqui só tem tela e GPS. Quem decide volta, tempo e largada é o núcleo em C++.

import {
  abrirPermissoes, comecarGps, compartilhar, daPraCompartilhar, ehAplicativo, estaGravando,
  manterTelaAcesa, ondeSalvou, pararGps, pintarBarras, salvarArquivo, soltarTela,
} from './aparelho.js';
import { gerarArquivo } from './arquivo.js';
import { prepararBaixar } from './baixar.js';
import { carregarCadastros, lerTexto, salvarCadastros } from './cadastros.js';
import { comecarEscolha, lerEscolhas, prepararEscolha, refazerEscolhas } from './escolha.js';
import {
  ESTADO, apagarGuardada, comecarAGuardar, continuarGuardando, estaGuardando, guardarPonto,
  mudarEstado, procurarGuardada,
} from './guardada.js';
import { prepararInstalacao } from './instalar.js';
import { desenharMapa } from './mapa.js';
import { VERSAO } from './versao.js';

// Os mesmos números de EventoDaSessao, em sessao_ao_vivo.h.
const CIRCUITO_FECHADO = 1;
const VOLTA_COMPLETA = 2;

const BURACO_MAXIMO_MS = 10000; // o mesmo de ponto_gps.h
const AJUSTE_SEM_TOQUE_MS = 15000;
const DURACAO_DO_MOMENTO_MS = 5000;
const TEMPO_PRA_ENCERRAR_MS = 900; // igual à transição de .segurando, no CSS
const SEM_SINAL_DEPOIS_DE_MS = 6000;
const PASSOS_DO_CONTROLE = 1000; // o controle vai de -500 a 500: uma volta inteira

const el = (id) => document.getElementById(id);

let nucleo = null;
let pontos = [];
let circuito = [];
let salvo = true;
let idDaSessao = ''; // o mesmo se a sessão for salva de novo: o site reconhece (S41)
let arquivoSalvo = null;
let relogio = null;
let fimDoAjuste = null;
let fimDoMomento = null;
let largadaNoMeio = 0; // parte do circuito (0 a 1) que fica no meio do controle
let avisoDaTela = '';
let ultimoPonto = null; // { horaMs, chegouEm, velocidade }

function mostrarTela(id) {
  for (const nome of ['inicio', 'baixar', 'escolha', 'corrida', 'fim']) el(nome).hidden = nome !== id;
  window.scrollTo(0, 0);
}

// ---------- Tempos ----------

function formatarTempo(ms, casas = 3) {
  const divisor = 10 ** (3 - casas);
  const total = Math.max(0, casas === 3 ? Math.round(ms) : Math.floor(ms / divisor) * divisor);
  const minutos = Math.floor(total / 60000);
  const segundos = String(Math.floor((total % 60000) / 1000)).padStart(2, '0');
  const resto = String(total % 1000).padStart(3, '0').slice(0, casas);
  return `${minutos}:${segundos}.${resto}`;
}

const numeroDaVolta = (indice) => nucleo._numero_da_volta(indice);

const formatarDiferenca = (ms) => `+${(ms / 1000).toFixed(3)}`;

function temposDasVoltas() {
  return Array.from({ length: nucleo._quantidade_de_voltas() }, (_, i) =>
    nucleo._tempo_da_volta_ms(i));
}

// ---------- Mapa ----------

function lerCircuito() {
  return Array.from({ length: nucleo._pontos_do_contorno() }, (_, i) => ({
    latitude: nucleo._latitude_do_contorno(i),
    longitude: nucleo._longitude_do_contorno(i),
  }));
}

function lerLargada() {
  if (circuito.length === 0) return null;
  return {
    latitude: nucleo._largada_latitude(),
    longitude: nucleo._largada_longitude(),
    rumo: nucleo._largada_rumo(),
  };
}

// Os pontos depois da última vez que faltou GPS. Ligar os dois lados do buraco
// riscaria um caminho que o piloto não fez.
function pontosSemBuraco() {
  let comeco = pontos.length - 1;
  while (comeco > 0 && pontos[comeco].horaMs - pontos[comeco - 1].horaMs <= BURACO_MAXIMO_MS) {
    comeco--;
  }
  return pontos.slice(Math.max(comeco, 0));
}

function desenharCorrida() {
  if (document.hidden) return; // ninguém está vendo: economiza bateria
  const inicio = nucleo._inicio_da_volta_ms();
  const trajeto = Number.isNaN(inicio) ? pontosSemBuraco() : pontos.filter((p) => p.horaMs >= inicio);
  desenharMapa(el('mapa-da-corrida'), { circuito, trajeto, largada: lerLargada() });
}

function desenharFim() {
  desenharMapa(el('mapa-do-fim'), {
    circuito,
    trajeto: circuito.length > 0 ? [] : pontosSemBuraco(),
    largada: lerLargada(),
  });
}

// ---------- GPS ----------

function receberPosicao(ponto) {
  ultimoPonto = {
    horaMs: ponto.horaMs, chegouEm: performance.now(), velocidade: ponto.velocidade,
  };
  const estavaEsquentando = !nucleo._gps_firmou();

  guardarPonto(ponto); // não espera: gravar não pode atrasar o cronômetro
  const evento = mandarProNucleo(ponto);
  lerPontosNovos();

  mostrarGps(ponto.precisao);
  if (estavaEsquentando && nucleo._gps_firmou()) comecarAGravar();
  if (evento === CIRCUITO_FECHADO) descobrirCircuito();
  if (evento === VOLTA_COMPLETA) comemorarVolta();
  atualizarPlacar();
  desenharCorrida();
}

const mandarProNucleo = ({ horaMs, latitude, longitude, velocidade, precisao }) =>
  nucleo._adicionar_ponto(horaMs, latitude, longitude, velocidade ?? NaN, precisao);

// O núcleo recusa os erros do GPS, então a tela só mostra o que ele aceitou.
function lerPontosNovos() {
  for (let i = pontos.length; i < nucleo._quantidade_de_pontos(); i++) {
    pontos.push({
      horaMs: nucleo._hora_do_ponto_ms(i),
      latitude: nucleo._latitude_do_ponto(i),
      longitude: nucleo._longitude_do_ponto(i),
    });
    salvo = false;
  }
}

function mostrarGps(precisao) {
  const [nivel, qualidade] =
    precisao <= 8 ? [3, 'bom'] : precisao <= 20 ? [2, 'médio'] : [1, 'fraco'];
  el('gps').dataset.nivel = nivel;
  el('texto-do-gps').textContent = `GPS ${qualidade}, erro ${Math.round(precisao)} m`;
}

function mostrarSemSinal(texto) {
  el('gps').dataset.nivel = 0;
  el('texto-do-gps').textContent = texto;
}

const COMO_LIBERAR = {
  desligado: 'A localização do celular está desligada. Ligue e tente de novo.',
  bloqueado: ehAplicativo
    ? 'O app está sem permissão de localização. Abra as permissões e escolha a localização precisa.'
    : 'A localização está bloqueada. Toque no ícone ao lado do endereço da página, libere a localização e tente de novo.',
};

function receberFalhaDoGps(motivo) {
  if (motivo === 'sem-sinal') {
    mostrarSemSinal('Sem sinal de GPS');
    return;
  }
  pararGravacao();
  mostrarErro(COMO_LIBERAR[motivo]);
  el('abrir-permissoes').hidden = !(ehAplicativo && motivo === 'bloqueado');
  mostrarTela('inicio');
  oferecerGuardada(); // o que já foi gravado não se perde
}

function mostrarErro(texto) {
  el('texto-do-erro').textContent = texto;
  el('erro').hidden = false;
  el('abrir-permissoes').hidden = true;
}

function esconderErro() {
  el('erro').hidden = true;
  el('abrir-permissoes').hidden = true;
}

// ---------- Tela durante a corrida ----------

function prepararPlacar() {
  delete el('placar').dataset.momento;
  el('titulo-do-placar').textContent = 'Esquentando o GPS';
  el('dica').textContent = 'Fique num lugar aberto. A gravação começa sozinha.';
  el('dica').hidden = false;
  el('tempo').hidden = true;
  el('tempos').hidden = true;
  el('ajustar').hidden = true;
  el('corrida').classList.remove('ajustando');
  mostrarSemSinal('Procurando o GPS');
}

// O GPS firmou: agora os pontos valem.
function comecarAGravar() {
  navigator.vibrate?.(100);
  if (nucleo._pontos_do_contorno() > 0) { // circuito já cadastrado
    mostrarPlacarDeVoltas();
    return;
  }
  el('titulo-do-placar').textContent = 'Conhecendo o circuito';
  el('dica').textContent =
    `Pode ir! Complete uma volta, passando de novo pelo mesmo lugar.${avisoDaTela}`;
}

// T44: a largada foi colocada sozinha. O circuito já abre no ajuste, pra que os
// tempos da sessão inteira saiam certos. A gravação continua enquanto isso.
function descobrirCircuito() {
  mostrarPlacarDeVoltas();
  guardarCircuito();
  navigator.vibrate?.([200, 100, 200]);
  abrirAjuste();
}

function mostrarPlacarDeVoltas() {
  circuito = lerCircuito();
  el('dica').hidden = true;
  el('tempo').hidden = false;
  el('tempos').hidden = false;
  el('ajustar').hidden = false;
}

// A pista nova entra no cadastro (T12), e a já cadastrada fica com a largada certa (T24).
function guardarCircuito() {
  nucleo._guardar_circuito_da_sessao();
  salvarCadastros(nucleo);
}

function abrirAjuste() {
  centralizarControle(el('posicao-na-corrida'));
  el('corrida').classList.add('ajustando');
  desenharCorrida();
  esperarToqueNoAjuste();
}

// Andando, ninguém deve mexer na tela: sem toque, os tempos voltam sozinhos.
function esperarToqueNoAjuste() {
  clearTimeout(fimDoAjuste);
  fimDoAjuste = setTimeout(fecharAjuste, AJUSTE_SEM_TOQUE_MS);
}

function fecharAjuste() {
  clearTimeout(fimDoAjuste);
  el('corrida').classList.remove('ajustando');
  atualizarPlacar();
  atualizarRelogio();
  desenharCorrida();
}

function ajustarNaCorrida() {
  moverLargada(el('posicao-na-corrida'));
  desenharCorrida();
  esperarToqueNoAjuste();
}

// Por alguns segundos o placar mostra o tempo da volta que acabou.
function comemorarVolta() {
  const tempos = temposDasVoltas();
  const tempo = tempos.pop();
  const melhorAntes = Math.min(...tempos);
  const melhorou = tempos.length > 0 && tempo < melhorAntes;

  el('placar').dataset.momento = melhorou ? 'melhor' : 'volta';
  el('titulo-do-placar').textContent =
    melhorou ? 'Melhor volta!' : `Volta ${numeroDaVolta(tempos.length)} completa`;
  escreverTempo(formatarTempo(tempo));
  if (melhorou) navigator.vibrate?.(300);

  clearTimeout(fimDoMomento);
  fimDoMomento = setTimeout(() => {
    delete el('placar').dataset.momento;
    atualizarPlacar();
  }, DURACAO_DO_MOMENTO_MS);
}

function escreverTempo(texto) {
  el('tempo').textContent = texto;
  el('tempo').classList.toggle('comprido', texto.length > 6);
}

function atualizarPlacar() {
  if (circuito.length === 0 || !nucleo._gps_firmou()) return;
  const ultima = nucleo._ultima_volta_ms();
  const melhor = nucleo._melhor_volta_ms();
  el('ultima').textContent = Number.isNaN(ultima) ? '--' : formatarTempo(ultima);
  el('melhor').textContent = Number.isNaN(melhor) ? '--' : formatarTempo(melhor);
  const media = nucleo._tempo_medio_ms();
  el('media').textContent = Number.isNaN(media) ? '--' : formatarTempo(media);
  escreverDelta(nucleo._delta_ms());
  escreverVelocidade(ultimoPonto?.velocidade ?? null);
  if (el('placar').dataset.momento) return;

  const volta = nucleo._volta_atual();
  el('titulo-do-placar').textContent = volta > 0 ? `Volta ${volta}` : 'Passe pela largada';
  if (volta === 0) escreverTempo(formatarTempo(0, 1));
}

// T48. Só décimos: o erro do GPS do celular não deixa confiar em mais que isso.
function escreverDelta(ms) {
  const decimos = Math.round(ms / 100);
  const sinal = decimos > 0 ? '+' : decimos < 0 ? '-' : '';
  el('delta').textContent = Number.isNaN(ms) ? '--' : sinal + (Math.abs(decimos) / 10).toFixed(1);
  el('delta').classList.toggle('ganhando', decimos < 0);
}

// Vem do GPS em metros por segundo. Se o celular não informa, fica vazia.
function escreverVelocidade(metrosPorSegundo) {
  el('velocidade').textContent =
    metrosPorSegundo === null ? '--' : Math.round(metrosPorSegundo * 3.6);
}

// O GPS manda um ponto por segundo; entre um e outro, o relógio da tela continua.
function atualizarRelogio() {
  if (!ultimoPonto) return;
  const semNovidade = performance.now() - ultimoPonto.chegouEm;
  if (semNovidade > SEM_SINAL_DEPOIS_DE_MS) {
    mostrarSemSinal('Sem sinal de GPS');
    escreverDelta(NaN); // os números de antes já não valem
    escreverVelocidade(null);
  }

  const inicio = nucleo._inicio_da_volta_ms();
  if (Number.isNaN(inicio) || el('placar').dataset.momento) return;
  // Só décimos: milésimos correndo na tela não dá pra ler.
  escreverTempo(formatarTempo(ultimoPonto.horaMs + semNovidade - inicio, 1));
}

// No navegador, com a tela apagada o GPS para. No aplicativo continua, mas a tela
// fica acesa pra dar pra ler o tempo.
async function acenderTela() {
  const acesa = await manterTelaAcesa();
  avisoDaTela = acesa || ehAplicativo ? '' : ' Não deixe a tela apagar, senão a gravação para.';
}

// ---------- Começar e encerrar ----------

function escolherAntesDeCorrer() {
  if (!ehAplicativo && !navigator.geolocation) {
    mostrarErro('Este navegador não tem GPS. Abra no Chrome do celular.');
    return;
  }
  if (ehAplicativo && !jaExplicou()) {
    el('explicar-localizacao').showModal();
    return;
  }
  irPraEscolha();
}

function irPraEscolha() {
  esconderErro();
  mostrarTela('escolha');
  comecarEscolha();
}

// Antes da primeira corrida no aplicativo, a pessoa sabe o que vai ser gravado.
const EXPLICOU = 'localizacao-explicada';

function jaExplicou() {
  try { return localStorage.getItem(EXPLICOU) === 'sim'; } catch { return false; }
}

function depoisDeExplicar() {
  if (el('explicar-localizacao').returnValue !== 'entendi') return;
  try { localStorage.setItem(EXPLICOU, 'sim'); } catch { /* explica de novo da próxima vez */ }
  irPraEscolha();
}

function correr() {
  if (!nucleo._comecar_sessao()) return;
  zerarSessao(crypto.randomUUID?.() ?? ''); // sem HTTPS não existe, e o arquivo sai sem lacre
  comecarAGuardar({
    id: idDaSessao || String(Date.now()),
    idDaSessao,
    escolhas: lerEscolhas(nucleo),
  });
  gravar();
}

function zerarSessao(id) {
  pontos = [];
  circuito = lerCircuito(); // vazio numa pista nova
  salvo = true;
  idDaSessao = id;
  ultimoPonto = null;
}

function gravar() {
  prepararPlacar();
  mostrarTela('corrida');
  if (nucleo._gps_firmou()) comecarAGravar(); // corrida que continua de onde parou
  atualizarPlacar();
  desenharCorrida();

  acenderTela();
  relogio = setInterval(atualizarRelogio, 100);
  comecarGps(receberPosicao, receberFalhaDoGps);
}

function pararGravacao() {
  pararGps();
  clearInterval(relogio);
  clearTimeout(fimDoAjuste);
  clearTimeout(fimDoMomento);
  soltarTela();
}

function encerrar() {
  pararGravacao();
  if (pontos.length > 0) mudarEstado(ESTADO.encerrada);
  else apagarGuardada().catch(() => {});
  mostrarFim();
}

function mostrarFim() {
  const temCircuito = circuito.length > 0;
  el('onde-correu').textContent =
    `${lerTexto(nucleo, 'circuito_escolhido')}, com ${lerTexto(nucleo, 'piloto_escolhido')}`;
  el('sem-volta').hidden = nucleo._quantidade_de_voltas() > 0;
  el('texto-sem-volta').textContent = temCircuito
    ? 'Nenhuma volta completa. É preciso passar duas vezes pela largada, no sentido da seta. Confira também se a largada está no lugar certo.'
    : 'Nenhuma volta fechou. Faça um caminho de pelo menos 100 metros e passe de novo pelo mesmo lugar, no mesmo sentido.';
  el('resultado').hidden = pontos.length === 0;
  document.querySelector('.ajuste').hidden = !temCircuito;
  el('salvar').disabled = pontos.length === 0;
  mostrarQueFaltaSalvar();
  mostrarTela('fim');
  if (temCircuito) centralizarControle(el('posicao'));
  mostrarResultado();
}

// ---------- Sessão que ficou guardada (T46) ----------

async function oferecerGuardada() {
  // Sem armazenamento não há o que oferecer.
  const guardada = await procurarGuardada().catch(() => null);
  el('guardada').hidden = !guardada;
  el('inicio').classList.toggle('com-guardada', guardada !== null);
  if (!guardada) return;

  const { dados, pontos: recebidos } = guardada;
  const encerrada = dados.estado === ESTADO.encerrada;
  const quando = new Date(recebidos.at(-1).horaMs).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  el('titulo-da-guardada').textContent =
    encerrada ? 'Falta salvar sua corrida' : 'Sua corrida ficou guardada';
  el('resumo-da-guardada').textContent =
    `${dados.escolhas.circuito}, com ${dados.escolhas.piloto}. Gravou até ${quando}.`;
  el('continuar-guardada').hidden = encerrada;
  el('ver-guardada').classList.toggle('secundario', !encerrada);

  el('continuar-guardada').onclick = () => { if (reabrir(guardada)) gravar(); };
  el('ver-guardada').onclick = () => {
    if (!reabrir(guardada)) return;
    mudarEstado(ESTADO.encerrada);
    mostrarFim();
  };
  el('apagar-guardada').onclick = () => confirmarApagarGuardada(dados.id);
}

// Passa os pontos guardados de novo no núcleo, que refaz as voltas.
function reabrir({ dados, pontos: recebidos }) {
  if (!refazerEscolhas(nucleo, dados.escolhas) || !nucleo._comecar_sessao()) {
    mostrarErro('Não deu pra abrir esta corrida: um cadastro dela mudou.');
    return false;
  }
  esconderErro();
  zerarSessao(dados.idDaSessao);
  for (const ponto of recebidos) mandarProNucleo(ponto);
  lerPontosNovos();
  circuito = lerCircuito();
  if (circuito.length > 0) guardarCircuito();
  continuarGuardando(dados, recebidos.length);
  return true;
}

function confirmarApagarGuardada(id) {
  el('titulo-de-apagar').textContent = 'Apagar esta corrida?';
  el('texto-de-apagar').textContent =
    'Ela ainda não foi salva. Sai deste celular e não dá pra desfazer.';
  const janela = el('apagar');
  janela.returnValue = '';
  janela.onclose = async () => {
    if (janela.returnValue !== 'apagar') return;
    esconderErro();
    await apagarGuardada(id).catch(() => mostrarErro('Não deu pra apagar. Tente de novo.'));
    oferecerGuardada();
  };
  janela.showModal();
}

// ---------- Resultado e ajuste da largada (T24, T44) ----------

function mostrarResultado() {
  const tempos = temposDasVoltas();
  const melhor = Math.min(...tempos);
  const quantas = tempos.length === 1 ? '1 volta' : `${tempos.length} voltas`;
  el('titulo-do-fim').textContent = tempos.length > 0 ? quantas : 'Sessão encerrada';

  el('lista-de-voltas').replaceChildren(...tempos.map((tempo, i) => {
    const linha = document.createElement('li');
    const ehMelhor = tempo === melhor;
    linha.className = ehMelhor ? 'melhor' : '';
    linha.innerHTML = `<span>Volta ${numeroDaVolta(i)}</span><strong>${formatarTempo(tempo)}</strong>` +
      `<span class="diferenca">${ehMelhor
        ? '<svg class="icone" aria-hidden="true"><use href="#i-trofeu"/></svg>Melhor'
        : formatarDiferenca(tempo - melhor)}</span>`;
    return linha;
  }));
  desenharFim();
}

// O controle começa no meio, pra dar pra levar a largada pra trás e pra frente.
function centralizarControle(controle) {
  largadaNoMeio = nucleo._fracao_da_largada();
  controle.value = 0;
}

// O núcleo refaz os tempos de todas as voltas com a largada no lugar novo.
function moverLargada(controle) {
  const fracao = largadaNoMeio + Number(controle.value) / PASSOS_DO_CONTROLE;
  nucleo._mover_largada((fracao + 1) % 1); // o circuito é fechado: antes do começo é o fim
  el('sem-volta').hidden = nucleo._quantidade_de_voltas() > 0;
}

// ---------- Salvar ----------

async function salvarSessao() {
  el('salvar').disabled = true; // um segundo toque salvaria duas vezes
  const { arquivo, lacrado } = await gerarArquivo(nucleo, idDaSessao, pontos[0].horaMs);
  try {
    await salvarArquivo(arquivo);
  } catch {
    mostrarSituacao(false, 'Não deu pra salvar o arquivo. A corrida continua guardada: libere espaço e tente de novo.');
    el('salvar').disabled = false;
    return;
  }
  salvo = true;
  arquivoSalvo = arquivo;
  mudarEstado(ESTADO.salva);

  mostrarSituacao(lacrado, lacrado
    ? `Sessão salva e lacrada! Se alguém mudar um número, o lacre quebra. ${ondeSalvou}`
    : ehAplicativo
      ? `Sessão salva, mas sem o lacre: o celular não liberou a chave. ${ondeSalvou}`
      : 'Sessão salva, mas sem o lacre. Este navegador não deixou guardar a chave. Tente fora da aba anônima.');
  el('salvar').disabled = false;
  el('salvar').hidden = daPraCompartilhar(arquivo);
  el('salvar').querySelector('span').textContent = 'Salvar de novo';
  el('compartilhar').hidden = !daPraCompartilhar(arquivo);
}

function mostrarSituacao(lacrado, texto) {
  const situacao = el('situacao-do-arquivo');
  situacao.hidden = false;
  situacao.classList.toggle('alerta', !lacrado);
  situacao.querySelector('use').setAttribute('href', lacrado ? '#i-lacre' : '#i-alerta');
  situacao.querySelector('span').textContent = texto;
}

// Também vale quando a largada muda depois de salvar: as voltas do arquivo mudaram.
function mostrarQueFaltaSalvar() {
  arquivoSalvo = null;
  el('situacao-do-arquivo').hidden = true;
  el('salvar').hidden = false;
  el('salvar').querySelector('span').textContent = 'Salvar sessão';
  el('compartilhar').hidden = true;
}

function pedirNovaSessao() {
  if (salvo) sairDaSessao();
  else el('confirmar').showModal();
}

// Salva num arquivo ou apagada pelo piloto: não precisa mais ficar guardada.
async function sairDaSessao() {
  salvo = true;
  mostrarTela('inicio');
  await apagarGuardada().catch(() => {});
  oferecerGuardada(); // pode ter outra esperando
}

// ---------- Botão de segurar ----------

// Encerrar exige segurar: com a trepidação, um toque sem querer acabaria a sessão.
function ligarBotaoDeSegurar(botao, acao) {
  let espera = null;
  const soltar = () => {
    clearTimeout(espera);
    botao.classList.remove('segurando');
  };
  botao.addEventListener('pointerdown', () => {
    botao.classList.add('segurando');
    espera = setTimeout(() => {
      soltar();
      acao();
    }, TEMPO_PRA_ENCERRAR_MS);
  });
  for (const evento of ['pointerup', 'pointerleave', 'pointercancel']) {
    botao.addEventListener(evento, soltar);
  }
  botao.addEventListener('contextmenu', (evento) => evento.preventDefault());
  // Teclado e leitor de tela não conseguem segurar: neles o clique (detail 0) basta.
  botao.addEventListener('click', (evento) => {
    if (evento.detail === 0) acao();
  });
}

// ---------- Tela clara e escura ----------

function aplicarTema(tema) {
  const claro = tema === 'claro';
  document.documentElement.dataset.tema = tema;
  const fundo = claro ? '#ffffff' : '#0e1013';
  document.querySelector('meta[name="theme-color"]').content = fundo;
  pintarBarras(claro, fundo);
  for (const botao of document.querySelectorAll('[data-trocar-tema]')) {
    botao.querySelector('use').setAttribute('href', claro ? '#i-lua' : '#i-sol');
    botao.setAttribute('aria-label',
      claro ? 'Trocar pra tela escura' : 'Trocar pra tela clara, boa no sol');
  }
}

function trocarTema() {
  const novo = document.documentElement.dataset.tema === 'claro' ? 'escuro' : 'claro';
  aplicarTema(novo);
  try { localStorage.setItem('tema', novo); } catch { /* sem armazenamento: vale só agora */ }
  if (!el('corrida').hidden) desenharCorrida();
}

function temaSalvo() {
  try { return localStorage.getItem('tema') ?? 'escuro'; } catch { return 'escuro'; }
}

// ---------- Ligações ----------

aplicarTema(temaSalvo());
for (const botao of document.querySelectorAll('[data-trocar-tema]')) {
  botao.addEventListener('click', trocarTema);
}
el('comecar').addEventListener('click', escolherAntesDeCorrer);
el('explicar-localizacao').addEventListener('close', depoisDeExplicar);
el('abrir-permissoes').addEventListener('click', abrirPermissoes);
ligarBotaoDeSegurar(el('encerrar'), encerrar);
el('ajustar').addEventListener('click', abrirAjuste);
el('pronto').addEventListener('click', fecharAjuste);
el('posicao-na-corrida').addEventListener('input', ajustarNaCorrida);
el('posicao').addEventListener('input', () => {
  moverLargada(el('posicao'));
  mostrarResultado();
  salvo = false;
  mudarEstado(ESTADO.encerrada);
  mostrarQueFaltaSalvar();
});
// 'change' só vem quando o dedo solta: guardar a cada movimento seria à toa.
el('posicao-na-corrida').addEventListener('change', guardarCircuito);
el('posicao').addEventListener('change', guardarCircuito);
el('salvar').addEventListener('click', salvarSessao);
el('compartilhar').addEventListener('click', () => compartilhar(arquivoSalvo));
el('nova').addEventListener('click', pedirNovaSessao);
el('confirmar').addEventListener('close', () => {
  if (el('confirmar').returnValue !== 'apagar') return;
  sairDaSessao();
});

// Celular virou de lado: o mapa muda de tamanho.
window.addEventListener('resize', () => {
  if (!el('corrida').hidden) desenharCorrida();
  if (!el('fim').hidden) desenharFim();
});

// Ao voltar pro app: o navegador soltou a trava da tela, e o mapa ficou parado.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !estaGravando()) return;
  acenderTela();
  desenharCorrida();
});

// Só avisa se o navegador não deixou guardar: aí, fechar a página perde a corrida.
window.addEventListener('beforeunload', (evento) => {
  if (!salvo && !estaGuardando()) evento.preventDefault();
});

// Diz também de qual dos dois é, porque o celular pode ter o navegador e o
// aplicativo, cada um numa versão.
el('versao').textContent = `${ehAplicativo ? 'Aplicativo' : 'Navegador'}, versão ${VERSAO}`;
prepararInstalacao();
prepararBaixar(mostrarTela);

const textoDeComecar = el('comecar').querySelector('span');
carregarNucleo().then(async (modulo) => {
  nucleo = modulo;
  carregarCadastros(nucleo);
  prepararEscolha({ nucleo, aoCorrer: correr, aoSair: () => mostrarTela('inicio') });
  await oferecerGuardada();
  el('comecar').disabled = false;
  textoDeComecar.textContent = 'Começar';
}).catch(() => {
  textoDeComecar.textContent = 'Não carregou';
  mostrarErro('O app não carregou. Confira a internet e abra a página de novo.');
});
