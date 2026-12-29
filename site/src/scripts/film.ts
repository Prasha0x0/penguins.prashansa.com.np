import config from '../../site.config.mjs';

interface Scene {
  seek(seconds: number): void;
  resize(w: number, h: number): void;
  dispose(): void;
  setTheme?(dark: boolean): void;
  setQuality?(q: { pixelRatio: number; detail: number }): void;
}
declare global {
  interface Window {
    __film?: { seek(seconds: number): Promise<void> };
  }
}
const root = document.querySelector<HTMLElement>('#film')!;
const art = root.querySelector<HTMLElement>('.film-art')!;
const stills = art.querySelector<HTMLElement>('.film-stills')!;
const button = root.querySelector<HTMLButtonElement>('[data-play]')!;
const range = root.querySelector<HTMLInputElement>('input')!;
const label = root.querySelector('output')!;
const scrub = root.querySelector<HTMLElement>('.scrub')!;
const openingStill = root.querySelector<HTMLElement>('.film-static')!;
const cues = [...root.querySelectorAll<HTMLElement>('.film-cue')];
const { duration, chapters } = config.film;
const parameter = new URLSearchParams(location.search).get('film');
const capture = parameter !== null && parameter.trim() !== '' && Number.isFinite(Number(parameter));
const wrap = (t: number) => ((t % duration) + duration) % duration;
const key = config.slug + '-film';
function saved(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
let held = capture,
  paused = saved(key) === 'paused';
let time = capture ? wrap(Number(parameter)) : 0,
  visible = false,
  ready = false,
  left = false;
let fallback = parameter === 'stills',
  building = false,
  generation = 0;
let canvas: HTMLCanvasElement | undefined, scene: Scene | undefined;
let raf = 0,
  previous = 0,
  lastDraw = 0,
  releaseTimer = 0,
  controlTime = -1,
  samples = 0,
  sampleTotal = 0,
  tier = 0;
const phone = matchMedia('(max-aspect-ratio: 5/6)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const scheme = matchMedia('(prefers-color-scheme:dark)');
const dark = () =>
  document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : scheme.matches;
const active = () => ready && visible && !left && !document.hidden;
const motionStopped = () => document.documentElement.hasAttribute('data-motion-stopped');
const playing = () => !paused && !held && !motionStopped();
let current = -1;
let dataPromise: Promise<import('../scene/plot').SceneData> | undefined;
function updateCopy() {
  const i = chapters.findLastIndex((c) => time >= c.start);
  if (current !== i) {
    current = i;
    root.dataset.chapter = String(i);
    cues.forEach((cue, j) => (cue.hidden = j !== i));
    label.textContent = chapters[i].label;
  }
  if (stills.childElementCount) {
    const next = (i + 1) % chapters.length;
    const end = next === 0 ? duration : chapters[next].start;
    const fade = Math.min(0.35, (end - chapters[i].start) / 2);
    const blend = reduced.matches ? 0 : Math.max(0, 1 - (end - time) / fade);
    const posterTime = phone.matches ? config.film.poster.tall : config.film.poster.wide;
    for (const [j, img] of Array.from(stills.querySelectorAll('img')).entries()) {
      const poster = j === 0 && posterTime === chapters[0].start;
      let opacity = 0;
      if (!poster) {
        if (j === i) opacity = next === 0 && posterTime === 0 ? 1 - blend : 1;
        else if (j === next) opacity = blend;
      }
      // The first still is already the poster. Fetch later plates near their cues.
      if (!poster && (j === i || (j === next && end - time < 1.5)) && !img.hasAttribute('src')) {
        const source = img.parentElement?.querySelector('source');
        if (source?.dataset.srcset) source.srcset = source.dataset.srcset;
        img.src = img.dataset.src!;
      }
      const level = String(Math.round(opacity * 1000) / 1000);
      if (img.style.opacity !== level) img.style.opacity = level;
      img.style.zIndex = j === next ? '2' : '1';
    }
  }
  range.value = String(time);
  const tenth = Math.floor(time * 10);
  if (tenth === controlTime) return;
  controlTime = tenth;
  range.setAttribute('aria-valuetext', time.toFixed(1) + ' seconds, ' + chapters[i].label);
}
function release() {
  generation++;
  samples = sampleTotal = 0;
  const old = scene;
  scene = undefined;
  const oldCanvas = canvas;
  canvas = undefined;
  oldCanvas?.remove();
  try {
    old?.dispose();
  } catch {
    /* The context may already be lost. */
  }
  const gl = oldCanvas && !oldCanvas.dataset.offscreen ? oldCanvas.getContext('webgl2') : null;
  if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
  delete root.dataset.tier;
  if (!fallback) delete window.__film;
}
type FallbackReason = 'requested' | 'software' | 'context' | 'startup' | 'slow';
function useStills(reason: FallbackReason) {
  root.dataset.fallback = reason;
  fallback = true;
  if (!stills.childElementCount)
    for (const chapter of chapters) {
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.dataset.src = '/film/' + chapter.id + '.webp';
      const picture = document.createElement('picture');
      if (stills.dataset.portraits?.split(' ').includes(chapter.id)) {
        const source = document.createElement('source');
        source.media = phone.media;
        source.dataset.srcset = '/film/' + chapter.id + '-portrait.webp';
        picture.append(source);
      }
      picture.append(img);
      stills.append(picture);
    }
  release();
  root.dataset.tier = 'stills';
  updateCopy();
}
function draw() {
  try {
    scene?.seek(time);
  } catch {
    useStills('context');
  }
  updateCopy();
}
function configure() {
  if (!scene) return;
  try {
    scene.setQuality?.({
      pixelRatio: tier === 0 ? Math.min(1.5, devicePixelRatio) : 0.8,
      detail: tier < 2 ? 1 : 0.5,
    });
    scene.resize(art.clientWidth || 1, art.clientHeight || 1);
    scene.setTheme?.(dark());
    draw();
  } catch {
    useStills('context');
  }
}
async function build() {
  const ticket = generation;
  building = true;
  const fresh = document.createElement('canvas');
  let replacement: Scene | undefined;
  try {
    if(!capture && typeof fresh.transferControlToOffscreen === 'function'){
      const {createFilmRenderer}=await import('./film-renderer');
      if(ticket!==generation || !active())return;
      replacement = createFilmRenderer(fresh, (reason) => {
        if (canvas === fresh) {
          useStills(reason);
          sync();
        }
      }, parameter === 'worker');
    }else{
      if(!capture && parameter!=='worker'){
        const gl=fresh.getContext('webgl2',{alpha:false,antialias:false});
        if(!gl)throw Error('WebGL unavailable');
        const info=gl.getExtension('WEBGL_debug_renderer_info');
        if(/swiftshader|llvmpipe|software|softpipe|basic render/i.test(String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)))){
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          useStills('software');
          return;
        }
      }
      const {createScene,loadData}=await import('../scene/scene');
      const data=await (dataPromise??=loadData());
      if(ticket!==generation || !active())return;
      replacement=createScene(fresh,data);
    }
    if (ticket !== generation || !active()) return;
    scene = replacement;
    replacement = undefined;
    canvas = fresh;
    art.append(fresh);
    fresh.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      if (canvas === fresh) {
        useStills('context');
        sync();
      }
    });
    root.dataset.tier = 'scene';
    configure();
  } catch {
    if (ticket === generation) useStills('startup');
  } finally {
    if (replacement) replacement.dispose();
    building = false;
    sync();
  }
}
function animate(now: number) {
  raf = 0;
  if (!active() || !playing()) return;
  const dt = previous ? now - previous : 0;
  time = wrap(time + Math.min(100, dt) / 1000);
  previous = now;
  if (scene && dt > 0 && !capture) {
    samples++;
    sampleTotal += dt;
    if (samples >= 50) {
      if (sampleTotal / samples > 30) {
        tier++;
        if (tier >= 4) useStills('slow');
        else configure();
      }
      samples = 0;
      sampleTotal = 0;
    }
  }
  if (now - lastDraw >= (fallback ? 64 : tier < 3 ? 0 : 32)) {
    draw();
    lastDraw = now;
  }
  raf = requestAnimationFrame(animate);
}
function sync() {
  const action = playing() ? 'Pause' : 'Play';
  button.textContent = action;
  button.setAttribute('aria-label', action + ' film');
  if (!active() || !playing()) {
    cancelAnimationFrame(raf);
    raf = 0;
    previous = 0;
  }
  if (!active()) return;
  if (fallback) {
    if (!stills.childElementCount) useStills('requested');
    root.dataset.tier = 'stills';
  }
  if (!fallback && !scene && !building) {
    void build();
    return;
  }
  if ((scene || fallback) && button.hidden) {
    root.setAttribute('data-playback-ready', '');
    openingStill.hidden = true;
    scrub.hidden = button.hidden = button.disabled = range.disabled = false;
  }
  if ((scene || fallback) && playing() && !raf) raf = requestAnimationFrame(animate);
  if (parameter !== null && (scene || fallback))
    window.__film = {
      async seek(seconds) {
        if (!Number.isFinite(seconds)) throw Error('Expected finite seconds');
        held = true;
        time = wrap(seconds);
        sync();
        draw();
        if (fallback)
          await Promise.all(
            Array.from(stills.querySelectorAll('img'))
              .filter((img) => Number(img.style.opacity) > 0)
              .map((img) => img.decode()),
          );
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      },
    };
}
function toggle() {
  const play = !playing();
  paused = !play;
  held = false;
  try {
    if (paused) localStorage.setItem(key, 'paused');
    else localStorage.removeItem(key);
  } catch {}
  if (play && motionStopped()) document.dispatchEvent(new Event('site:resume-motion'));
  sync();
}
const transcript = root.querySelector<HTMLDetailsElement>('.transcript')!;
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && transcript.open) {
    transcript.open = false;
    transcript.querySelector('summary')?.focus();
  }
});
const mast = document.querySelector<HTMLElement>('[data-film-header]');
if (mast) {
  let edge: IntersectionObserver;
  new ResizeObserver(() => {
    edge?.disconnect();
    const height = mast.offsetHeight;
    edge = new IntersectionObserver(
      ([entry]) => {
        mast.toggleAttribute('data-past', entry.boundingClientRect.bottom <= height);
      },
      { rootMargin: '-' + height + 'px 0px 0px' },
    );
    edge.observe(root);
  }).observe(mast);
}
button.addEventListener('click', toggle);
document.addEventListener('keydown', (e) => {
  if (button.hidden || !visible || e.ctrlKey || e.metaKey || e.altKey) return;
  const pageFocus = e.target === document.body || e.target === document.documentElement;
  if (!pageFocus && (!(e.target instanceof Element) || !root.contains(e.target))) return;
  if (
    e.repeat ||
    e.target instanceof HTMLInputElement ||
    (!pageFocus && e.target !== root && e.key === ' ')
  )
    return;
  if (e.key === ' ' || e.key.toLowerCase() === 'k') {
    e.preventDefault();
    toggle();
  }
});
range.addEventListener('input', () => {
  time = Math.min(duration - 0.001, range.valueAsNumber);
  previous = 0;
  draw();
});
for (const mark of root.querySelectorAll<HTMLElement>('.marks span'))
  mark.style.left = (Number(mark.dataset.time) / duration) * 100 + '%';
new ResizeObserver(configure).observe(art);
new MutationObserver(configure).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-theme'],
});
scheme.addEventListener('change', configure);
document.addEventListener('site:still', sync);
document.addEventListener('visibilitychange', sync);
new IntersectionObserver(
  (entries) => {
    visible = entries.at(-1)!.intersectionRatio > 0;
    clearTimeout(releaseTimer);
    if (!visible) releaseTimer = window.setTimeout(() => {
      if (!visible && !fallback) release();
    }, 10000);
    sync();
  },
  { threshold: [0, 0.001] },
).observe(art);
window.addEventListener('pagehide', () => {
  left = true;
  release();
  sync();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    try { paused = localStorage.getItem(key) === 'paused'; } catch {}
  }
  left = false;
  sync();
});
function afterLoad() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const start = () => {
        ready = true;
        sync();
      };
      if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 1200 });
      else setTimeout(start, 40);
    }),
  );
}
if (document.readyState === 'complete') afterLoad();
else window.addEventListener('load', afterLoad, { once: true });
sync();
