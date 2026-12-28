// A tela "Baixar" (T45): os jeitos de ter o app no celular. Só existe no
// navegador, porque quem está no aplicativo já baixou.
//
// O endereço termina em #baixar, pra dar pra mandar o link direto.

import { ehAplicativo } from './aparelho.js';

const el = (id) => document.getElementById(id);

const ENDERECO = '#baixar';
const APK = 'Acceleracing.apk';

export const pediuPraBaixar = () => !ehAplicativo && location.hash === ENDERECO;

export function prepararBaixar(mostrarTela) {
  if (ehAplicativo) return;
  const abrir = () => {
    mostrarTela('baixar');
    conferirApk();
  };
  el('abrir-baixar').hidden = false;
  el('abrir-baixar').addEventListener('click', () => { location.hash = ENDERECO; });
  el('sair-de-baixar').addEventListener('click', () => {
    history.replaceState(null, '', location.pathname);
    mostrarTela('inicio');
  });
  el('mandar-link').addEventListener('click', mandarLink);

  // O botão voltar do celular também sai da tela. No meio de uma corrida, um
  // link destes não pode tirar a corrida da frente.
  window.addEventListener('hashchange', () => {
    if (pediuPraBaixar() && !el('inicio').hidden) abrir();
    else if (!pediuPraBaixar() && !el('baixar').hidden) mostrarTela('inicio');
  });
  if (pediuPraBaixar()) abrir();
}

// Se o arquivo não estiver no site, o botão abriria uma página de erro. Melhor
// dizer isso aqui.
async function conferirApk() {
  let problema = '';
  try {
    const { ok } = await fetch(APK, { method: 'HEAD', cache: 'no-store' });
    if (!ok) problema = 'O aplicativo ainda não foi publicado. Por enquanto, use direto no navegador.';
  } catch {
    problema = 'Sem internet. Conecte pra baixar o aplicativo.';
  }
  el('sem-apk').querySelector('span').textContent = problema;
  el('sem-apk').hidden = problema === '';
  el('baixar-apk').hidden = problema !== '';
}

async function mandarLink() {
  const url = location.origin + location.pathname + ENDERECO;
  const texto = el('mandar-link').querySelector('span');
  try {
    if (navigator.share) await navigator.share({ title: 'Acceleracing', url });
    else {
      await navigator.clipboard.writeText(url);
      texto.textContent = 'Link copiado';
    }
  } catch { /* a pessoa desistiu */ }
}
