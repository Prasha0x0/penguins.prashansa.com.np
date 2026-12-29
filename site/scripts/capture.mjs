import { mkdir, mkdtemp, rm, stat, copyFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import config from '../site.config.mjs';
import { withBrowser } from './preview.mjs';
const {
  values,
  positionals: [mode],
} = parseArgs({ options: { out: { type: 'string' } }, allowPositionals: true });
if (!['card', 'stills', 'sheet'].includes(mode)) throw Error('Choose card, stills or sheet');
const dir = resolve(
  values.out ?? (mode === 'card' ? 'reports/card' : mode === 'sheet' ? 'reports' : 'public'),
);
await mkdir(dir, { recursive: true });
const { film } = config;
await withBrowser(
  async (origin, browser) => {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 750 },
      deviceScaleFactor: 1,
    });
    await page.goto(origin + '/?film=0');
    await page.waitForFunction(() => window.__film);
    await page.evaluate(() => {
      // Use a constructed stylesheet so the site's CSP can stay in effect.
      const styles = new CSSStyleSheet();
      styles.replaceSync(`
        .film-poster, .film-stills, .film-screen::before,
        .film-copy, .mast[data-film-header], .transport {
          visibility: hidden !important;
        }
      `);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, styles];
    });
    const art = page.locator(film.capture ?? '.film-art');
    await art.evaluate((el) => {
      Object.assign(el.style, {
        position: 'fixed',
        inset: '0',
        height: '100vh',
        width: '100vw',
        zIndex: '20',
        boxSizing: 'border-box',
        margin: '0',
        minWidth: '0',
        minHeight: '0',
        maxWidth: 'none',
        maxHeight: 'none',
      });
      if (getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)')
        el.style.backgroundColor = 'var(--film-ground)';
      el.parentElement.style.isolation = 'auto';
    });
    async function size(width, height) {
      await page.setViewportSize({ width, height });
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      );
    }
    async function frame(t) {
      await page.evaluate(async (t) => {
        await window.__film.seek(t);
        if (document.querySelector('#film').dataset.tier !== 'scene')
          throw Error('Capture requires the real scene');
      }, t);
      return art.screenshot({ timeout: 10000 });
    }
    if (mode === 'stills') {
      await mkdir(join(dir, 'film'), { recursive: true });
      async function save(t, w, h, path) {
        await size(w, h);
        const dest = join(dir, path);
        await sharp(await frame(t)).toFile(dest);
        if (dir === resolve('public')) {
          await mkdir('dist/film', { recursive: true });
          await copyFile(dest, join('dist', path));
        }
      }
      for (const c of film.chapters) {
        await save(c.stillTime, 1200, 750, 'film/' + c.id + '.webp');
        await save(c.stillTime, 640, 1384, 'film/' + c.id + '-portrait.webp');
      }
      await save(film.poster.wide, 1440, 900, 'film/wide.webp');
      await save(film.poster.tall, 640, 1384, 'film/tall.webp');
      await save(film.poster.og, 1200, 630, 'og.png');
      if(dir===resolve('public')){
        await copyFile('public/og.png','../figures/social.png');
        await sharp('public/film/species-fits.webp').jpeg({quality:91}).toFile('../figures/species-fits.jpg');
        const tiles=await Promise.all(film.chapters.map(async(c,i)=>({
          input:await sharp('public/film/'+c.id+'.webp').resize(320,200).png().toBuffer(),left:320*i,top:0
        })));
        await sharp({create:{width:320*tiles.length,height:200,channels:3,background:'#172b36'}})
          .composite(tiles).jpeg({quality:90}).toFile('../figures/film-sequence.jpg');
      }
    } else if (mode === 'sheet') {
      await size(480, 300);
      const tiles = [];
      for (let i = 0; i < 12; i++)
        tiles.push({
          input: await sharp(await frame((film.duration * i) / 12))
            .resize(240, 150)
            .png()
            .toBuffer(),
          left: (i % 4) * 240,
          top: Math.floor(i / 4) * 150,
        });
      await sharp({ create: { width: 960, height: 450, channels: 3, background: '#172420' } })
        .composite(tiles)
        .png()
        .toFile(join(dir, 'film-sheet.png'));
    } else {
      const { length } = film.loop;
      if (!(length >= 6 && length <= 8)) throw Error('Card loop must last 6 to 8 seconds');
      await size(1600, 1000);
      await sharp(await frame(film.poster.card))
        .webp({ quality: 83 })
        .toFile(join(dir, 'poster.webp'));
      await size(960, 600);
      const temp = await mkdtemp(join(tmpdir(), 'film-frames-'));
      const fps = 24;
      try {
        for (let i = 0; i < Math.round(length * fps); i++)
          await sharp(await frame(film.duration * i / (Math.round(length * fps) - 1)))
            .png()
            .toFile(join(temp, String(i).padStart(4, '0') + '.png'));
        const input = [
          '-y',
          '-loglevel',
          'error',
          '-framerate',
          String(fps),
          '-i',
          join(temp, '%04d.png'),
          '-an',
        ];
        execFileSync('ffmpeg', [
          ...input,
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          join(dir, 'loop.mp4'),
        ]);
        execFileSync('ffmpeg', [
          ...input,
          '-vf',
          'fps=12,scale=480:300',
          '-c:v',
          'libwebp_anim',
          '-quality',
          '65',
          '-loop',
          '0',
          join(dir, 'loop.webp'),
        ]);
        for (const [name, max] of [
          ['poster.webp', 300000],
          ['loop.mp4', 2000000],
          ['loop.webp', 2500000],
        ]) {
          const { size } = await stat(join(dir, name));
          console.log(name, size);
          if (size >= max) throw Error(name + ' exceeds its size limit');
        }
      } finally {
        await rm(temp, { recursive: true, force: true });
      }
    }
  },
  ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
);
