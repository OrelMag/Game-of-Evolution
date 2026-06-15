import { CreatureRenderer } from './creature/renderer.js';
import { Genome } from './genome/genome.js';
import { PART_CODEBOOK, PART_NAMES } from './creature/traits.js';
import { PopulationSimulation } from './simulation/populationSimulation.js';

const renderer = new CreatureRenderer();
let founderGenome = _founderFromHash() ?? Genome.random();
let simulation = null;
let snapshots = [];
let currentSnapshot = null;
let selectedIndividual = null;

const elements = {
  run: document.getElementById('btn-run'),
  step: document.getElementById('btn-step'),
  randomize: document.getElementById('btn-randomize'),
  status: document.getElementById('run-status'),
  picker: document.getElementById('generation-picker'),
  grid: document.getElementById('population-grid'),
  pedigree: document.getElementById('pedigree-list'),
  detail: document.getElementById('individual-detail'),
  empty: document.getElementById('individual-empty'),
  canvas: document.getElementById('individual-canvas'),
};

_bindControls();
_bindTabs();
document.getElementById('ctrl-founder').value = founderGenome.sequence;
_runSimulation(false);

function _config() {
  return {
    generations: _number('ctrl-generations'),
    populationSize: _number('ctrl-population'),
    mutationRate: _number('ctrl-mutation') / 1000,
    recombinationRate: _number('ctrl-recombination') / 100,
    matingSystem: _value('ctrl-mating'),
    dominanceModel: _value('ctrl-dominance'),
    seed: _value('ctrl-seed') || 'evolution',
    selectionStrength: _number('ctrl-selection') / 100,
    environment: _value('ctrl-environment'),
    competitionEnabled: document.getElementById('ctrl-competition').checked,
    translocationRate: _number('ctrl-translocation') / 100,
    founderGenome,
  };
}

function _runSimulation(animate = true) {
  elements.run.disabled = true;
  elements.status.textContent = 'Simulating...';
  simulation = new PopulationSimulation(_config());
  snapshots = simulation.run();
  elements.picker.max = snapshots.length - 1;
  elements.picker.value = animate ? snapshots.length - 1 : 0;
  _showSnapshot(Number(elements.picker.value));
  elements.status.textContent = `${snapshots.length - 1} generations, ${_config().populationSize} individuals`;
  elements.run.disabled = false;
}

function _stepSimulation() {
  const nextGeneration = Math.min(Number(elements.picker.value) + 1, snapshots.length - 1);
  elements.picker.value = nextGeneration;
  _showSnapshot(nextGeneration);
}

function _showSnapshot(index) {
  currentSnapshot = snapshots[index];
  if (!currentSnapshot) return;
  const stats = currentSnapshot.stats;
  document.getElementById('summary-generation').textContent = stats.generation;
  document.getElementById('summary-fitness').textContent = stats.meanFitness.toFixed(3);
  document.getElementById('summary-heterozygosity').textContent = stats.observedHeterozygosity.toFixed(3);
  document.getElementById('summary-ne').textContent = stats.effectivePopulationSize.toFixed(1);
  document.getElementById('summary-variance').textContent = stats.phenotypeVariance.toFixed(0);
  _renderPopulation();
  _renderPedigree();
  _drawCharts();
  _renderFixationEvents();
}

function _renderPopulation() {
  elements.grid.innerHTML = '';
  for (const individual of currentSnapshot.representatives) {
    const card = document.createElement('button');
    card.className = 'population-card';
    card.dataset.individualId = individual.id;
    const canvas = document.createElement('canvas');
    canvas.width = 120;
    canvas.height = 146;
    renderer.renderPhenotype(individual.phenotype, canvas);
    const label = document.createElement('span');
    label.textContent = `#${individual.id} | fitness ${individual.fitness.toFixed(2)}`;
    card.append(canvas, label);
    card.addEventListener('click', () => _showIndividual(individual));
    elements.grid.appendChild(card);
  }
}

