import lab from '../data/lab.json';
import {nearestBird,profileMeasures} from '../neighbor';
import tree from '../data/tree.json';
import { features, meanPreset, label, unit, display, px, py, type Species } from '../field';
import { predictTree } from '../../../src/penguins/tree';
import type { Measurements } from '../scene/bird';

const canvas = document.querySelector<HTMLCanvasElement>('#specimen')!;
const image = document.querySelector<HTMLImageElement>('#specimen-image')!;
const sliders = features.map((f) => document.getElementById(f) as HTMLInputElement);
const measurements: Measurements = meanPreset('Adelie');
let illustration: ReturnType<typeof import('../scene/specimen').mountSpecimen> | undefined;
let preset = 'Mean Adélie measurements';
const profiles=document.getElementById('specimen-profiles')!;
let fallback=false;
function profile(side:string,kind:string,m:Measurements){
  const g=profiles.querySelector('[data-profile="'+side+'"]')!,p=profileMeasures(m);
  g.setAttribute('data-kind',kind);g.setAttribute('transform','scale('+p.size+')');
  g.querySelector('.profile-bill')!.setAttribute('transform','translate(25 -131) scale('+p.bill+' '+p.depth+')');
  g.querySelector('.profile-wing')!.setAttribute('transform','translate(-7 -99) rotate(21) scale(1 '+p.flipper+')');
}
function showProfiles(){
  illustration?.dispose();illustration=undefined;fallback=true;
  image.hidden=true;canvas.hidden=true;profiles.removeAttribute('hidden');update();
}
function update() {
  const values = features.map((f) => measurements[f]);
  const result = predictTree(tree, values);
  const species = result.species as Species;
  sliders.forEach((slider, i) => {
    const f = features[i];
    const formatted = values[i].toFixed(1) + ' ' + unit(f);
    document.getElementById('value-' + f)!.textContent = formatted;
    slider.setAttribute('aria-valuetext', formatted);
  });
  const {row,distance:d}=nearestBird(measurements);
  illustration?.update(species,measurements,row);
  if(fallback){profile('left',species,measurements);profile('right',row.species,row);}
  document.getElementById('reference-caption')!.textContent='Bird '+row.id+' · recorded '+display(row.species);
  document.getElementById('reference-id')!.textContent='Bird '+row.id;
  for(const f of features){
    document.querySelector('[data-your="'+f+'"]')!.textContent=measurements[f].toFixed(1);
    document.querySelector('[data-reference="'+f+'"]')!.textContent=String(row[f]);
  }
  document.getElementById('specimen-caption')!.textContent=preset+' · predicted '+display(species);
  document.getElementById('prediction')!.textContent = display(species);
  for (const node of document.querySelectorAll<SVGGElement>('[data-node],[data-branch]')) {
    node.classList.toggle(
      'chosen',
      result.path.includes(Number(node.dataset.node ?? node.dataset.branch)),
    );
  }
  const path = document.getElementById('path')!;
  path.replaceChildren(
    ...result.path.slice(0, -1).map((id, i) => {
      const n = tree.nodes[id],
        f = features[n.feature_index!],
        li = document.createElement('li');
      li.textContent = label[f] + ' ≤ ' + Number(n.threshold!.toFixed(2)) + ' ' + unit(f) + '? ';
      const answer = document.createElement('b');
      answer.textContent = n.left === result.path[i + 1] ? 'Yes' : 'No';
      li.append(answer);
      return li;
    }),
  );
  document.getElementById('leaf')!.textContent =
    'Leaf ' +
    result.leaf +
    ' · ' +
    result.counts.map((n, i) => n + ' ' + display(tree.classes[i])).join(', ');
  document.getElementById('distance')!.textContent =
    (d > lab.distance.threshold
      ? 'This combination is farther from its nearest measured bird than is usual in this sample. '
      : 'Within the sample’s usual spacing. ') +
    'Nearest distance ' +
    d.toFixed(2) +
    ' in standardized measurements. Warning threshold ' +
    lab.distance.threshold.toFixed(2) +
    '.';
  const dot = document.getElementById('lab-point')!;
  dot.setAttribute('cx', String(px(measurements.bill_length_mm)));
  dot.setAttribute('cy', String(py(measurements.bill_depth_mm)));
}
function readSliders() {
  sliders.forEach((slider, i) => { measurements[features[i]] = slider.valueAsNumber; });
}
function setSliders(values: Measurements) {
  sliders.forEach((slider, i) => { slider.value = String(values[features[i]]); });
  readSliders();
}
function rememberSelection() {
  history.replaceState({ ...history.state, labSelection: { measurements, preset } }, '');
}
for (const slider of sliders) {
  slider.addEventListener('input', () => {
    readSliders();
    preset = 'Your measurements';
    update();
  });
  slider.addEventListener('change', rememberSelection);
}
for (const button of document.querySelectorAll<HTMLButtonElement>('.presets button'))
  button.addEventListener('click', () => {
    const mean = button.dataset.mean as Species | undefined;
    const bird = lab.birds.find((b) => b.id === Number(button.dataset.row));
    setSliders(mean ? meanPreset(mean) : bird!);
    preset = mean
      ? 'Mean ' + display(mean) + ' measurements'
      : 'Measured bird ' + bird!.id + ' · recorded ' + display(bird!.species);
    update();
    rememberSelection();
  });
async function mount() {
  try {
    const context = canvas.getContext('webgl2', {
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    if (!context || context.isContextLost()) {
      showProfiles();
      return;
    }
    const { mountSpecimen } = await import('../scene/specimen');
    illustration = mountSpecimen(canvas, context);
    update();
    image.hidden = true;
  } catch {showProfiles();}
}
canvas.addEventListener('webglcontextlost',showProfiles);
// Keep the starting plate until the visitor changes or restores a selection.
let requested = false;
function requestIllustration() {
  if (requested) return;
  requested = true;
  void mount();
}
document.querySelector('.instruments')?.addEventListener('input', requestIllustration);
document.querySelector('.presets')?.addEventListener('click', requestIllustration);

for (const fieldset of document.querySelectorAll<HTMLFieldSetElement>('.lab-grid fieldset'))
  fieldset.disabled = false;
function restoreSelection() {
  const saved = history.state?.labSelection as
    | { measurements: Measurements; preset: string }
    | undefined;
  setSliders(saved?.measurements ?? meanPreset('Adelie'));
  preset = saved?.preset ?? 'Mean Adélie measurements';
  update();
  if (saved) requestIllustration();
}
restoreSelection();

const table = document.querySelector<HTMLDetailsElement>('#measurements-table')!;
const tableBody = table.querySelector('tbody')!;
function fillTable() {
  if (!table.open || tableBody.hasChildNodes()) return;
  const rows = document.createDocumentFragment();
  for (const bird of lab.birds) {
    const row = document.createElement('tr');
    const id = document.createElement('th');
    id.scope = 'row';
    id.textContent = String(bird.id);
    row.append(id);
    for (const value of [display(bird.species), bird.bill_length_mm, bird.bill_depth_mm]) {
      row.insertCell().textContent = String(value);
    }
    rows.append(row);
  }
  tableBody.append(rows);
  table.querySelector<HTMLElement>('.table-wrap')!.hidden = false;
}
function openLinkedTable() {
  if (location.hash !== '#' + table.id) return;
  table.open = true;
  fillTable();
}
table.addEventListener('toggle', fillTable);
window.addEventListener('hashchange', openLinkedTable);
openLinkedTable();

// Browsers can restore native form values after dispatching pageshow.
window.addEventListener('pageshow', () => setTimeout(restoreSelection, 0));
