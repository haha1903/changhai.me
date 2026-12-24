import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { researchSite } from '../worker/research.js';

const origin = 'https://research.changhai.me';
const page = '<p>Fixture for a signed-in reader</p>';
const worker = researchSite(page);
const payload = btoa('reader:test-only');
const env = { AUTH_HASH: createHash('sha256').update(payload).digest('hex') };
const headers = { Authorization: 'Basic ' + payload };

function assertPrivate(response) {
  const headers = response.headers;
  assert.equal(headers.get('Cache-Control'), 'private, no-store, no-transform');
  assert.equal(headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(headers.get('Vary'), 'Authorization');
  assert.equal(headers.get('Strict-Transport-Security'), 'max-age=31536000');
  assert.equal(headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
  assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
  assert.match(headers.get('Content-Security-Policy'), /default-src 'none'/);
  assert.match(headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
}

test('a browser challenge guards the whole hostname without sending page data', async () => {
  for (const path of ['/', '/notes.html', '/assets/']) {
    for (const value of ['', 'Bearer token', 'Basic !!!', 'Basic ' + btoa('reader:wrong')]) {
      const request = new Request(origin + path, { headers: { Authorization: value } });
      const response = await worker.fetch(request, env);
      assert.equal(response.status, 401);
      assert.match(response.headers.get('WWW-Authenticate'), /^Basic realm="Research"/);
      assertPrivate(response);
      assert.equal(await response.text(), '');
    }
  }
});

test('missing configuration, non-HTTPS requests and other hosts fail closed', async () => {
  for (const config of [{}, { AUTH_HASH: 'malformed' }]) {
    assert.equal((await worker.fetch(new Request(origin, { headers }), config)).status, 503);
  }
  for (const url of ['http://research.changhai.me', 'https://example.workers.dev']) {
    const response = await worker.fetch(new Request(url, { headers }), env);
    assert.equal(response.status, 404);
    assert.equal(response.headers.has('WWW-Authenticate'), false);
  }
});

test('only authenticated GET returns the note and it cannot be cached', async () => {
  for (const [method, path, status] of [['GET', '/', 200], ['HEAD', '/', 200],
    ['POST', '/', 405], ['GET', '/extra', 404]]) {
    const result = await worker.fetch(new Request(origin + path, { method, headers }), env);
    assert.equal(result.status, status);
    assertPrivate(result);
    if (status === 200) assert.equal(result.headers.get('Content-Type'), 'text/html; charset=utf-8');
    if (status === 405) assert.equal(result.headers.get('Allow'), 'GET, HEAD');
    assert.equal(await result.text(), method === 'GET' && path === '/' ? page : '');
  }
});

test('the private reader authorizes only the supplied script and needs no asset requests', async () => {
  const template = '<link rel="stylesheet" href="../../../worker/reader.css">' +
    '<main>Example</main><script src="../../../worker/reader.js"></script>';
  const reader = { css: 'main { margin: auto; }', js: 'const sample = "$&";' };
  const site = researchSite(template, reader);
  const response = await site.fetch(new Request(origin, { headers }), env);
  assertPrivate(response);
  const policy = response.headers.get('Content-Security-Policy');
  const hash = createHash('sha256').update(reader.js).digest('base64');
  assert.equal(policy.split('; ').find(v => v.startsWith('script-src')), `script-src 'sha256-${hash}'`);
  assert.equal(await response.text(),
    `<style>${reader.css}</style><main>Example</main><script>${reader.js}</script>`);
  const anonymous = await site.fetch(new Request(origin), env);
  assert.equal(anonymous.status, 401);
  assert.equal(await anonymous.text(), '');
  assert.throws(() => researchSite(page, reader), /Missing reader assets/);
  assert.throws(() => researchSite(template.split('<script')[0], reader), /Missing reader assets/);
});
