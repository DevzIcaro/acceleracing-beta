// Faz o app abrir sem internet (tarefa 2.5). O navegador roda este arquivo por
// fora da página: na primeira visita ele guarda o app inteiro no celular, e
// depois sempre abre a cópia guardada.
//
// As duas linhas abaixo são escritas por alvos/pwa/atualizar_offline.mjs. A
// versão muda quando qualquer arquivo muda, e é assim que o celular percebe que
// existe um app novo. Não mexer nelas à mão.
const VERSAO = 'e27dd61523fb';
const ARQUIVOS = [
  'aparelho.js',
  'app.js',
  'arquivo.js',
  'baixar.js',
  'cadastros.js',
  'chave.js',
  'escolha.js',
  'estilo.css',
  'fonte/space-grotesk.woff2',
  'guardada.js',
  'icones/icone-192.png',
  'icones/icone-512.png',
  'icones/icone-apple-180.png',
  'icones/icone-recortavel-512.png',
  'icones/qr-baixar.svg',
  './',
  'instalar.js',
  'lacre.js',
  'manifest.webmanifest',
  'mapa.js',
  'nucleo.js',
  'nucleo.wasm',
  'versao.js',
];

const GAVETA = `acceleracing-${VERSAO}`;

// Ou guarda tudo, ou nada: metade de uma versão nova quebraria o app.
self.addEventListener('install', (evento) => {
  const pedidos = ARQUIVOS.map((arquivo) => new Request(arquivo, { cache: 'reload' }));
  evento.waitUntil(caches.open(GAVETA).then((gaveta) => gaveta.addAll(pedidos)));
});

// A versão nova só assume quando a antiga não está mais aberta, ou quando a
// pessoa toca em "Atualizar": trocar no meio de uma corrida perderia a sessão.
self.addEventListener('message', ({ data }) => {
  if (data === 'atualizar') self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(caches.keys().then((gavetas) => Promise.all(
    gavetas
      .filter((nome) => nome.startsWith('acceleracing-') && nome !== GAVETA)
      .map((nome) => caches.delete(nome)))));
});

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  if (pathname.endsWith('.apk')) return; // vem direto do site, e não ocupa espaço no celular
  evento.respondWith(buscar(request));
});

async function buscar(pedido) {
  const gaveta = await caches.open(GAVETA);
  // O app é uma página só, então qualquer endereço aberto é ela.
  const guardado = await gaveta.match(pedido.mode === 'navigate' ? './' : pedido, {
    ignoreSearch: true,
  });
  return guardado ?? fetch(pedido);
}