function _renderPedigree() {
  elements.pedigree.innerHTML = '';
  const previous = snapshots[Math.max(0, currentSnapshot.generation - 1)]?.population ?? [];
  const parentMap = new Map(previous.map(individual => [individual.id, individual]));
  for (const individual of currentSnapshot.representatives) {
    const row = document.createElement('button');
    row.className = 'pedigree-row';
    const parents = individual.parentIds.length === 0
      ? 'founder population'
      : individual.parentIds.map(id => `#${id}`).join(' + ');
    row.innerHTML = `<strong>#${individual.id}</strong><span>${parents}</span><span>H=${individual.genome.heterozygosity().toFixed(3)}</span>`;
    row.addEventListener('click', () => _showIndividual(individual, parentMap));
    elements.pedigree.appendChild(row);
  }
}

function _showIndividual(individual, parentMap = null) {
  selectedIndividual = individual;
  elements.empty.classList.add('hidden');
  elements.detail.classList.remove('hidden');
  renderer.renderPhenotype(individual.phenotype, elements.canvas);
  document.getElementById('individual-title').textContent = `Individual #${individual.id}`;
  const parents = individual.parentIds.length
    ? individual.parentIds.map(id => parentMap?.has(id) ? `#${id}` : `#${id}`).join(', ')
    : 'Founders';
  document.getElementById('individual-meta').innerHTML = `
    <div class="meta-row"><span>Generation</span><strong>${individual.generation}</strong></div>
    <div class="meta-row"><span>Parents</span><strong>${parents}</strong></div>
    <div class="meta-row"><span>Relative reproductive fitness</span><strong>${individual.fitness.toFixed(3)}</strong></div>
    <div class="meta-row"><span>Observed heterozygosity</span><strong>${individual.genome.heterozygosity().toFixed(3)}</strong></div>
  `;
  const model = _value('ctrl-dominance');
  document.getElementById('expression-explanation').textContent = model === 'additive'
    ? 'Each homolog contributes equally to the expressed allele frequencies for every body module.'
    : `Heterozygous loci express the ${model[0].toUpperCase()} allele when present; homozygous loci are unchanged.`;
  _renderDiploidGenome(individual);
}

function _renderDiploidGenome(individual) {
  const container = document.getElementById('diploid-genome');
  container.innerHTML = '';
  for (let part = 0; part < PART_NAMES.length; part++) {
    const frequencies = individual.phenotype.expression.partFrequencies[part];
    const dominant = frequencies.gn >= frequencies.on && frequencies.gn >= frequencies.dn
      ? ['G', 0, frequencies.gn]
      : frequencies.on >= frequencies.dn
        ? ['O', 1, frequencies.on]
        : ['D', 2, frequencies.dn];
    const row = document.createElement('div');
    row.className = 'diploid-part';
    row.innerHTML = `
      <span class="diploid-name">${PART_NAMES[part]}</span>
      <span class="haplotype">${_colorSequence(individual.genome.haplotypeA.getSubstring(part))}</span>
      <span class="haplotype">${_colorSequence(individual.genome.haplotypeB.getSubstring(part))}</span>
      <span class="expression">${PART_CODEBOOK[part][dominant[1]]} ${Math.round(dominant[2] * 100)}%</span>
    `;
    container.appendChild(row);
  }
}

function _colorSequence(sequence) {
  return [...sequence].map(allele => `<b class="${allele.toLowerCase()}">${allele}</b>`).join('');
}

function _drawCharts() {
  const data = snapshots.slice(0, currentSnapshot.generation + 1);
  _drawLineChart(document.getElementById('allele-chart'), data, [
    { color: '#4ade80', value: snapshot => snapshot.stats.overallAlleleFrequencies.G, label: 'G' },
    { color: '#fb923c', value: snapshot => snapshot.stats.overallAlleleFrequencies.O, label: 'O' },
    { color: '#a78bfa', value: snapshot => snapshot.stats.overallAlleleFrequencies.D, label: 'D' },
  ]);
  const maxFitness = Math.max(1, ...data.map(snapshot => snapshot.stats.meanFitness));
  _drawLineChart(document.getElementById('fitness-chart'), data, [
    { color: '#5b8af5', value: snapshot => snapshot.stats.meanFitness / maxFitness, label: 'relative fitness' },
    { color: '#e879f9', value: snapshot => snapshot.stats.observedHeterozygosity, label: 'heterozygosity' },
  ]);
}

