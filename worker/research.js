import { createHash, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

const baseHeaders = {
  'Cache-Control': 'private, no-store, no-transform',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Vary': 'Authorization',
};

// The private entry module supplies the page as text, never as a public asset.
export function researchSite(page, reader) {
  const headers = { ...baseHeaders };
  if (reader) {
    const style = '<link rel="stylesheet" href="../../../worker/reader.css">';
    const script = '<script src="../../../worker/reader.js"></script>';
    if (!page.includes(style) || !page.includes(script)) throw new Error('Missing reader assets');
    // Authorize only the reviewed local script, never scripts found in the notes.
    const hash = createHash('sha256').update(reader.js).digest('base64');
    headers['Content-Security-Policy'] += `; script-src 'sha256-${hash}'`;
    page = page.replace(style, () => `<style>${reader.css}</style>`)
      .replace(script, () => `<script>${reader.js}</script>`);
  }

  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.origin !== 'https://research.changhai.me') {
        return new Response(null, { status: 404, headers });
      }
      if (!/^[a-f0-9]{64}$/.test(env.AUTH_HASH)) {
        return new Response(null, { status: 503, headers });
      }

      const basic = /^Basic +([A-Za-z0-9+/]+=*)$/i.exec(request.headers.get('Authorization') ?? '');
      const digest = basic && createHash('sha256').update(basic[1]).digest();
      if (!digest || !timingSafeEqual(digest, Buffer.from(env.AUTH_HASH, 'hex'))) {
        return new Response(null, {
          status: 401,
          headers: { ...headers, 'WWW-Authenticate': 'Basic realm="Research", charset="UTF-8"' },
        });
      }
      if (url.pathname !== '/') return new Response(null, { status: 404, headers });
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
      }
      return new Response(request.method === 'HEAD' ? null : page, {
        headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
      });
    },
  };
}
