import config from '../../site.config.mjs';
const root = document.documentElement;
const themeButton = document.querySelector<HTMLButtonElement>('#theme-toggle');
const motionButton = document.querySelector<HTMLButtonElement>('#still-toggle');
const menu = document.querySelector<HTMLDetailsElement>('.mobile-menu');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const darkScheme = matchMedia('(prefers-color-scheme: dark)');
const themeKey = config.slug + '-theme';
const motionKey = config.slug + '-still';
const playButtons = document.querySelectorAll<HTMLButtonElement>('[data-play-motion]');
// '1' pauses, '0' plays, null follows the system setting.
let motion: string | null = null;
try { motion = localStorage.getItem(motionKey); } catch { /* Follow the system. */ }

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* Keep the choice for this page. */ }
}

function nextTheme() {
  if (root.dataset.theme === 'light') return 'dark';
  if (root.dataset.theme === 'dark') return 'system';
  return 'light';
}

function showTheme() {
  const current = root.dataset.theme ?? 'system';
  const label = `Theme: ${current}. Switch to ${nextTheme()} theme`;
  if (themeButton) {
    themeButton.hidden = false;
    themeButton.setAttribute('aria-label', label);
    themeButton.title = label;
  }
  const dark = current === 'dark' || (current === 'system' && darkScheme.matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? config.palette.dark.paper : config.palette.light.paper);
}

function labelMotion(stopped: boolean) {
  if (!motionButton) return;
  const label = stopped ? 'Resume automatic motion' : 'Stop page motion and film';
  motionButton.hidden = false;
  motionButton.setAttribute('aria-label', label);
  motionButton.title = label;
}

function showMotion() {
  const stopped = motion === '1';
  const still = stopped || (motion !== '0' && reduced.matches);
  root.toggleAttribute('data-motion-stopped', stopped);
  root.toggleAttribute('data-still', still);
  root.toggleAttribute('data-motion', motion === '0');
  for (const button of playButtons) button.hidden = !still;
  labelMotion(stopped);
  document.dispatchEvent(new CustomEvent('site:still', {detail: {still}}));
}

themeButton?.addEventListener('click', () => {
  const choice = nextTheme();
  if (choice === 'system') delete root.dataset.theme;
  else root.dataset.theme = choice;
  store(themeKey, choice === 'system' ? null : choice);
  showTheme();
});

function setMotion(choice: string | null) {
  motion = choice;
  store(motionKey, motion);
  showMotion();
}
motionButton?.addEventListener('click', () => setMotion(motion === '1' ? null : '1'));
document.addEventListener('site:resume-motion', () => setMotion(null));
playButtons.forEach(button => button.addEventListener('click', () => {
  setMotion(reduced.matches ? '0' : null);
  motionButton?.focus({ preventScroll: true });
}));

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu?.open) {
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }
});
document.addEventListener('click', event => {
  if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
});
matchMedia('(min-width: 860px)').addEventListener('change', () => {
  if (menu) menu.open = false;
});
darkScheme.addEventListener('change', showTheme);
reduced.addEventListener('change', showMotion);
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  try { motion = localStorage.getItem(motionKey); } catch { /* Keep the current choice. */ }
  showMotion();
});
showTheme();
showMotion();

const notes = document.querySelectorAll<HTMLDetailsElement>('details[data-reading-note]');
if (notes.length) {
  const margin = matchMedia('(min-width: 760px)');
  const syncNotes = () => {
    for (const note of notes) note.open = margin.matches;
  };
  syncNotes();
  margin.addEventListener('change', syncNotes);
  let previouslyOpen: boolean[] = [];
  window.addEventListener('beforeprint', () => {
    previouslyOpen = Array.from(notes, note => note.open);
    notes.forEach(note => { note.open = true; });
  });
  window.addEventListener('afterprint', () => {
    notes.forEach((note, index) => { note.open = previouslyOpen[index] ?? margin.matches; });
  });
}

