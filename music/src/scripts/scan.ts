// The camera and a barcode reader for "Add a record": the browser's own reader where it has one (Chrome and Brave on
// Android, Chrome on macOS), else the barcode-detector package (ZXing in WebAssembly), loaded only when the camera opens,
// its .wasm file served by the site (no CDN).
const FORMATS = ['ean_13', 'upc_a', 'ean_8', 'upc_e'];

type Reader = { detect(source: HTMLVideoElement): Promise<{ rawValue: string; format: string }[]> };

async function reader(): Promise<Reader> {
  const Native = (window as any).BarcodeDetector;
  if (Native && (await Native.getSupportedFormats?.().catch(() => []))?.includes('ean_13')) return new Native({ formats: FORMATS });
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasm }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ]);
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm : prefix + path) } });
  return new BarcodeDetector({ formats: FORMATS as any });
}

export const canScan = () => !!navigator.mediaDevices?.getUserMedia;

/**
 * Shows the back camera in `video` and reads it until a barcode is found (`onCode`, the camera already off) or the
 * returned function is called. `onError`: no camera, or it wasn't allowed.
 */
export function startScan(video: HTMLVideoElement, onCode: (code: string) => void, onError: (e: unknown) => void): () => void {
  let stopped = false;
  let stream: MediaStream | null = null;
  const stop = () => {
    stopped = true;
    stream?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
  (async () => {
    // The reader loads while the camera starts; the camera is kept first, so a reader that fails to load (offline, a
    // file gone after a deploy) still finds it here to turn off (review 2026-12-10: it stayed on).
    const loading = reader().catch(() => { throw Object.assign(new Error('The barcode reader didn’t load.'), { name: 'ReaderError' }); });
    loading.catch(() => {});
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    // Closed while the camera was starting: it goes straight off again.
    if (stopped) return stop();
    video.srcObject = stream;
    await video.play();
    const r = await loading;
    while (!stopped) {
      const [found] = await r.detect(video).catch(() => []);
      if (found && !stopped) {
        stop();
        // A UPC-A read as EAN-13 has a leading 0; Discogs lists it as printed, in 12 digits.
        return onCode(found.format === 'ean_13' && found.rawValue.length === 13 && found.rawValue.startsWith('0') ? found.rawValue.slice(1) : found.rawValue);
      }
      await new Promise((done) => setTimeout(done, 150));
    }
  })().catch((e) => {
    const asked = !stopped;
    stop();
    if (asked) onError(e);
  });
  return stop;
}
