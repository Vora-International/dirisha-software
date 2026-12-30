import 'server-only';
import { randomUUID } from 'node:crypto';
import { Said } from './act';
import { db } from './db';

/** Looks inside the file. Its name and what the browser says about it are not trusted */
export const kindOf = (b: Buffer) =>
  b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
    ? ({ ext: 'jpg', type: 'image/jpeg' } as const)
    : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'
      ? ({ ext: 'webp', type: 'image/webp' } as const)
      : b.toString('latin1', 0, 8) === '\x89PNG\r\n\x1a\n'
        ? ({ ext: 'png', type: 'image/png' } as const)
        : b.toString('latin1', 0, 5) === '%PDF-'
          ? ({ ext: 'pdf', type: 'application/pdf' } as const)
          : null;

/** Keeps an uploaded file in a private folder and gives back its place. The database decides who may write there */
export async function keepFile(f: FormDataEntryValue | null, folder: string) {
  if (!(f instanceof File) || !f.size) return null;
  if (f.size > 4e6) throw new Said('This file is too big. Up to 4 MB fits.');
  const bytes = Buffer.from(await f.arrayBuffer()),
    kind = kindOf(bytes);
  if (!kind) throw new Said('Please choose a photo or a PDF.');
  const path = `${folder}/${randomUUID()}.${kind.ext}`;
  const { error } = await (await db()).storage.from('files').upload(path, bytes, { contentType: kind.type });
  if (error) {
    console.error('file', error.message);
    throw new Said('The file did not arrive. Please try again.');
  }
  return path;
}
export async function dropFiles(paths: string[]) {
  if (!paths.length) return;
  const { error } = await (await db()).storage.from('files').remove(paths);
  if (error) console.error('file removal', error.message);
}
