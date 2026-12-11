// The album page's sound (user, 2026-11-20): the album's YouTube Music tracks, played in order by a hidden YouTube
// player that follows the turntable. It plays by itself only for a visitor who has pressed play before (this browser;
// user 2026-12-10: a first visit waits for its play button), and the record starts spinning only once the sound does,
// fading in to half volume. Browsers may still refuse it: then the record stays at rest and the bar says to press play.
// A visitor's pause is remembered too, so the next album stays quiet until they press play.
// The player bar (components/PlayerBar.astro, 2026-11-21) shows the track, its progress (drag to seek) and the queue.
// shortcut: the player is hidden, against YouTube's API terms (owner's choice, 2026-11-20); if YouTube blocks it, the
// record comes to rest and the bar says so.
import { dropNeedle, liftNeedle, surfaceVolume } from './needle';

const TARGET = 50; // percent: the volume until the visitor picks one with the bar's slider
const FADE_IN_MS = 8000; // autoplay: a slow rise
const RESUME_MS = 2000; // pressing play again
const FADE_OUT_MS = 600;
const KEY = 'album-sound';
const VOLUME_KEY = 'album-volume';
const PLAYING = 1, BUFFERING = 3, ENDED = 0;

type Track = { id: string; title: string };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s);
declare global { interface Window { YT?: any; onYouTubeIframeAPIReady?: () => void } }

let api: Promise<any> | null = null;
const loadApi = () => (api ??= new Promise((resolve) => {
  if (window.YT?.Player) return resolve(window.YT);
  const before = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => { before?.(); resolve(window.YT); };
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  s.async = true;
  document.head.append(s);
}));
// While the album plays, the tab says so (user 2026-11-22): "▶ <track> · <page title>", and a record as the tab's icon
// (it turns in browsers that animate SVG icons, e.g. Firefox; others show it still).
const RECORD_ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><style>@keyframes s{to{transform:rotate(360deg)}}g{transform-origin:16px 16px;animation:s 1.8s linear infinite}</style><g><circle cx="16" cy="16" r="15.5" fill="#131316"/><circle cx="16" cy="16" r="12" fill="none" stroke="#fff" stroke-opacity=".12"/><circle cx="16" cy="16" r="9" fill="none" stroke="#fff" stroke-opacity=".12"/><path d="M16 16L28 6A15.5 15.5 0 0 1 31 13z" fill="#fff" fill-opacity=".28"/><circle cx="16" cy="16" r="5.5" fill="#5d59cc"/><circle cx="16" cy="16" r="1.2" fill="#131316"/></g></svg>')}`;
const remembered = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const remember = (v: 'on' | 'off') => { try { localStorage.setItem(KEY, v); } catch {} };

/** `halt` stops the turntable without asking for sound (end of the album, no sound coming); `began` starts it once an
 *  autoplay's sound has actually started. */
