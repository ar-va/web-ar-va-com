// Snow's flakes, drift and amount sliders (spec: claude-notes/specs/2026-12-09-snow-design.md). Loaded on every page by the
// Layout; it does nothing unless the Layout's pre-paint script set `data-snow` on <html> (a site that has snow, in
// season, with motion allowed). Nine flakes in ten fall behind the page (z-index −1: under sleeves, cards, buttons, over
// the page colour) and lag the scroll; the rest in front pass it. Those behind settle on the footer's top line into a
// drift (a canvas). Each flake is drawn once (lib/snow.ts `crystal`); a frame loop moves it (lib/snow.ts `step`), at
// most 60 times a second. The slider (Off, A little, More) shows the first flakes of each layer for its amount.
import { crystal, DRIFT, frontCount, paced, levelCookie, levelFill, newDrift, resample, settle, SNOW_LEVELS, snowLevel, step, swayX, type Flake } from '../lib/snow';
import { setSiteCookie } from './cookie';

const html = document.documentElement;
const between = (a: number, b: number) => a + Math.random() * (b - a);
const flakes: { f: Flake; el: HTMLElement; side: 'back' | 'front'; shown: boolean }[] = [];
let level = snowLevel(document.cookie);

function layer(side: 'back' | 'front', count: number, min: number, max: number, a0: number, a1: number, d0: number, d1: number, soft = false) {
  const box = document.querySelector<HTMLElement>(`.snow.${side}`) ?? document.body.appendChild(Object.assign(document.createElement('div'), { className: `snow ${side}` }));
  box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i++) {
    const el = document.createElement('span'), size = between(min, max), depth = between(d0, d1), fall = between(16, 30);
    el.className = soft ? 'flake soft' : 'flake';
    el.style.cssText = `width:${size}px;height:${size}px;opacity:${between(a0, a1)}`;
    el.innerHTML = crystal(Math.random);
    box.append(el);
    flakes.push({ el, side, shown: true, f: {
      x: between(0, innerWidth), y: between(-40, innerHeight), size, depth, lands: side === 'back',
      vy: ((innerHeight + 80) / fall) * (0.6 + 0.4 * Math.min(depth, 1)),
      sway: between(8, 34), swayT: between(3, 7), phase: between(0, 7), rot: between(0, 360),
      spin: ((Math.random() < 0.5 ? -1 : 1) * between(60, 300)) / fall,
    } });
  }
}

// The drift: a canvas strip standing on the footer's top line, its heights in `drift`.
const footer = document.querySelector<HTMLElement>('body > footer');
let canvas: HTMLCanvasElement | null = null, drift = new Float32Array(0), dirty = false;

function fit() {
  if (!canvas || !footer) return;
  const w = footer.clientWidth, dpr = devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(DRIFT.H * dpr);
  drift = drift.length ? resample(drift, w) : newDrift(w, Math.random);
  dirty = true;
}

function draw() {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  const dpr = devicePixelRatio || 1, w = canvas.width / dpr, H = DRIFT.H, dark = html.classList.contains('dark');
  const token = (name: string) => getComputedStyle(html).getPropertyValue(name).trim();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, H);
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let i = 0; i < drift.length; i++) ctx.lineTo(i * DRIFT.COL, H - drift[i]);
  ctx.lineTo(w, H);
  ctx.closePath();
  // Dark: Moonlight, half seen (2026-12-10: a near-white edge on the footer outshone the page).
  ctx.globalAlpha = dark ? 0.5 : 1;
  ctx.fillStyle = dark ? token('--color-zinc-300') : '#fff';
  ctx.fill();
  if (!dark) {
    // On the light page white alone wouldn't show: a faint edge along the top.
    ctx.beginPath();
    for (let i = 0; i < drift.length; i++) ctx[i ? 'lineTo' : 'moveTo'](i * DRIFT.COL, H - drift[i] + 0.5);
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = token('--color-zinc-400');
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  dirty = false;
}

