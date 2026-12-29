// Keep only the newest pending frame when rendering takes longer than playback.
export function createFilmRenderer(canvas: HTMLCanvasElement, onLoss: (reason: "software" | "context" | "startup") => void, allowSoftware=false) {
  const worker = new Worker(new URL('../scene/film-worker.ts', import.meta.url), { type: 'module' });
  canvas.classList.add('waiting-for-frame');
  const surface = canvas.transferControlToOffscreen();
  canvas.dataset.offscreen = 'true';
  const frame = { width: 1, height: 1, time: 0, dark: false, detail: 0.5, ratio: 0.8 };
  let busy = true,
    pending = false,
    disposed = false;
  function send() {
    pending = true;
    if (!busy && !disposed) {
      busy = true;
      pending = false;
      worker.postMessage(frame);
    }
  }
  worker.onmessage = ({ data }) => {
    if (disposed) return;
    if (data === 'lost' || data === 'software') {
      onLoss(data === 'software' ? 'software' : 'context');
      return;
    }
    if (data === 'drawn') {
      canvas.classList.remove('waiting-for-frame');
      canvas.dataset.drawn = 'true';
    }
    busy = false;
    if (pending) send();
  };
  worker.onerror = () => onLoss('startup');
  worker.postMessage({ canvas: surface, allowSoftware }, [surface]);
  return {
    seek(time: number) {
      frame.time = time;
      send();
    },
    resize(width: number, height: number) {
      Object.assign(frame, { width, height });
      send();
    },
    setTheme(dark: boolean) {
      frame.dark = dark;
      send();
    },
    setQuality(q: { pixelRatio: number; detail: number }) {
      frame.ratio = q.pixelRatio;
      frame.detail = q.detail;
      send();
    },
    dispose() {
      disposed = true;
      worker.terminate();
    },
  };
}
