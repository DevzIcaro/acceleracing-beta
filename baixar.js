// A tela "Baixar" (T45): os jeitos de ter o app no celular. Só existe no
// navegador, porque quem está no aplicativo já baixou.
//
// O endereço termina em #baixar, pra dar pra mandar o link direto.

import { ehAplicativo } from './aparelho.js';

const el = (id) => document.getElementById(id);

const ENDERECO = '#baixar';

export const pediuPraBaixar = () => !ehAplicativo && location.hash === ENDERECO;

export function prepararBaixar(mostrarTela) {
  if (ehAplicativo) return;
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
    if (pediuPraBaixar() && !el('inicio').hidden) mostrarTela('baixar');
    else if (!pediuPraBaixar() && !el('baixar').hidden) mostrarTela('inicio');
  });
  if (pediuPraBaixar()) mostrarTela('baixar');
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
