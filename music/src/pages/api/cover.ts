// A cover from this site, for the album player to read its colours (PlayerBar). Discogs' image server sends no CORS
// header, so a page can show its covers but can't read their pixels. These are the image CDN's cached files, not the
// Discogs API the server never calls (claude-notes/discogs-matching.md). Only cover hosts (safeCoverUrl), only images,
// and only for this site's own pages.
import type { APIRoute } from 'astro';
import { safeCoverUrl } from '@shared/lib/lib';

export const prerender = false;

const YEAR = 31536000;

export const GET: APIRoute = async ({ request, url }) => {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return new Response('Not here', { status: 403 });
  const src = safeCoverUrl(url.searchParams.get('u'));
  if (!src) return new Response('Not a cover', { status: 400 });
  // Cover URLs never change what they show (Discogs signs each one), so Cloudflare keeps them a year.
  const res = await fetch(src, { cf: { cacheEverything: true, cacheTtl: YEAR } }).catch(() => null);
  const type = res?.headers.get('content-type') ?? '';
  if (!res?.ok || !/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) return new Response('No cover', { status: 502 });
  return new Response(res.body, { headers: { 'Content-Type': type, 'Cache-Control': `public, max-age=${YEAR}, immutable` } });
};
