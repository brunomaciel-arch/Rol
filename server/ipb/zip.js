// Leitura e gravação de arquivos .zip (um .xlsx é um .zip), sem dependências.
// Só o necessário: arquivos guardados ou comprimidos (deflate), sem senha e sem ZIP64.

import zlib from 'node:zlib';

const LIMITE = 60 * 1024 * 1024; // tamanho máximo do conteúdo descompactado

/** @returns {Map<string, Buffer>} nome → conteúdo, na ordem do arquivo */
export function lerZip(buf) {
  let fim = -1;
  for (let i = buf.length - 22; i >= 0 && i > buf.length - 22 - 65536; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new Error('Arquivo compactado inválido.');
  const total = buf.readUInt16LE(fim + 10);
  let p = buf.readUInt32LE(fim + 16);
  const arquivos = new Map();
  let soma = 0;
  for (let k = 0; k < total; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Arquivo compactado inválido.');
    const metodo = buf.readUInt16LE(p + 10);
    const comprimido = buf.readUInt32LE(p + 20);
    const tamanho = buf.readUInt32LE(p + 24);
    const [n, extra, comentario] = [28, 30, 32].map((d) => buf.readUInt16LE(p + d));
    const local = buf.readUInt32LE(p + 42);
    const nome = buf.toString('utf8', p + 46, p + 46 + n);
    p += 46 + n + extra + comentario;
    if (nome.endsWith('/')) continue;
    soma += tamanho;
    if (soma > LIMITE) throw new Error('Arquivo grande demais.');
    const inicio = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const dados = buf.subarray(inicio, inicio + comprimido);
    if (metodo === 0) arquivos.set(nome, Buffer.from(dados));
    else if (metodo === 8) arquivos.set(nome, zlib.inflateRawSync(dados, { maxOutputLength: LIMITE }));
    else throw new Error('Compactação não reconhecida.');
  }
  return arquivos;
}

/** @param {Map<string, Buffer|string>} arquivos */
export function gravarZip(arquivos) {
  const partes = [];
  const indice = [];
  let pos = 0;
  const DATA = 0x0021; // 01/01/1980: o arquivo não revela quando foi gerado
  for (const [nome, conteudo] of arquivos) {
    const bruto = Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo, 'utf8');
    const dados = zlib.deflateRawSync(bruto, { level: 6 });
    const n = Buffer.from(nome, 'utf8');
    const cab = Buffer.alloc(30);
    cab.writeUInt32LE(0x04034b50, 0);
    cab.writeUInt16LE(20, 4);
    cab.writeUInt16LE(0x0800, 6); // nomes em UTF-8
    cab.writeUInt16LE(8, 8);
    cab.writeUInt16LE(DATA, 12);
    cab.writeUInt32LE(zlib.crc32(bruto), 14);
    cab.writeUInt32LE(dados.length, 18);
    cab.writeUInt32LE(bruto.length, 22);
    cab.writeUInt16LE(n.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    cab.copy(dir, 6, 4, 30); // mesma sequência de campos do cabeçalho local
    dir.writeUInt32LE(pos, 42);
    partes.push(cab, n, dados);
    indice.push(dir, n);
    pos += 30 + n.length + dados.length;
  }
  const dir = Buffer.concat(indice);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(arquivos.size, 8);
  fim.writeUInt16LE(arquivos.size, 10);
  fim.writeUInt32LE(dir.length, 12);
  fim.writeUInt32LE(pos, 16);
  return Buffer.concat([...partes, dir, fim]);
}
