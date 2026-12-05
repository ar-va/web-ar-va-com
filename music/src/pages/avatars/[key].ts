// Uploaded profile photos (api/avatar.ts), from the private R2 bucket. A key is never reused, so a year's caching is
// safe. Only JPEG, PNG and WebP are ever stored; nosniff (every response) and `default-src 'none'` keep a browser from
// treating one as anything else.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const key = params.key ?? '';
  const photo = /^[\w-]{20,64}$/.test(key) ? await env.AVATARS.get(key) : null;
  if (!photo) return new Response('Not found', { status: 404 });
  return new Response(photo.body, {
    headers: {
      'Content-Type': photo.httpMetadata?.contentType ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Security-Policy': "default-src 'none'",
      ETag: photo.httpEtag,
    },
  });
};
