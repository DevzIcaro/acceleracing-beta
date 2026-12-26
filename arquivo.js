// O arquivo da sessão: o CSV do núcleo, lacrado com a chave deste celular
// (tarefa 2.4, T36, T37, T43).
//
// Tem o nome do piloto e o trajeto: é dado pessoal (LGPD). Só sai do celular
// quando o piloto salva ou compartilha.

import { lerTexto } from './cadastros.js';
import { chavesDoAparelho } from './chave.js';
import { assinar } from './lacre.js';

const VERSAO_DO_PROGRAMA = '0.1.0';

// Devolve { arquivo, lacrado }. Se não der pra assinar, o arquivo vem sem o
// lacre: perder a sessão seria pior.
export async function gerarArquivo(nucleo, idDaSessao, inicioMs) {
  // O navegador diz quanto falta pra chegar no UTC; o núcleo quer o contrário.
  const minutosDeFuso = -new Date(inicioMs).getTimezoneOffset();
  const csv = nucleo.ccall('montar_csv', 'string', ['number', 'string'],
    [minutosDeFuso, VERSAO_DO_PROGRAMA]);
  const lacrado = await lacrar(nucleo, idDaSessao).catch(() => null);
  const arquivo = new File([lacrado ?? csv], lerTexto(nucleo, 'nome_do_arquivo'), {
    type: 'text/csv',
  });
  return { arquivo, lacrado: lacrado !== null };
}

async function lacrar(nucleo, idDaSessao) {
  const { privateKey } = await chavesDoAparelho();
  const texto = nucleo.ccall('texto_para_assinar', 'string', ['string'], [idDaSessao]);
  const assinatura = await assinar(privateKey, texto);
  return nucleo.ccall('lacrar_csv', 'string', ['string', 'string'], [idDaSessao, assinatura]);
}

export function baixar(arquivo) {
  const endereco = URL.createObjectURL(arquivo);
  const link = document.createElement('a');
  link.href = endereco;
  link.download = arquivo.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(endereco), 60000);
}

export const daPraCompartilhar = (arquivo) =>
  navigator.canShare?.({ files: [arquivo] }) ?? false;

export async function compartilhar(arquivo) {
  try {
    await navigator.share({ files: [arquivo] });
  } catch { /* a pessoa desistiu: o arquivo já está salvo */ }
}