export function albumPlayer(tracks: Track[], halt: () => void, began: () => void) {
  let player: any = null;
  let ready: Promise<any> | null = null;
  let wanted = false;
  let waiting = false; // an autoplay asked for sound and the record waits for it
  let fadeMs = 0; // > 0: fade in over this long once sound actually starts
  let fade = 0;
  // Tracks YouTube won't play on this page (its owner blocks other sites: error 150, e.g. a label's "Topic" tracks, user
  // 2026-12-05: the album skipped to side B in silence). They're dimmed in the tracklist and the queue, skipped, and the
  // bar says so at once (user 2026-12-10): the queue row reads "Won’t play", the note names the track until the next plays.
  const refused = new Set<number>();
  let skipped = 0; // refused since the last track that played (autoplay's check waits while it skips)
  const title = $('[data-bar-title]'), note = $('[data-bar-note]');
  const seek = $<HTMLInputElement>('[data-bar-seek]'), card = $('[data-bar-card]');
  const nexts = [...document.querySelectorAll<HTMLButtonElement>('[data-bar-next]')]; // the mini row's and the full card's
  const prevBtn = $<HTMLButtonElement>('[data-bar-prev]');
  const items = [...document.querySelectorAll<HTMLElement>('[data-bar-go]')];
  // A message wraps to a second line (PlayerBar: data-msg) rather than lose its end on a phone; the artist stays one line.
  const say = (text: string) => { if (note) { note.textContent = text || note.dataset.artist || ''; note.toggleAttribute('data-msg', !!text); } };
  // The next track YouTube may play, going forward (1) or back (−1) from i.
  const step = (i: number, d: number) => { do i += d; while (refused.has(i)); return i; };
  let current = -1;
  let seeking = false;
  const pageTitle = document.title;
  const icons = [...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')].map((l) => [l, l.href] as const);
  let onTab = false;
  const tab = (on: boolean) => {
    onTab = on;
    document.title = on && tracks[current] ? `▶ ${tracks[current].title} · ${pageTitle}` : pageTitle;
    for (const [link, href] of icons) link.href = on ? RECORD_ICON : href;
  };
  // Previous / next are greyed out with no playable track that way (user 2026-12-10: Previous on the first track).
  const canStep = () => {
    nexts.forEach((b) => { b.disabled = step(current, 1) >= tracks.length; });
    if (prevBtn) prevBtn.disabled = step(current, -1) < 0;
  };
  // Mute (the bar's speaker button, key M): YouTube's own mute, so the fades' volume is kept for unmuting; the needle
  // stays quiet too. This page only.
  let muted = false;
  const muteBtn = $('[data-bar-mute]');
  const setMuted = (on: boolean) => {
    muted = on;
    muteBtn?.setAttribute('aria-pressed', String(on));
    if (muteBtn) muteBtn.title = `${on ? 'Unmute' : 'Mute'} (M)`;
    if (player) on ? player.mute() : player.unMute();
    showVolume(); // muted, the volume bar reads zero; unmuted, it's back where it was
    surfaceVolume(loud());
  };
  muteBtn?.addEventListener('click', (e) => { e.stopPropagation(); setMuted(!muted); });
  // Volume (the bar's slider, user 2026-11-21): what the fades rise to, remembered in this browser. Moving it while
  // playing sets it at once (ending a fade-in); moving it while muted unmutes.
  const stored = Number((() => { try { return localStorage.getItem(VOLUME_KEY); } catch { return null; } })() ?? NaN);
  let level = Number.isFinite(stored) && stored >= 0 && stored <= 100 ? stored : TARGET;
  const volume = $<HTMLInputElement>('[data-bar-volume]');
  let volumeShown = 0;
  // The record's own sounds (needle, surface crackle) play at the music's volume: YouTube's 0–100 as 0–1, none when muted.
  const loud = () => (muted ? 0 : level / 100);
  function showVolume() {
    if (!volume) return;
    const v = muted ? 0 : level;
    volume.value = String(v);
    volume.style.setProperty('--p', `${v}%`);
  }
  showVolume();
  volume?.addEventListener('input', () => {
    level = Number(volume.value);
    volume.style.setProperty('--p', `${level}%`);
    try { localStorage.setItem(VOLUME_KEY, String(level)); } catch {}
    if (muted && level > 0) setMuted(false);
    surfaceVolume(loud());
    if (player && wanted) { clearInterval(fade); player.setVolume(level); }
  });
  volume?.addEventListener('click', (e) => e.stopPropagation());
  const show = (i: number) => {
    if (i === current || !tracks[i]) return;
    const first = current < 0;
    current = i;
    if (title) title.textContent = tracks[i].title;
    // A new track slides in (not on load, not with reduced motion, not while the player's swipe slides it in).
    if (!first && title && !card?.hasAttribute('data-swiping') && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      title.animate([{ opacity: 0, transform: 'translateY(0.4rem)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    // The queue's rows and the tracklist's play buttons: matched by their track number, not their order on the page.
    items.forEach((b) => b.setAttribute('aria-current', String(Number(b.dataset.barGo) === i)));
    canStep();
    if (onTab) tab(true);
  };
  show(0);
  // Which track is playing, by its video: YouTube's getPlaylistIndex() was one ahead (seen 2026-11-21: 1 on the first).
  const playing = () => tracks.findIndex((t) => t.id === player.getVideoData?.()?.video_id);
  // The bar follows the player twice a second: whichever way the track changed (next, the end of one, a skipped error).
  // A track YouTube refused can still be its "video" until the next one loads: the bar has moved on already.
  const tick = () => {
    const at = playing();
    if (!refused.has(at)) show(at);
    const d = player.getDuration(), t = player.getCurrentTime();
    if (d && seek) seek.max = String(Math.floor(d));
    if (!seeking && seek) { seek.value = String(Math.floor(t)); fill(); }
  };
  // How much of the progress line is filled (the bar's CSS draws it from --p).
  // Set on the card: the seek slider and the mini player's thin line both draw from it.
  // Also the position in words, for screen readers and the line's tooltip ("1:02 of 4:38").
  const fill = () => {
    if (!seek) return;
    const p = `${(100 * Number(seek.value)) / (Number(seek.max) || 1)}%`;
    card?.style.setProperty('--p', p);
    // The tracklist's row for this track fills as it plays (global.css).
    document.querySelector('.track-play[aria-current="true"]')?.closest<HTMLElement>('.track-row')?.style.setProperty('--track-p', p);
    const words = `${clock(Number(seek.value))} of ${clock(Number(seek.max))}`;
    seek.setAttribute('aria-valuetext', words);
    seek.title = words;
  };
  seek?.addEventListener('input', () => { seeking = true; fill(); });
  seek?.addEventListener('change', () => { seeking = false; player?.seekTo(Number(seek.value), true); });
  const ramp = (to: number, ms: number, done?: () => void) => {
    clearInterval(fade);
    const from = player.getVolume(), start = performance.now();
    fade = window.setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / ms);
      player.setVolume(Math.round(from + (to - from) * (to > from ? t * t : t))); // rises slowly at first
      if (t >= 1) { clearInterval(fade); done?.(); }
    }, 100);
  };
  const create = () => (ready ??= loadApi().then((YT) => new Promise((resolve) => {
    const box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
    const host = document.createElement('div');
    box.append(host);
    document.body.append(box);
    player = new YT.Player(host, {
      host: 'https://www.youtube-nocookie.com', width: 1, height: 1,
      playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0 },
      events: {
        onReady: () => {
          player.setVolume(0);
          if (muted) player.mute();
          player.cuePlaylist(tracks.map((t) => t.id));
          if (seek) seek.disabled = false;
          setInterval(tick, 500);
          resolve(player);
        },
        onStateChange: (e: { data: number }) => {
          if (e.data === PLAYING) {
            if (!wanted) return player.pauseVideo();
            if (waiting) { waiting = false; dropNeedle(700, loud()); began(); }
            say('');
            skipped = 0;
            tab(true);
            if (fadeMs) { ramp(level, fadeMs); fadeMs = 0; }
          }
          if (e.data === ENDED && playing() >= tracks.length - 1) end();
        },
        // A track YouTube won't play here: skip it (the last one ends the album); none playable: the record comes to rest
        // (2026-12-11: it kept turning in silence). The refused track: its place in the playlist, as the video can be missing or still the one
        // before (seen 2026-12-05).
        onError: () => {
          const at = player.getPlaylistIndex();
          const i = at >= 0 ? at : playing();
          refused.add(i);
          skipped++;
          for (const b of items) if (Number(b.dataset.barGo) === i) {
            b.dataset.refused = '';
            b.title = 'YouTube won’t play this track here';
            const len = b.querySelector('[data-bar-len]');
            if (len) len.textContent = 'Won’t play';
          }
          canStep();
          const last = i >= tracks.length - 1;
          if (refused.size >= tracks.length) return giveUp('YouTube won’t play this album here');
          if (tracks[i]) say(`“${tracks[i].title}” won’t play here${last ? '' : ', skipping'}`);
          if (last) { skipped = 0; end(); }
          else { show(step(i, 1)); player.nextVideo(); }
        },
      },
    });
  })));

  // The album's end: back to the first track, ready for the next play.
  const end = () => { wanted = false; tab(false); halt(); liftNeedle(loud()); player.cuePlaylist(tracks.map((t) => t.id)); };

  // No sound is coming: the record and the bar stop, and say why.
  const giveUp = (why: string) => {
    wanted = false;
    waiting = false;
    tab(false);
    clearInterval(fade);
    player?.setVolume(0);
    liftNeedle(0, true); // nothing was heard: no lift sound, just stop the crackle
    halt();
    say(why);
  };

  // Jumps to a track; the caller starts the sound first (the turntable's play), so it plays.
  const go = async (i: number) => {
    if (!tracks[i]) return;
    show(i);
    await create();
    player.playVideoAt(i);
  };

  return {
    go,
    next: () => go(step(current, 1)),
    // A few seconds in, or nothing playable before it: back to the start of the track; otherwise the one before.
    prev: () => {
      const i = step(current, -1);
      return player && (player.getCurrentTime() > 3 || i < 0) ? player.seekTo(0, true) : go(Math.max(0, i));
    },
    /** The player's swipe right: the playable track before, never a restart (nothing when there's none). */
    back: () => { const i = step(current, -1); if (i >= 0) go(i); },
    /** Keyboard ↑ / ↓: moves the bar's volume slider (also when it's hidden on phones), with all its rules. */
    volumeBy: (d: number) => {
      if (!volume) return;
      volume.value = String(Math.max(0, Math.min(100, level + d)));
      volume.dispatchEvent(new Event('input'));
      // The slider shows for a second, so the change is seen (it opens only on hover or focus otherwise).
      const capsule = volume.closest<HTMLElement>('.player-volume');
      capsule?.setAttribute('data-show', '');
      clearTimeout(volumeShown);
      volumeShown = window.setTimeout(() => capsule?.removeAttribute('data-show'), 1000);
    },
    /** Keyboard ← / →: a few seconds back or forward within the track (not past its end). */
    seekBy: (s: number) => { if (player) player.seekTo(Math.max(0, Math.min(player.getDuration() - 1, player.getCurrentTime() + s)), true); },
    async play(byUser: boolean) {
      if (!byUser && remembered() !== 'on') return;
      if (byUser) remember('on');
      // The needle goes down once the platter has spun up (RecordHero: 1.1 s), as loud as the music will be; the album
      // fades in under its crackle and the odd surface crackle stays under the music (silent while muted). An autoplay
      // waits for the sound: the record spins up and the needle drops when it starts (`began`).
      waiting = !byUser;
      if (byUser) dropNeedle(700, loud());
      wanted = true;
      // YouTube's script may never arrive (blocked in some countries, content blockers, offline): rather than spin in
      // silence, stop once it's clearly not coming.
      const loading = setTimeout(() => { if (wanted) giveUp('Couldn’t reach YouTube to play the album'); }, 12000);
      await create();
      clearTimeout(loading);
      if (!wanted) return;
      clearInterval(fade);
      player.setVolume(0);
      fadeMs = byUser ? RESUME_MS : FADE_IN_MS;
      player.playVideo();
      // No sound a few seconds into an autoplay: the browser said no (or YouTube is stuck loading, given up on after
      // 12 s). Say so and wait for a click; the record never moved.
      const asked = performance.now();
      const check = () => {
        const s = player.getPlayerState();
        // A press meanwhile (waiting cleared) is the listener's own start: it's no longer this autoplay's to give up.
        if (!wanted || !waiting || s === PLAYING) return;
        if ((s === BUFFERING || skipped) && performance.now() - asked < 12000) return void setTimeout(check, 1000); // still skipping refused tracks: wait too
        giveUp('Press play to hear the album');
      };
      if (!byUser) setTimeout(check, 3000);
    },
    /** Only after this browser pressed play before (and not after a remembered pause): a first visit waits at rest. */
    willAutoplay: () => remembered() === 'on',
    stop(byUser: boolean) {
      wanted = false;
      waiting = false;
      tab(false);
      if (byUser) remember('off');
      liftNeedle(loud());
      if (player) ramp(0, FADE_OUT_MS, () => player.pauseVideo());
    },
  };
}
