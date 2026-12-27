// Instalar o app no celular e trocar pela versão nova (tarefa 2.5).

import { ehAplicativo } from './aparelho.js';

const el = (id) => document.getElementById(id);

let pedidoDeInstalar = null;

export function prepararInstalacao() {
  if (ehAplicativo) return; // já está instalado, e atualiza por outro APK

  // O Chrome avisa quando dá pra instalar. Quem já instalou não recebe o aviso.
  window.addEventListener('beforeinstallprompt', (evento) => {
    evento.preventDefault();
    pedidoDeInstalar = evento;
    el('instalar').hidden = false;
  });
  window.addEventListener('appinstalled', () => { el('instalar').hidden = true; });
  el('instalar').addEventListener('click', () => {
    el('instalar').hidden = true; // o pedido só vale uma vez
    pedidoDeInstalar?.prompt();
  });

  // Sem isto o app funciona igual, só que precisa de internet pra abrir.
  navigator.serviceWorker?.register('sw.js').then(acompanhar).catch(() => {});
}

function acompanhar(registro) {
  if (registro.waiting) oferecerAtualizacao(registro.waiting);
  registro.addEventListener('updatefound', () => {
    const novo = registro.installing;
    novo.addEventListener('statechange', () => {
      if (novo.state !== 'installed') return;
      // Sem uma versão mandando na página, esta é a primeira: não é atualização.
      if (navigator.serviceWorker.controller) oferecerAtualizacao(novo);
      else el('sem-internet').hidden = false;
    });
  });
  if (registro.active) el('sem-internet').hidden = false;
}

function oferecerAtualizacao(novo) {
  el('atualizar').hidden = false;
  el('atualizar').onclick = () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
      once: true,
    });
    novo.postMessage('atualizar');
  };
}
