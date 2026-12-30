/** Converts evidence PNG screenshots to WebP to keep the repository small. */
import { readdir, unlink } from 'node:fs/promises';
import sharp from 'sharp';

for (const dir of process.argv.slice(2)) {
  for (const name of await readdir(dir)) {
    if (!name.endsWith('.png')) continue;
    const file = `${dir}/${name}`;
    await sharp(file).webp({ quality: 82 }).toFile(file.replace(/\.png$/, '.webp'));
    await unlink(file);
  }
}
