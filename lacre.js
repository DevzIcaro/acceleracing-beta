// Assinatura do lacre no celular (tarefa 1.10, T43), com a WebCrypto, que já
// vem no navegador. Assinatura ECDSA P-256 com SHA-256.
//
// O texto a assinar vem do núcleo (lacre.h). Aqui só se assina e confere.

const TIPO_DA_CHAVE = { name: 'ECDSA', namedCurve: 'P-256' };
const TIPO_DA_ASSINATURA = { name: 'ECDSA', hash: 'SHA-256' };

// A privada não pode ser exportada: nem esta página consegue ler o valor dela,
// só pedir pro navegador assinar.
export function criarChaves() {
  const podeExportar = false; // vale só pra privada; a pública sempre pode
  return crypto.subtle.generateKey(TIPO_DA_CHAVE, podeExportar, ['sign', 'verify']);
}

// Devolve a assinatura em base64url, que não tem vírgula nem espaço.
export async function assinar(chavePrivada, texto) {
  const bytes = await crypto.subtle.sign(
    TIPO_DA_ASSINATURA, chavePrivada, new TextEncoder().encode(texto));
  return paraBase64Url(new Uint8Array(bytes));
}

// O cofre do Android devolve a assinatura num formato chamado DER (em base64). O
// lacre usa o da WebCrypto: os dois números dela, com 32 bytes cada (T45).
export function deDer(base64) {
  const der = Uint8Array.from(atob(base64), (letra) => letra.charCodeAt(0));
  const assinatura = new Uint8Array(64);
  let lugar = 2; // pula o começo: 0x30 e o tamanho do resto
  for (const fim of [32, 64]) {
    const tamanho = der[lugar + 1]; // depois do 0x02
    const inicio = lugar + 2;
    lugar = inicio + tamanho;
    // O número pode vir com um zero na frente ou com menos de 32 bytes.
    const numero = der.slice(Math.max(inicio, lugar - 32), lugar);
    assinatura.set(numero, fim - numero.length);
  }
  return paraBase64Url(assinatura);
}

// Assinatura mal escrita não dá erro: só não confere.
export async function conferir(chavePublica, texto, assinatura) {
  const bytes = deBase64Url(assinatura);
  if (!bytes) return false;
  return crypto.subtle.verify(
    TIPO_DA_ASSINATURA, chavePublica, bytes, new TextEncoder().encode(texto));
}

function paraBase64Url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function deBase64Url(texto) {
  if (!/^[A-Za-z0-9_-]{86}$/.test(texto)) return null;
  const letras = atob(texto.replaceAll('-', '+').replaceAll('_', '/') + '==');
  return Uint8Array.from(letras, (letra) => letra.charCodeAt(0));
}
