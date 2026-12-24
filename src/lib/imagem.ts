// Fotos de documentos: reduz o tamanho no próprio computador, mantendo o texto legível.
// Uma folha A4 com 2200 pixels de altura equivale a uns 190 pontos por polegada.

const MAIOR_LADO = 2200;
const ALVO = 900_000;
const SO_ACIMA_DE = 400_000;

/** Devolve a foto reduzida em JPG, ou o próprio arquivo se não for imagem ou não compensar. */
export async function reduzirImagem(f: File): Promise<File> {
  if (!/^image\/(jpeg|png)$/.test(f.type) || f.size < SO_ACIMA_DE) return f;
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(f); // já aplica a rotação gravada pela câmera
  } catch {
    return f;
  }
  const escala = Math.min(1, MAIOR_LADO / Math.max(bmp.width, bmp.height));
  const tela = document.createElement('canvas');
  tela.width = Math.max(1, Math.round(bmp.width * escala));
  tela.height = Math.max(1, Math.round(bmp.height * escala));
  const g = tela.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, tela.width, tela.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, tela.width, tela.height);
  bmp.close();
  let menor: Blob | null = null;
  for (const qualidade of [0.82, 0.72]) {
    menor = await new Promise<Blob | null>((r) => tela.toBlob(r, 'image/jpeg', qualidade));
    if (menor && menor.size <= ALVO) break;
  }
  if (!menor || menor.size >= f.size * 0.9) return f;
  return new File([menor], f.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
}
