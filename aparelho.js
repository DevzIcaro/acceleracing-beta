// O que muda entre abrir o app no navegador e no aplicativo Android (tarefa
// 2.9, T45). O resto do app não precisa saber onde está rodando.
//
// No aplicativo, o Capacitor deixa as partes do Android em Capacitor.Plugins.

const nativo = window.Capacitor?.Plugins?.Aparelho ? window.Capacitor.Plugins : null;

export const ehAplicativo = nativo !== null;

// ---------- GPS ----------

let vigia = null; // { parar }, só enquanto grava

export const estaGravando = () => vigia !== null;

// aoReceber: { horaMs, latitude, longitude, velocidade, precisao }
// aoFalhar:  'bloqueado', 'desligado' ou 'sem-sinal'
export function comecarGps(aoReceber, aoFalhar) {
  vigia = ehAplicativo ? vigiarNoAndroid(aoReceber, aoFalhar) : vigiarNoNavegador(aoReceber, aoFalhar);
}

export function pararGps() {
  vigia?.parar();
  vigia = null;
}

function vigiarNoNavegador(aoReceber, aoFalhar) {
  const id = navigator.geolocation.watchPosition(
    ({ coords, timestamp }) => aoReceber({
      horaMs: Math.round(timestamp),
      latitude: coords.latitude,
      longitude: coords.longitude,
      velocidade: coords.speed, // null quando o celular não informa
      precisao: coords.accuracy,
    }),
    (erro) => aoFalhar(erro.code === erro.PERMISSION_DENIED ? 'bloqueado' : 'sem-sinal'),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  return { parar: () => navigator.geolocation.clearWatch(id) };
}

// Continua com a tela apagada ou em outro app. O Android exige um aviso fixo
// enquanto isso, e a biblioteca mostra o aviso com estes textos.
function vigiarNoAndroid(aoReceber, aoFalhar) {
  const gps = nativo.BackgroundGeolocation;
  let parou = false;
  const id = nativo.Aparelho.pedirAviso().catch(() => {}).then(() => {
    if (parou) return null;
    return gps.addWatcher({
      backgroundTitle: 'Gravando a corrida',
      backgroundMessage: 'Toque pra voltar pro app.',
      requestPermissions: true,
      stale: false, // uma posição antiga viraria um ponto que não é desta corrida
      distanceFilter: 0,
    }, (posicao, erro) => {
      if (parou) return;
      if (erro) aoFalhar(motivoDaFalha(erro));
      else if (posicao) aoReceber(lerPosicao(posicao));
    });
  });
  return {
    parar: async () => {
      parou = true;
      const doGps = await id;
      if (doGps !== null) await gps.removeWatcher({ id: doGps }).catch(() => {});
    },
  };
}

const lerPosicao = ({ time, latitude, longitude, speed, accuracy }) => ({
  horaMs: Math.round(time), latitude, longitude, velocidade: speed, precisao: accuracy,
});

// A biblioteca usa o mesmo código pros dois casos. Só o texto muda.
function motivoDaFalha({ code, message }) {
  if (code !== 'NOT_AUTHORIZED') return 'sem-sinal';
  return message?.includes('services disabled') ? 'desligado' : 'bloqueado';
}

export const abrirPermissoes = () => nativo?.BackgroundGeolocation.openSettings();

// ---------- Tela ----------

let travaDaTela = null;

// Devolve false se não der pra manter acesa.
export async function manterTelaAcesa() {
  try {
    if (ehAplicativo) await nativo.Aparelho.manterTelaAcesa({ ligar: true });
    else travaDaTela = await navigator.wakeLock.request('screen');
    return true;
  } catch {
    return false;
  }
}

export function soltarTela() {
  if (ehAplicativo) nativo.Aparelho.manterTelaAcesa({ ligar: false }).catch(() => {});
  travaDaTela?.release();
  travaDaTela = null;
}

// As barras do Android acompanham a tela clara ou escura.
export function pintarBarras(claro, cor) {
  if (!ehAplicativo) return;
  nativo.SystemBars?.setStyle({ style: claro ? 'LIGHT' : 'DARK' }).catch(() => {});
  nativo.Aparelho.pintarFundo({ cor }).catch(() => {});
}

// ---------- Arquivo ----------

const PASTA = 'Acceleracing';

// Dá erro se não conseguir salvar.
export async function salvarArquivo(arquivo) {
  if (!ehAplicativo) {
    baixar(arquivo);
    return;
  }
  await nativo.Filesystem.writeFile({
    directory: 'DOCUMENTS',
    path: `${PASTA}/${arquivo.name}`,
    data: await arquivo.text(),
    encoding: 'utf8',
    recursive: true, // cria a pasta
  });
}

export const ondeSalvou = ehAplicativo ? `Está em Documentos, na pasta ${PASTA}.` : '';

function baixar(arquivo) {
  const endereco = URL.createObjectURL(arquivo);
  const link = document.createElement('a');
  link.href = endereco;
  link.download = arquivo.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(endereco), 60000);
}

export const daPraCompartilhar = (arquivo) =>
  ehAplicativo || (navigator.canShare?.({ files: [arquivo] }) ?? false);

export async function compartilhar(arquivo) {
  try {
    if (ehAplicativo) await compartilharNoAndroid(arquivo);
    else await navigator.share({ files: [arquivo] });
  } catch { /* a pessoa desistiu: o arquivo já está salvo */ }
}

// O outro app lê o arquivo de uma pasta temporária. A cópia não pode ser apagada
// logo em seguida, porque ele ainda pode estar lendo: some no próximo envio.
async function compartilharNoAndroid(arquivo) {
  const temporaria = { directory: 'CACHE', path: 'compartilhar' };
  await nativo.Filesystem.rmdir({ ...temporaria, recursive: true }).catch(() => {});
  const { uri } = await nativo.Filesystem.writeFile({
    directory: 'CACHE',
    path: `compartilhar/${arquivo.name}`,
    data: await arquivo.text(),
    encoding: 'utf8',
    recursive: true,
  });
  await nativo.Share.share({ files: [uri], dialogTitle: 'Compartilhar a sessão' });
}

// ---------- Cofre ----------

// A assinatura vem no formato DER, em base64. Quem converte é o lacre.js.
export async function assinarNoCofre(texto) {
  const { assinatura } = await nativo.Aparelho.assinar({ texto });
  return assinatura;
}
