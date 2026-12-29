import "./caption.css";
import * as THREE from "three";
import { colonyFrame } from "./colony";
import { chapters, frameAt } from "./timeline";
import type { SceneData } from "./plot";
export interface FilmQuality {
  pixelRatio: number;
  detail: "low" | "high" | number;
}
export function createScene(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  data: SceneData,
  startLow = false,
) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
  });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const colony = colonyFrame(data);
  const caption =
    typeof document === "undefined" ? null : document.createElement("p");
  if (caption && "after" in canvas) {
    caption.className = "penguins-film-caption";
    canvas.after(caption);
  }
  let width = 0,
    height = 0,
    ratio = 1,
    low = startLow,
    lastTime = 0;
  function seek(time: number) {
    const frame = frameAt(time);
    lastTime = frame.t;
    if (caption && caption.textContent !== frame.caption)
      caption.textContent = frame.caption;
    colony.render(renderer, low, frame);
  }
  function resize(w: number, h: number) {
    w = Math.max(1, w);
    h = Math.max(1, h);
    const sampling = low ? 0.50 * ratio : ratio;
    if (w === width && h === height && renderer.getPixelRatio() === sampling)
      return;
    width = w;
    height = h;
    renderer.setPixelRatio(sampling);
    renderer.setSize(w, h, false);
    colony.resize(w / h);
    seek(lastTime);
  }
  function setQuality(q: FilmQuality) {
    low = q.detail === "low" || (typeof q.detail === "number" && q.detail < 1);
    ratio = THREE.MathUtils.clamp(q.pixelRatio, 0.35, 2);
    resize(width, height);
  }
  resize(
    ("clientWidth" in canvas && canvas.clientWidth) || canvas.width,
    ("clientHeight" in canvas && canvas.clientHeight) || canvas.height,
  );
  if (startLow) {
    // Prepare the survey materials while the poster covers the waiting canvas.
    // The climb combines the sky and the ice shelf in a single view.
    seek(chapters[1].start + 0.25);
    seek(0);
  }
  return {
    seek,
    resize,
    setQuality,
    setTheme(dark: boolean) {
      colony.setTheme(dark);
      seek(lastTime);
    },
    dispose() {
      caption?.remove();
      colony.dispose();
      renderer.dispose();
    },
  };
}
export async function loadData(): Promise<SceneData> {
  const [{ default: lab }, { default: simpson }] = await Promise.all([
    import("../data/lab.json"),
    import("../data/simpson.json"),
  ]);
  return { lab, simpson } as SceneData;
}
