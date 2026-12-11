// What the collector's browser asks of the site while it talks to Discogs (see src/music/sync.ts).
import type { APIRoute } from 'astro';
import { sha256 } from '@shared/lib/lib';
import { canCollect, currentUser } from '@shared/lib/store';
import {
  accessTokenRequest, backfillYoutube, collectionUnchanged, missingReleases, requestTokenRequest, saveAdded, saveCollection, saveWants, saveMatch, savePending, saveRelease, saveToken, setUsername, signFor, unmatchedReleases,
} from '../../lib/discogs';

export const prerender = false;

const json = (data: unknown, status = 200) => Response.json(data, { status });
const str = (v: unknown) => (typeof v === 'string' ? v : '');

export const POST: APIRoute = async ({ request, cookies, url, locals }) => {
  // JSON bodies aren't covered by Astro's checkOrigin; cross-site callers are refused here.
  if (request.headers.get('origin') !== url.origin) return json({ error: 'Forbidden' }, 403);
  const user = await currentUser(cookies);
  if (!user || !canCollect(user)) return json({ error: 'Only collectors can connect Discogs.' }, 403);
  const raw = await request.text();
  // The same collection upload as last time (most syncs): only the time is noted, before the body is even read.
  // Parsing and comparing 2,000 records took about all of the free plan's 10 ms of CPU (audit 2026-12-05); a hash of the
  // raw body takes 1 to 3. Only collection uploads set this hash, so no other request can match it.
  // shortcut: trusts that a shelf's rows change only through saveCollection, removeShelf and setUsername (each keeps or
  // clears the hash); anything new that writes `records` must clear users.collection_hash too.
  const hash = await sha256(raw);
  if (hash === user.collection_hash) return json(await collectionUnchanged(user));
  let body: any = {};
  try { body = JSON.parse(raw); } catch {}

  try {
    switch (body.action) {
      case 'status':
        return json({ username: user.discogs_token ? user.discogs_username : null, syncedAt: user.synced_at });
      case 'missing':
        // Meanwhile, quietly give a few already matched records their YouTube tracks.
        if (user.discogs_username) locals.cfContext.waitUntil(backfillYoutube(user));
        return json({ missing: user.discogs_username ? await missingReleases(user) : [], unmatched: user.discogs_username ? await unmatchedReleases(user) : [] });
      case 'match': {
        // 'shared' isn't an error: the automatic sync goes on, "Match again" says why nothing changed.
        const saved = await saveMatch(user, Number(body.releaseId), body.apple, body.artist, body.title);
        return saved ? json({ ok: true, shared: saved === 'shared' }) : json({ error: 'Not on your shelf.' }, 400);
      }
      case 'request_token':
        return json(await requestTokenRequest(`${url.origin}/auth/discogs`));
      case 'pending':
        if (!str(body.token) || !str(body.secret)) return json({ error: 'Discogs didn’t start the sign-in. Please try again.' }, 400);
        await savePending(user, str(body.token), str(body.secret));
        return json({ authorize: `https://www.discogs.com/oauth/authorize?oauth_token=${encodeURIComponent(str(body.token))}` });
      case 'access_token': {
        const signed = await accessTokenRequest(user, str(body.token), str(body.verifier));
        return signed ? json(signed) : json({ error: 'That Discogs sign-in expired. Please try again.' }, 400);
      }
      case 'token':
        if (!str(body.key) || !str(body.secret)) return json({ error: 'Discogs didn’t finish the sign-in. Please try again.' }, 400);
        await saveToken(user, { key: str(body.key), secret: str(body.secret) });
        return json({ ok: true });
      case 'username': {
        const error = await setUsername(user, str(body.username));
        return error ? json({ error }, 400) : json({ ok: true });
      }
      case 'sign': {
        const signed = await signFor(user, str(body.path), body.method === 'POST' ? 'POST' : 'GET');
        return signed ? json(signed) : json({ error: 'Connect Discogs first.' }, 400);
      }
      case 'collection':
        return json(await saveCollection(user, body.fields, body.releases, hash));
      case 'added':
        return json(await saveAdded(user, body.fields, body.item));
      case 'wants':
        return json(await saveWants(user, body.wants));
      case 'release':
        return (await saveRelease(user, body.release, body.masterYear, body.firstReleased)) ? json({ ok: true }) : json({ error: 'Not on your shelf.' }, 400);
    }
  } catch (e) {
    console.error(`api/discogs ${body.action} failed: ${e instanceof Error ? e.message : e}`);
    return json({ error: 'Something went wrong on the site. Please try again.' }, 500);
  }
  return json({ error: 'Unknown action' }, 400);
};
