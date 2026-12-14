import { put, del, get } from '@vercel/blob';
import { getRedis, keys, novoId, HttpError } from './base.js';

// Prints enviados pelas participantes. Ficam no Vercel Blob e nunca são expostos
// direto: a imagem passa sempre pela API, que confere quem está pedindo.
// Token do Blob: o nome padrão ou o mesmo com prefixo (ex.: STORAGE_BLOB_READ_WRITE_TOKEN).
const tokenBlob = () => process.env.BLOB_READ_WRITE_TOKEN
  || Object.entries(process.env).find(([k, v]) => k.endsWith('_BLOB_READ_WRITE_TOKEN') && v)?.[1];
const usaBlob = () => !!(tokenBlob() || process.env.BLOB_STORE_ID);
const comToken = (o = {}) => (tokenBlob() ? { ...o, token: tokenBlob() } : o);

export async function salvarArquivo(dono, tipo, conteudo) {
  const id = novoId('a');
  if (usaBlob()) {
    const caminho = `prints/${id}.jpg`;
    const opcoes = { addRandomSuffix: true, contentType: tipo };
    let blob;
    let access = 'private';
    try {
      blob = await put(caminho, conteudo, comToken({ ...opcoes, access }));
    } catch (errPrivado) {
      // Armazenamentos públicos não aceitam arquivos privados: guarda como público,
      // com endereço impossível de adivinhar e sem nunca entregar o link ao navegador.
      access = 'public';
      try {
        blob = await put(caminho, conteudo, comToken({ ...opcoes, access }));
      } catch (errPublico) {
        console.error('Blob privado:', errPrivado.message, '| Blob público:', errPublico.message);
        throw new HttpError(500, `Não foi possível guardar o print: ${errPublico.message}`);
      }
    }
    await getRedis().set(keys.arquivo(id), { url: blob.url, tipo, access, dono });
  } else if (process.env.DEV_MEMORIA === '1') {
    await getRedis().set(keys.arquivo(id), { base64: conteudo.toString('base64'), tipo, dono });
  } else {
    throw new HttpError(500, 'Armazenamento de arquivos não conectado. Na Vercel, vá em Storage e crie um Blob para este projeto.');
  }
  return id;
}

export async function infoArquivo(id) {
  return getRedis().get(keys.arquivo(id));
}

export async function lerArquivo(info) {
  if (info.base64) return Buffer.from(info.base64, 'base64');
  if (info.access === 'private') {
    const resultado = await get(info.url, comToken({ access: 'private' }));
    if (!resultado?.stream) throw new HttpError(404, 'Print não encontrado.');
    return Buffer.from(await new Response(resultado.stream).arrayBuffer());
  }
  const resposta = await fetch(info.url);
  if (!resposta.ok) throw new HttpError(502, 'Não foi possível abrir o print agora.');
  return Buffer.from(await resposta.arrayBuffer());
}

export async function apagarArquivo(id) {
  if (!id) return;
  const info = await getRedis().get(keys.arquivo(id));
  if (info?.url && usaBlob()) await del(info.url, comToken()).catch(() => {});
  await getRedis().del(keys.arquivo(id));
}
