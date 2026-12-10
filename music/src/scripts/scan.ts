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
    const [s, r] = await Promise.all([navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }), reader()]);
    stream = s;
    // Closed while the camera was starting: it goes straight off again.
    if (stopped) return stop();
    video.srcObject = s;
    await video.play();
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