function _drawLineChart(canvas, data, lines) {
  const rect = canvas.getBoundingClientRect();
  const width = canvas.width = Math.max(300, Math.floor(rect.width));
  const height = canvas.height = Math.max(140, Math.floor(rect.height));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#2a3050';
  for (let i = 0; i <= 4; i++) {
    const y = 12 + i * (height - 38) / 4;
    ctx.beginPath();
    ctx.moveTo(34, y);
    ctx.lineTo(width - 12, y);
    ctx.stroke();
  }
  for (const [lineIndex, line] of lines.entries()) {
    ctx.strokeStyle = line.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    data.forEach((snapshot, index) => {
      const x = 34 + index * (width - 46) / Math.max(1, data.length - 1);
      const y = 12 + (1 - Math.max(0, Math.min(1, line.value(snapshot)))) * (height - 38);
      index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = line.color;
    ctx.font = '11px Segoe UI';
    ctx.fillText(line.label, 40 + lineIndex * 110, height - 8);
  }
}

function _renderFixationEvents() {
  const events = snapshots
    .slice(0, currentSnapshot.generation + 1)
    .flatMap(snapshot => snapshot.stats.fixationEvents.map(event => ({ ...event, generation: snapshot.generation })));
  const container = document.getElementById('fixation-events');
  container.innerHTML = events.length === 0
    ? '<p class="science-note">No alleles have fixed or been lost yet.</p>'
    : events.slice(-30).reverse().map(event =>
      `<div class="event-row"><strong>Gen ${event.generation}</strong> ${event.allele} ${event.type} at locus ${event.locus + 1}</div>`
    ).join('');
}

function _bindControls() {
  const displays = [
    ['ctrl-generations', 'val-generations', value => value],
    ['ctrl-population', 'val-population', value => value],
    ['ctrl-mutation', 'val-mutation', value => `${(value / 10).toFixed(1)}%`],
    ['ctrl-recombination', 'val-recombination', value => `${Number(value).toFixed(1)}%`],
    ['ctrl-selection', 'val-selection', value => `${value}%`],
    ['ctrl-translocation', 'val-translocation', value => `${value}%`],
  ];
  for (const [inputId, displayId, format] of displays) {
    const input = document.getElementById(inputId);
    input.addEventListener('input', () => {
      document.getElementById(displayId).textContent = format(input.value);
    });
  }
  elements.run.addEventListener('click', () => _runSimulation(true));
  elements.step.addEventListener('click', _stepSimulation);
  elements.randomize.addEventListener('click', () => {
    founderGenome = Genome.random();
    document.getElementById('ctrl-founder').value = founderGenome.sequence;
    _runSimulation(false);
  });
  document.getElementById('btn-apply-founder').addEventListener('click', () => {
    founderGenome = Genome.fromString(document.getElementById('ctrl-founder').value);
    document.getElementById('ctrl-founder').value = founderGenome.sequence;
    window.location.hash = `g=${founderGenome.sequence}`;
    _runSimulation(false);
  });
  elements.picker.addEventListener('input', () => _showSnapshot(Number(elements.picker.value)));
  window.addEventListener('resize', () => currentSnapshot && _drawCharts());
}

function _bindTabs() {
  for (const button of document.querySelectorAll('[data-view]')) {
    button.addEventListener('click', () => {
      document.querySelectorAll('[data-view]').forEach(tab => tab.classList.toggle('active', tab === button));
      document.querySelectorAll('.workspace-view').forEach(view =>
        view.classList.toggle('active', view.id === button.dataset.view)
      );
      if (button.dataset.view === 'charts-view') _drawCharts();
    });
  }
}

function _number(id) {
  return Number(document.getElementById(id).value);
}

function _value(id) {
  return document.getElementById(id).value;
}

function _founderFromHash() {
  if (!window.location.hash.startsWith('#g=')) return null;
  try {
    return Genome.fromString(window.location.hash.slice(3));
  } catch {
    return null;
  }
}
