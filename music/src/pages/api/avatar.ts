// Profile photo uploads (accounts step 5, spec docs/superpowers/specs/2026-12-05-accounts-design.md §6). Settings crops
// the picture in the browser to 256 × 256 and sends it here as WebP (JPEG where the browser can't make WebP), so the
// server never processes images. Here: logged in, from this site, at most 100 KB, and the first bytes must be JPEG, PNG
// or WebP (never SVG, which can carry scripts). Stored in R2 under a new random key each time (so caches never show an
// old photo); the one it replaces is deleted.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { randomToken } from '@shared/lib/lib';
import { currentUser, setPhoto } from '@shared/lib/store';
import { deleteAvatar, imageType, PHOTO_MAX } from '../../lib/avatars';

export const prerender = false;

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export const POST: APIRoute = async ({ request, cookies, url, locals }) => {
  // An image body isn't covered by Astro's checkOrigin (forms only): cross-site callers are refused here.
  if (request.headers.get('origin') !== url.origin) return json({ error: 'Forbidden' }, 403);
  const user = await currentUser(cookies);
  if (!user) return json({ error: 'Log in first.' }, 401);
  if (Number(request.headers.get('content-length') ?? 0) > PHOTO_MAX) return json({ error: 'That picture is too big.' }, 413);
  const body = new Uint8Array(await request.arrayBuffer());
  if (body.length > PHOTO_MAX) return json({ error: 'That picture is too big.' }, 413);
  const type = imageType(body);
  if (!type) return json({ error: 'That isn’t a JPEG, PNG or WebP picture.' }, 415);
  const key = randomToken();
  await env.AVATARS.put(key, body, { httpMetadata: { contentType: type } });
  const replaced = await setPhoto(user, { upload: `${url.origin}/avatars/${key}` });
  locals.cfContext.waitUntil(deleteAvatar(env.AVATARS, replaced));
  return json({ ok: true });
};
