// YouTube Music track links and plays, server side. First YouTube Music's own search and album pages (unofficial, see
// below; no key, no quota: a page lists every track with its plays). For albums it can't find, the official YouTube
// Data API (YOUTUBE_API_KEY, optional): the API can't see album pages (checked 2026-10-30), but the artist's automatic
// "<Artist> - Topic" channel holds their tracks: find that channel, search it for the album title, and keep each
// title's most played video. That costs 201 of the 10,000 daily quota units per album; a failed call leaves the album
// for a later try.
import { env } from 'cloudflare:workers';
import { artistKey, firstArtist, isoLength, normalizeName, pickAlbum, playCount, trackLength, youtubeId, type Match } from '@shared/lib/lib';
import type { AlbumLookup } from '@shared/lib/wishlist';

const key = () => (env as Record<string, string | undefined>).YOUTUBE_API_KEY;

const api = async (path: string) => {
  const res = await fetch(`https://www.googleapis.com/youtube/v3/${path}&key=${key()}`);
  if (!res.ok) throw new Error(`YouTube ${path.split('?')[0]}: ${res.status}`);
  return res.json<any>();
};
// The API returns titles HTML-escaped ("Let&#39;s Get Lost").
const decode = (s: string) => s.replace(/&(#39|quot|amp|lt|gt);/g, (_, e: string) => ({ '#39': "'", quot: '"', amp: '&', lt: '<', gt: '>' })[e]!);

/** The artist's "<Artist> - Topic" channel id, if YouTube has one. */
async function topicChannel(artist: string): Promise<string | undefined> {
  const a = artistKey(artist);
  const { items = [] } = await api(`search?part=snippet&type=channel&maxResults=5&q=${encodeURIComponent(`${artist} - Topic`)}`);
  return items.find((i: any) => {
    const name = decode(i.snippet.channelTitle);
    const ca = artistKey(name.replace(/ - Topic$/, ''));
    return name.endsWith(' - Topic') && (ca === a || ca.includes(a) || a.includes(ca));
  })?.id?.channelId;
}

// YouTube Music's internal API, the one its website uses (user's choice, 2026-10-30, knowing it's unofficial and outside
// YouTube's terms): it finds album pages, which the official API can't see, and those pages list every track with its
// play count, so a found album costs no API quota at all. If YouTube changes or blocks it, matching falls back to the
// official API below, and album buttons to a search.
async function music(endpoint: 'search' | 'browse', body: object) {
  const res = await fetch(`https://music.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://music.youtube.com' },
    body: JSON.stringify({ context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20241023.01.00', hl: 'en' } }, ...body }),
  });
  if (!res.ok) throw new Error(`YouTube Music ${endpoint}: ${res.status}`);
  return res.json<any>();
}

/** Every list row in a YouTube Music response: its browse / video id and the text of its columns. */
function rows(data: unknown) {
  const out: { browseId?: string; videoId?: string; cols: string[]; fixed: string[]; thumb?: string }[] = [];
  const walk = (o: any): void => {
    if (!o || typeof o !== 'object') return;
    const r = o.musicResponsiveListItemRenderer;
    if (r) {
      out.push({
        browseId: r.navigationEndpoint?.browseEndpoint?.browseId,
        videoId: r.playlistItemData?.videoId,
        cols: (r.flexColumns ?? []).map((c: any) => (c.musicResponsiveListItemFlexColumnRenderer?.text?.runs ?? []).map((x: any) => x.text).join('')),
        // Album pages put each track's length here.
        fixed: (r.fixedColumns ?? []).map((c: any) => (c.musicResponsiveListItemFixedColumnRenderer?.text?.runs ?? []).map((x: any) => x.text).join('')),
        thumb: r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails?.at(-1)?.url,
      });
    }
    for (const k in o) walk(o[k]);
  };
  walk(data);
  return out;
}


/** The album's YouTube Music page id (MPREb_…): its "Albums" search, best match by artist and title. */
async function findAlbum(artist: string, title: string) {
  const found = rows(await music('search', { query: `${artist} ${title}`, params: 'EgWKAQIYAWoMEA4QChADEAQQCRAF' }))
    .filter((r) => r.browseId?.startsWith('MPREb_'))
    .map((r) => { const [kind, by = ''] = (r.cols[1] ?? '').split(' • '); return { id: r.browseId!, kind, title: r.cols[0] ?? '', artist: by }; })
    .filter((r) => r.kind === 'Album' || r.kind === 'EP');
  return (pickAlbum(found, artist, title) ?? (firstArtist(artist) !== artist ? pickAlbum(found, firstArtist(artist), title) : null))?.id ?? null;
}

/** An album page's tracks: title, YouTube Music link, plays and length ("" when the page has none). */
async function albumTracks(browseId: string) {
  return rows(await music('browse', { browseId }))
    .filter((r) => r.videoId && r.cols[0])
    .map((r) => ({ title: r.cols[0], url: `https://music.youtube.com/watch?v=${r.videoId}`, views: playCount(r.cols.find((c) => /plays?\b/i.test(c)) ?? ''), duration: trackLength(r.fixed[0]) }));
}

/**
 * Lengths for a match saved before they were kept (2026-12-10), its links unchanged: from its album page when it has
 * one (no quota), the rest from the official API (1 unit). Tracks not found get "" (asked); undefined = failed, try
 * again later.
 */
export async function youtubeLengths(youtube: NonNullable<Match['youtube']>) {
  const lengths = new Map<string, string>();
  try {
    const album = youtube.url?.match(/\/browse\/(MPREb_[\w-]+)/)?.[1];
    if (album) for (const t of await albumTracks(album)) lengths.set(t.url, t.duration);
    const rest = youtube.tracks.filter((t) => !lengths.get(t.url)).map((t) => youtubeId(t.url)).filter(Boolean).slice(0, 50);
    if (rest.length && key()) {
      const { items = [] } = await api(`videos?part=contentDetails&id=${rest.join(',')}`);
      for (const v of items) lengths.set(`https://music.youtube.com/watch?v=${v.id}`, isoLength(v.contentDetails?.duration ?? ''));
    }
  } catch (e) {
    console.log(`youtube lengths failed for ${youtube.url}: ${e instanceof Error ? e.message : e}`);
    return undefined;
  }
  return youtube.tracks.map((t) => ({ ...t, duration: lengths.get(t.url) ?? '' }));
}

/** Albums for words typed in the wishlist's box: YouTube Music's own "Albums" search, best first. */
export async function youtubeAlbums(term: string) {
  return rows(await music('search', { query: term, params: 'EgWKAQIYAWoMEA4QChADEAQQCRAF' }))
    .filter((r) => r.browseId?.startsWith('MPREb_'))
    .map((r) => {
      // "Album • Drake • 2013" (or "EP • …").
      const [kind, ...rest] = (r.cols[1] ?? '').split(' • ');
      const year = Number(rest.at(-1)) || null;
      return { kind, url: `https://music.youtube.com/browse/${r.browseId}`, title: r.cols[0] ?? '', artist: (year ? rest.slice(0, -1) : rest).join(', '), year,
        artwork: r.thumb ? r.thumb.replace(/=w\d+-h\d+/, '=w120-h120') : null };
    })
    .filter((a) => (a.kind === 'Album' || a.kind === 'EP') && a.title)
    .slice(0, 6)
    .map(({ kind: _, ...a }) => a);
}

/**
 * An album pasted into a wishlist: its YouTube Music page (MPREb_…), or an album playlist (VLOLAK5uy_…, whose page
 * names the album page). Header: title, "Album • 2016", the artist, the cover; rows: tracks with their lengths.
 */
export async function youtubeAlbum(id: string): Promise<AlbumLookup | null> {
  const browseId = id.startsWith('VL') ? JSON.stringify(await music('browse', { browseId: id })).match(/MPREb_[\w-]+/)?.[0] : id;
  if (!browseId) return null;
  const data = await music('browse', { browseId });
  let header: any = null;
  const find = (o: any): void => {
    if (header || !o || typeof o !== 'object') return;
    if (o.musicResponsiveHeaderRenderer) header = o.musicResponsiveHeaderRenderer;
    else for (const k in o) find(o[k]);
  };
  find(data);
  if (!header) return null;
  const runs = (t: any) => (t?.runs ?? []).map((r: any) => r.text).join('');
  const thumbs = header.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? [];
  return {
    artist: runs(header.straplineTextOne),
    title: runs(header.title),
    year: Number(runs(header.subtitle).match(/\b(19|20)\d{2}\b/)?.[0]) || null,
    // The thumbnail is served at any size by its name.
    cover: typeof thumbs.at(-1)?.url === 'string' ? thumbs.at(-1).url.replace(/=w\d+-h\d+/, '=w600-h600') : null,
    link: `https://music.youtube.com/browse/${browseId}`,
    tracks: rows(data).filter((r) => r.videoId && r.cols[0]).map((r) => ({ title: r.cols[0], duration: trackLength(r.fixed[0]), url: `https://music.youtube.com/watch?v=${r.videoId}` })),
  };
}

/**
 * Track links and plays for an album: from its YouTube Music page when that's found (no quota), otherwise from the
 * artist's Topic channel with the official API (201 units). undefined = both failed (try again later), null = nothing
 * found.
 */
export async function youtubeMatch(artist: string, title: string): Promise<Match['youtube'] | undefined> {
  let url: string | null | undefined;
  try {
    const id = await findAlbum(artist, title);
    url = id ? `https://music.youtube.com/browse/${id}` : null;
    const tracks = id ? await albumTracks(id) : [];
    if (tracks.length) return { url, tracks };
  } catch (e) {
    console.log(`youtube music match failed for ${artist} – ${title}: ${e instanceof Error ? e.message : e}`);
  }
  const fallback = await topicMatch(artist, title);
  if (fallback) return { url: url ?? null, tracks: fallback.tracks };
  if (url) return { url, tracks: [] };
  return fallback === null && url === null ? null : undefined;
}

/** The official API's way: the artist's Topic channel, searched for the album title; undefined = not configured or failed. */
async function topicMatch(artist: string, title: string): Promise<{ tracks: NonNullable<Match['youtube']>['tracks'] } | null | undefined> {
  if (!key()) return undefined;
  try {
    const channel = (await topicChannel(artist)) ?? (firstArtist(artist) !== artist ? await topicChannel(firstArtist(artist)) : undefined);
    if (!channel) return null;
    const { items: found = [] } = await api(`search?part=snippet&type=video&maxResults=50&channelId=${channel}&q=${encodeURIComponent(title)}`);
    if (!found.length) return null;
    // Lengths come with the same call (contentDetails costs no extra quota).
    const { items: stats = [] } = await api(`videos?part=statistics,contentDetails&id=${found.map((i: any) => i.id.videoId).join(',')}`);
    const videos = new Map<string, any>(stats.map((v: any) => [v.id, v]));
    // One entry per title, its most played version (remasters and alternate takes share a title).
    const best = new Map<string, { title: string; url: string; views: number; duration: string }>();
    for (const i of found) {
      const t = decode(i.snippet.title);
      const video = videos.get(i.id.videoId);
      const v = Number(video?.statistics?.viewCount ?? 0);
      const k = normalizeName(t);
      if ((best.get(k)?.views ?? -1) < v) best.set(k, { title: t, url: `https://music.youtube.com/watch?v=${i.id.videoId}`, views: v, duration: isoLength(video?.contentDetails?.duration ?? '') });
    }
    return { tracks: [...best.values()] };
  } catch (e) {
    console.log(`youtube match failed for ${artist} – ${title}: ${e instanceof Error ? e.message : e}`);
    return undefined;
  }
}
