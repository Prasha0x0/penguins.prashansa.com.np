import { chapters, duration } from './src/scene/timeline.ts';
const domain = 'penguins.prashansa.com.np';
const repo = 'https://github.com/Prasha0x0/' + domain;
export const routes = ['/', '/lab/', '/paper/', '/about/'];
export default {
  name: 'Palmer field guide',
  slug: 'penguins',
  domain,
  worker: domain.replaceAll('.', '-'),
  author: 'Prashansa Tuladhar',
  description:
    'Trace a falling line through Palmer penguin measurements, then follow each species to see the line rise.',
  repo,
  licence: 'MIT',
  links: {
    Repository: repo,
    Portfolio: 'https://prashansa.com.np',
    Projects: 'https://wia.prashansa.com.np',
    Notebook:
      'https://colab.research.google.com/github/Prasha0x0/' +
      domain +
      '/blob/main/notebooks/penguins.ipynb',
    Data: repo + '/tree/main/data',
  },
  palette: {
    light: { paper: '#f6f5ee', ink: '#172b36', muted: '#4a5d64', line: '#8b9999' },
    dark: { paper: '#13252e', ink: '#faf5e9', muted: '#c6d1d0', line: '#70858d' },
  },
  accent: { light: '#934027', dark: '#ffc799' },
  classes: ['#2177a0', '#a25017', '#237962'],
  fonts: { display: 'Newsreader, Georgia, serif', body: 'Manrope, system-ui, sans-serif' },
  pages: { story: true, lab: true, paper: true, about: true },
  film: {
    duration,
    chapters: chapters.map((c, i) => ({
      id: c.still.split('/').pop().replace('.webp', ''),
      start: c.start,
      stillTime: [0, 5.5, 10.5, 19, 26.3][i],
      label: c.name,
      title: c.caption || c.name,
      detail: ['', '', 'Bill length increases to the right. Bill depth increases upwards.', '', ''][i],
      reading: c.alt,
    })),
    poster: { wide: 0, tall: 0, og: 0, card: 0 },
    loop: { length: 7 },
  },
};
