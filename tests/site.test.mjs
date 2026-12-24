import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, writeFile, readFile, readdir, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

test('public build keeps private files out and preserves graph navigation and assets', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'site-build-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  for (const path of ['index.html', 'knowledge', 'physics', 'assets', '404.html', 'worker']) {
    await cp(path, join(cwd, path), { recursive: true });
  }
  await writeFile(join(cwd, 'private.html'), 'test fixture');
  execFileSync(process.execPath, [join(process.cwd(), 'scripts/build.mjs')], { cwd });

  const dist = join(cwd, 'dist');
  const read = path => readFile(join(dist, path), 'utf8');
  assert.deepEqual((await readdir(dist)).sort(),
    ['404.html', '_headers', '_routes.json', 'assets', 'index.html', 'knowledge', 'physics']);
  assert.deepEqual(JSON.parse(await read('_routes.json')).include, ['/api/*']);
  const home = await read('index.html');
  assert.match(home, /href="\/knowledge\/"/);
  assert.match(home, /href="https:\/\/research\.changhai\.me\/"/);
  const graph = await read('knowledge/index.html');
  assert.match(graph, /href="\/physics\/electromagnetism\/"/);
  assert.match(graph, /href="\/assets\/home\.[0-9a-f]{12}\.css"/);
  assert.match(graph, /src="\/assets\/home\.[0-9a-f]{12}\.js"/);
  assert.match(await read('physics/electromagnetism/index.html'), /href="\/knowledge\/"/);
  for (const html of [home, graph]) {
    for (const [, path] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      await access(join(dist, path.endsWith('/') ? path + 'index.html' : path));
    }
  }
});
