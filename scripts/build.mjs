import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';

// Only public assets enter the upload directory; server code and secrets stay out.
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
for (const path of ['index.html', 'knowledge', 'assets', 'physics', '404.html']) {
  await cp(path, `dist/${path}`, { recursive: true });
}
// Version the paired knowledge graph assets so cached styles cannot mismatch newly deployed markup.
let graph = await readFile('dist/knowledge/index.html', 'utf8');
for (const extension of ['css', 'js']) {
  const source = `assets/home.${extension}`;
  const content = await readFile(`dist/${source}`);
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 12);
  const versioned = `assets/home.${hash}.${extension}`;
  await rename(`dist/${source}`, `dist/${versioned}`);
  graph = graph.replace(source, versioned);
}
await writeFile('dist/knowledge/index.html', graph);
await writeFile('dist/_routes.json', JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] }));
await writeFile('dist/_headers', '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: DENY\n');
console.log('Built public assets in dist/');