// One loop at most, only while snow is on and motion is allowed: switched off, or reduced motion turned on with the
// page open (CSS hides the snow then), the frames stop.
const still = matchMedia('(prefers-reduced-motion: reduce)');
let running = false, last = 0, next = 0, lastScroll = 0;
function frame(t: number) {
  if (html.dataset.snow !== 'on' || still.matches) { running = false; return; }
  requestAnimationFrame(frame);
  // About 60 moves a second: every other frame at 120 Hz, four in five at 75 Hz.
  const due = paced(t, next);
  if (due === null) return;
  next = due;
  const dt = Math.min(0.05, (t - last) / 1000), dy = scrollY - lastScroll;
  last = t;
  lastScroll = scrollY;
  const view = { w: innerWidth, h: innerHeight };
  const box = canvas && footer ? footer.getBoundingClientRect() : null;
  const ground = box && box.top > 0 && box.top < view.h ? { left: box.left, top: box.top, drift } : null;
  for (const { f, el, shown } of flakes) {
    if (!shown) continue;
    const col = step(f, dt, dy, ground, view, Math.random);
    if (col !== null) { settle(drift, col, f.size); dirty = true; }
    el.style.transform = `translate(${swayX(f).toFixed(1)}px,${f.y.toFixed(1)}px) rotate(${f.rot.toFixed(1)}deg)`;
  }
  if (dirty) draw();
}
function run() {
  if (running) return;
  running = true;
  lastScroll = scrollY;
  requestAnimationFrame((t) => { last = next = t; frame(t); });
}

let built = false;
function show() {
  const on = html.dataset.snow === 'on';
  // Once per page: a page restored from the back-forward cache keeps its flakes and its drift.
  if (on && !built) {
    built = true;
    // As many as the most snow shows (the slider's last stop), no more.
    const most = SNOW_LEVELS[SNOW_LEVELS.length - 1].count, ahead = frontCount(most);
    layer('back', most - ahead, 5, 12, 0.35, 0.65, 0.35, 0.8);
    // In front, in the order fewer flakes keep them: a soft one, the near one, another soft one.
    if (ahead > 0) layer('front', 1, 22, 34, 0.18, 0.32, 1.3, 1.5, true);
    if (ahead > 1) layer('front', 1, 12, 16, 0.5, 0.75, 1.15, 1.3);
    if (ahead > 2) layer('front', 1, 22, 34, 0.18, 0.32, 1.3, 1.5, true);
    if (footer) {
      canvas = Object.assign(document.createElement('canvas'), { className: 'snow-pile' });
      canvas.setAttribute('aria-hidden', 'true');
      footer.prepend(canvas);
      fit();
      addEventListener('resize', fit);
      document.addEventListener('themechange', () => { dirty = true; draw(); });
    }
  }
  if (on && !still.matches) run();
  apply();
}

// The amount: the first flakes of each layer, the sliders and settings' line in step.
function apply() {
  const { name, count } = SNOW_LEVELS[level], front = frontCount(count);
  let back = 0, ahead = 0;
  for (const flake of flakes) {
    flake.shown = flake.side === 'back' ? back++ < count - front : ahead++ < front;
    flake.el.style.display = flake.shown ? '' : 'none';
  }
  for (const s of document.querySelectorAll<HTMLInputElement>('[data-snow-level]')) {
    s.value = String(level);
    s.setAttribute('aria-valuetext', name);
    s.style.setProperty('--p', `${levelFill(level)}%`);
  }
  for (const v of document.querySelectorAll('[data-snow-row] [data-row-value]')) v.textContent = name;
}

if (html.dataset.snow) {
  for (const s of document.querySelectorAll<HTMLInputElement>('[data-snow-level]')) {
    s.addEventListener('input', () => {
      level = Number(s.value);
      setSiteCookie('snow', levelCookie(level));
      html.dataset.snow = level ? 'on' : 'off';
      show();
    });
  }
  still.addEventListener('change', show);
  // A page kept by the back-forward cache comes back as it was left: switched since (on another page), it follows.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    level = snowLevel(document.cookie);
    html.dataset.snow = level ? 'on' : 'off';
    show();
  });
  show();
}
