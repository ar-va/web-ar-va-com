// The photo cropper's maths (settings → Photo, accounts step 5): a picture on a square stage that it always covers,
// moved by dragging and zoomed around a point; the stage's square (its circle shows what the avatar keeps) is what's
// saved. No browser APIs, so it's tested on its own (music/tests/crop.test.js).

/** The picture's own size, the stage's side (CSS px), the zoom (1 = just covering the stage) and where its top-left
 *  corner sits on the stage. */
export interface View { w: number; h: number; stage: number; zoom: number; x: number; y: number }

export const MAX_ZOOM = 4;

/** How much the picture is scaled on the stage. */
export const scaleOf = (v: View) => Math.max(v.stage / v.w, v.stage / v.h) * v.zoom;

/** Moved back so the picture covers the whole stage. */
export function clampView(v: View): View {
  const s = scaleOf(v);
  return { ...v, x: Math.min(0, Math.max(v.stage - v.w * s, v.x)), y: Math.min(0, Math.max(v.stage - v.h * s, v.y)) };
}

/** A new picture: just covering the stage, centred. */
export function startView(w: number, h: number, stage: number): View {
  const s = Math.max(stage / w, stage / h);
  return { w, h, stage, zoom: 1, x: (stage - w * s) / 2, y: (stage - h * s) / 2 };
}

/** Zoomed to `zoom` (kept between 1 and MAX_ZOOM) around a point on the stage, which stays where it is. */
export function zoomTo(v: View, zoom: number, px = v.stage / 2, py = v.stage / 2): View {
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom));
  const k = scaleOf({ ...v, zoom: z }) / scaleOf(v);
  return clampView({ ...v, zoom: z, x: px - (px - v.x) * k, y: py - (py - v.y) * k });
}

/** The square of the picture inside the stage, in the picture's own pixels (drawImage's source). */
export function cropRect(v: View) {
  const s = scaleOf(v);
  return { sx: -v.x / s, sy: -v.y / s, size: v.stage / s };
}
