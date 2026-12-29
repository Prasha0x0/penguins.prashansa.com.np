import assert from 'node:assert/strict';
import {duration} from '../src/scene/timeline.ts';
import { readdir } from 'node:fs/promises';
import { withBrowser } from './preview.mjs';
const module = (await readdir('dist/_astro')).find((name) => /^scene\..*\.js$/.test(name));
assert.ok(module, 'Build the film first');
await withBrowser(
  async (origin, browser) => {
    const page = await browser.newPage({
      viewport: { width: 960, height: 540 },
      reducedMotion: 'reduce',
    });
    await page.goto(origin + '/?film=stills');
    const times = await page.evaluate(async ({url, duration}) => {
      const { createScene, loadData } = await import(url);
      const canvas = document.createElement('canvas');
      canvas.width = 960;
      canvas.height = 540;
      const scene = createScene(canvas, await loadData(), true);
      scene.setQuality({ pixelRatio: 0.8, detail: 'low' });
      scene.resize(960, 540);
      const gl = canvas.getContext('webgl2'),
        pixel = new Uint8Array(4);
      function draw(t) {
        const start = performance.now();
        scene.seek(t);
        const submitted = performance.now();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        return { t, submit: submitted - start, elapsed: performance.now() - start };
      }
      const warmup = [0, 8, 14, 19, 24].map(draw);
      const times = Array.from({ length: 100 }, (_, i) => draw(i*duration/100)).sort((a, b) => a.elapsed - b.elapsed);
      scene.dispose();
      return {
        warmupMax: Math.max(...warmup.map((frame) => frame.elapsed)),
        median: times[49].elapsed,
        p95: times[94].elapsed,
        max: times.at(-1).elapsed,
        slowest: times.slice(-6).reverse(),
      };
    }, {url:'/_astro/'+module,duration});
    console.log('960 × 540, low quality, synchronized software WebGL (ms)', times);
    assert.ok(times.max < 60, 'A measured frame exceeded 60 ms');
  },
  ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
);
