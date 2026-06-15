import { CreatureRenderer } from './creature/renderer.js';
import { Genome } from './genome/genome.js';
import { DiploidGenome } from './genome/diploidGenome.js';
import { PART_CODEBOOK, PART_NAMES } from './creature/traits.js';
import { nameCreature } from './creature/namer.js';
import { PopulationSimulation } from './simulation/populationSimulation.js';
import { positionEntropy } from './simulation/populationStats.js';
import { closestSharedAncestor, lineagePath, sharedAncestorIds } from './simulation/pedigreeAnalysis.js';
import { AncestryView } from './ui/ancestryView.js';
import { HabitatBackground } from './ui/habitatBackground.js';
import { DiploidFounderEditor } from './ui/diploidFounderEditor.js';

const renderer = new CreatureRenderer();
let founderDiploid = _founderFromHash() ?? DiploidGenome.fromLegacy(Genome.random());
let simulation = null;
let snapshots = [];
let currentSnapshot = null;
let selectedIndividual = null;
let playbackGenerator = null;
let playbackState = 'idle';
let playbackTimer = null;
let breederIds = new Set();
let animationFrame = null;
let compareCandidate = null;

const elements = {
  run: document.getElementById('btn-run'),
  step: document.getElementById('btn-step'),
  pause: document.getElementById('btn-pause'),
  randomize: document.getElementById('btn-randomize'),
  status: document.getElementById('run-status'),
  picker: document.getElementById('generation-picker'),
  grid: document.getElementById('population-grid'),
  detail: document.getElementById('individual-detail'),
  empty: document.getElementById('individual-empty'),
  canvas: document.getElementById('individual-canvas'),
};

const habitatBackground = new HabitatBackground(document.getElementById('population-workspace'));
habitatBackground.setEnvironment('deepSea');
habitatBackground.setActive(true);

const ancestryView = new AncestryView({
  onSelect: individual => _showIndividual(individual),
});
const founderEditor = new DiploidFounderEditor();

_bindControls();
_bindTabs();
_startPlayback(false);

function _config() {
  const targetText = _value('ctrl-target-genome');
  const targetGenome = document.getElementById('ctrl-target-enabled').checked && targetText
    ? DiploidGenome.fromLegacy(Genome.fromString(targetText))
    : null;
  const biasAllele = _value('ctrl-mutation-bias');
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
    environmentSchedule: {
      source: _value('ctrl-environment'),
      target: _value('ctrl-env-target'),
      mode: _value('ctrl-env-mode'),
      timescale: _number('ctrl-env-timescale'),
    },
    competitionEnabled: document.getElementById('ctrl-competition').checked,
    fitnessPressures: {
      competitionEnabled: document.getElementById('ctrl-competition').checked,
      competitionStrength: 0.6,
      metabolismEnabled: document.getElementById('ctrl-metabolism').checked,
      metabolicBudget: _number('ctrl-metabolic-budget') / 100,
      metabolismStrength: 0.7,
      epistasisEnabled: document.getElementById('ctrl-epistasis').checked,
      epistasisStrength: 0.6,
      targetGenome,
      targetStrength: 0.7,
    },
    sexualSelection: {
      enabled: document.getElementById('ctrl-sexual-selection').checked,
      trait: _value('ctrl-ornament'),
    },
    mutationBias: biasAllele
      ? { allele: biasAllele, strength: _number('ctrl-bias-strength') / 100 }
      : null,
    demography: {
      enabled: document.getElementById('ctrl-demography').checked,
      carryingCapacity: _number('ctrl-carrying-capacity'),
      longevity: _number('ctrl-longevity'),
      matureAge: _number('ctrl-maturity'),
      fecundity: _number('ctrl-fecundity'),
    },
    migration: {
      subpopulations: _number('ctrl-subpopulations'),
      rate: _number('ctrl-migration') / 100,
    },
    reproductiveIsolation: {
      enabled: document.getElementById('ctrl-isolation').checked,
      threshold: _number('ctrl-isolation-threshold') / 100,
    },
    predator: {
      enabled: document.getElementById('ctrl-predator').checked,
      size: _number('ctrl-predator-size'),
    },
    translocationRate: _number('ctrl-translocation') / 100,
    founderGenome: founderDiploid.haplotypeA,
    initialGenomes: [founderDiploid],
  };
}

function _startPlayback(autoPlay = true) {
  clearTimeout(playbackTimer);
  elements.run.disabled = true;
  elements.pause.disabled = false;
  elements.pause.textContent = 'Pause';
  elements.status.textContent = autoPlay ? 'Running...' : 'Ready';
  simulation = new PopulationSimulation(_config());
  playbackGenerator = simulation.runGenerator();
  snapshots = [];
  selectedIndividual = null;
  ancestryView.clear();
  playbackState = autoPlay ? 'playing' : 'paused';
  _advancePlayback();
  if (!autoPlay) {
    elements.run.disabled = false;
    elements.pause.disabled = true;
  }
}

function _advancePlayback() {
  if (!playbackGenerator || playbackState === 'done') return;
  const result = playbackGenerator.next();
  if (result.done) {
    _finishPlayback();
    return;
  }
  snapshots.push(result.value);
  breederIds = new Set(result.value.population.map(individual => individual.id));
  ancestryView.setSnapshots(snapshots);
  elements.picker.max = snapshots.length - 1;
  elements.picker.value = snapshots.length - 1;
  _showSnapshot(snapshots.length - 1);

  if (document.getElementById('ctrl-manual-breeding').checked
      && result.value.generation < simulation.config.generations) {
    playbackState = 'paused';
    elements.pause.textContent = 'Resume';
    elements.status.textContent = 'Shift-click creatures to choose breeders, then Step or Resume';
    return;
  }

  if (playbackState === 'playing') {
    const delay = _number('ctrl-speed');
    if (delay === 0) {
      while (playbackState === 'playing') {
        const next = playbackGenerator.next();
        if (next.done) {
          _finishPlayback();
          break;
        }
        snapshots.push(next.value);
      }
      ancestryView.setSnapshots(snapshots);
      elements.picker.max = snapshots.length - 1;
      elements.picker.value = snapshots.length - 1;
      _showSnapshot(snapshots.length - 1);
    } else {
      playbackTimer = setTimeout(_advancePlayback, delay);
    }
  }
}

function _finishPlayback() {
  playbackState = 'done';
  elements.run.disabled = false;
  elements.pause.disabled = true;
  elements.status.textContent = `Complete: ${snapshots.length - 1} generations`;
}

function _stepSimulation() {
  if (!playbackGenerator || playbackState === 'done' || playbackState === 'idle') {
    _startPlayback(false);
    return;
  }
  clearTimeout(playbackTimer);
  _applyBreedingPool();
  playbackState = 'paused';
  elements.pause.textContent = 'Resume';
  _advancePlayback();
}

function _showSnapshot(index) {
  currentSnapshot = snapshots[index];
  if (!currentSnapshot) return;
  const stats = currentSnapshot.stats;
  const env = currentSnapshot.environmentState;
  habitatBackground.setTransition(env.source, env.target, env.blend);
  document.getElementById('summary-generation').textContent = stats.generation;
  document.getElementById('summary-fitness').textContent = stats.meanFitness.toFixed(3);
  document.getElementById('summary-heterozygosity').textContent = stats.observedHeterozygosity.toFixed(3);
  document.getElementById('summary-ne').textContent = stats.effectivePopulationSize.toFixed(1);
  document.getElementById('summary-variance').textContent = stats.phenotypeVariance.toFixed(0);
  document.getElementById('summary-age').textContent = stats.meanAge.toFixed(1);
  _renderPopulation();
  _renderPredators();
  _drawCharts();
  _renderFixationEvents();
  _renderNarration();
}

function _renderPredators() {
  const strip = document.getElementById('predator-strip');
  const grid = document.getElementById('predator-grid');
  const predators = currentSnapshot.predatorPopulation ?? [];
  strip.classList.toggle('hidden', predators.length === 0);
  grid.innerHTML = '';
  for (const predator of predators.slice(0, 12)) {
    const canvas = document.createElement('canvas');
    canvas.width = 54;
    canvas.height = 66;
    renderer.renderPhenotype(predator.phenotype, canvas);
    canvas.title = `${predator.id} fitness ${predator.fitness.toFixed(2)}`;
    grid.appendChild(canvas);
  }
}

function _renderNarration() {
  const current = currentSnapshot;
  const previous = snapshots[current.generation - 1];
  const fitnessDelta = previous ? current.stats.meanFitness - previous.stats.meanFitness : 0;
  const events = current.stats.fixationEvents.length;
  const environment = current.environmentState.blend > 0
    ? `${current.environmentState.source} to ${current.environmentState.target} (${Math.round(current.environmentState.blend * 100)}%)`
    : current.environmentState.source;
  document.getElementById('generation-narration').innerHTML =
    `<strong>Generation ${current.generation}</strong> | ${current.stats.populationSize} births | ` +
    `mean fitness ${fitnessDelta >= 0 ? '+' : ''}${fitnessDelta.toFixed(3)} | ` +
    `heterozygosity ${current.stats.observedHeterozygosity.toFixed(3)} | ` +
    `${events} fixation/loss events | environment: <em>${environment}</em>`;
}

function _renderPopulation() {
  elements.grid.innerHTML = '';
  const manual = document.getElementById('ctrl-manual-breeding').checked;
  const displayed = manual ? currentSnapshot.population : currentSnapshot.representatives;
  for (const individual of displayed) {
    const card = document.createElement('button');
    card.className = `population-card${manual && breederIds.has(individual.id) ? ' breeder-selected' : ''}`;
    card.dataset.individualId = individual.id;
    const canvas = document.createElement('canvas');
    canvas.width = 120;
    canvas.height = 146;
    renderer.renderPhenotype(individual.phenotype, canvas);
    const label = document.createElement('span');
    label.textContent = `#${individual.id} | fitness ${individual.fitness.toFixed(2)}`;
    card.append(canvas, label);
    card.addEventListener('click', event => {
      if (manual && event.shiftKey) {
        if (breederIds.has(individual.id)) {
          if (breederIds.size > 2) breederIds.delete(individual.id);
        } else {
          breederIds.add(individual.id);
        }
        card.classList.toggle('breeder-selected', breederIds.has(individual.id));
      } else {
        if (compareCandidate && compareCandidate.id !== individual.id) {
          _showComparison(compareCandidate, individual);
          compareCandidate = null;
        } else {
          _showIndividual(individual);
        }
      }
    });
    elements.grid.appendChild(card);
  }
}

function _showIndividual(individual) {
  selectedIndividual = individual;
  ancestryView.show(individual);
  elements.empty.classList.add('hidden');
  elements.detail.classList.remove('hidden');
  _animateIndividual(individual);
  document.getElementById('individual-title').textContent = `${nameCreature(individual.genome.haplotypeA)} | #${individual.id}`;
  const parents = individual.parentIds.length
    ? individual.parentIds.map(id => `#${id}`).join(', ')
    : 'Founders';
  document.getElementById('individual-meta').innerHTML = `
    <div class="meta-row"><span>Generation</span><strong>${individual.generation}</strong></div>
    <div class="meta-row"><span>Parents</span><strong>${parents}</strong></div>
    <div class="meta-row"><span>Relative reproductive fitness</span><strong>${individual.fitness.toFixed(3)}</strong></div>
    <div class="meta-row"><span>Observed heterozygosity</span><strong>${individual.genome.heterozygosity().toFixed(3)}</strong></div>
  `;
  document.getElementById('fitness-breakdown').innerHTML = individual.fitnessBreakdown
    .map(component => `<div class="fitness-mode-row">
      <span class="fitness-mode-label">${component.label}</span>
      <div class="fitness-mode-track"><div class="fitness-mode-fill fit-high" style="width:${component.score * 100}%"></div></div>
      <span class="fitness-mode-val">${Math.round(component.score * 100)}%</span>
    </div>`).join('');
  const model = _value('ctrl-dominance');
  document.getElementById('expression-explanation').textContent = model === 'additive'
    ? 'Each homolog contributes equally to the expressed allele frequencies for every body module.'
    : `Heterozygous loci express the ${model[0].toUpperCase()} allele when present; homozygous loci are unchanged.`;
  _renderDiploidGenome(individual);
  _renderLineage();
}

function _animateIndividual(individual) {
  if (animationFrame != null) cancelAnimationFrame(animationFrame);
  const draw = timestamp => {
    renderer.renderPhenotype(individual.phenotype, elements.canvas, timestamp / 1000);
    animationFrame = requestAnimationFrame(draw);
  };
  animationFrame = requestAnimationFrame(draw);
}

function _showComparison(a, b) {
  const index = new Map(snapshots.flatMap(snapshot => snapshot.population.map(individual => [individual.id, individual])));
  const shared = sharedAncestorIds(a, b, index);
  const closest = closestSharedAncestor(a, b, index);
  const distance = (
    a.genome.haplotypeA.hammingDistance(b.genome.haplotypeA) +
    a.genome.haplotypeB.hammingDistance(b.genome.haplotypeB)
  );
  const result = document.getElementById('compare-result');
  result.classList.remove('hidden');
  result.innerHTML = `<strong>#${a.id} vs #${b.id}</strong>
    <div>Diploid Hamming distance: ${distance}/240</div>
    <div>Shared ancestors: ${shared.length}</div>
    <div>Closest common ancestor: ${closest ? `#${closest.id}, Gen ${closest.generation}` : 'none'}</div>
    <div>Body size difference: ${Math.abs(a.phenotype.body.width - b.phenotype.body.width).toFixed(1)}</div>`;
}

function _renderLineage() {
  if (!selectedIndividual) return;
  const index = new Map(snapshots.flatMap(snapshot => snapshot.population.map(individual => [individual.id, individual])));
  const path = lineagePath(selectedIndividual, index);
  const container = document.getElementById('lineage-path');
  container.innerHTML = '';
  for (const individual of path) {
    const card = document.createElement('button');
    card.className = 'lineage-path-card';
    const canvas = document.createElement('canvas');
    canvas.width = 72;
    canvas.height = 88;
    renderer.renderPhenotype(individual.phenotype, canvas);
    card.append(canvas, Object.assign(document.createElement('span'), {
      textContent: `Gen ${individual.generation} | #${individual.id}`,
    }));
    card.addEventListener('click', () => _showIndividual(individual));
    container.appendChild(card);
  }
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
  const maxBestFitness = Math.max(1, ...data.map(snapshot => snapshot.stats.bestFitness));
  _drawLineChart(document.getElementById('fitness-chart'), data, [
    { color: '#5b8af5', value: snapshot => snapshot.stats.meanFitness / maxFitness, label: 'relative fitness' },
    { color: '#e879f9', value: snapshot => snapshot.stats.observedHeterozygosity, label: 'heterozygosity' },
    { color: '#4ade80', value: snapshot => snapshot.stats.bestFitness / maxBestFitness, label: 'best fitness' },
    { color: '#fb923c', value: snapshot => snapshot.stats.diversity, label: 'diversity' },
  ]);
  _drawEntropy();
}

function _drawEntropy() {
  const canvas = document.getElementById('entropy-chart');
  const rect = canvas.getBoundingClientRect();
  const width = canvas.width = Math.max(300, Math.floor(rect.width));
  const height = canvas.height = 155;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, width, height);
  const entropy = positionEntropy(currentSnapshot.population);
  const cellWidth = width / entropy.length;
  entropy.forEach((value, locus) => {
    const t = value / Math.log2(3);
    ctx.fillStyle = `rgb(${Math.round(60 + 195 * t)},${Math.round(100 + 80 * (1 - t))},${Math.round(200 - 120 * t)})`;
    ctx.fillRect(locus * cellWidth, 15, Math.ceil(cellWidth), height - 30);
  });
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
    ['ctrl-env-timescale', 'val-env-timescale', value => value],
    ['ctrl-metabolic-budget', 'val-metabolic-budget', value => `${value}%`],
    ['ctrl-bias-strength', 'val-bias-strength', value => `${value}%`],
    ['ctrl-carrying-capacity', 'val-carrying-capacity', value => value],
    ['ctrl-longevity', 'val-longevity', value => value],
    ['ctrl-maturity', 'val-maturity', value => value],
    ['ctrl-fecundity', 'val-fecundity', value => value],
    ['ctrl-subpopulations', 'val-subpopulations', value => value],
    ['ctrl-migration', 'val-migration', value => `${value}%`],
    ['ctrl-isolation-threshold', 'val-isolation-threshold', value => `${value}%`],
    ['ctrl-predator-size', 'val-predator-size', value => value],
  ];
  for (const [inputId, displayId, format] of displays) {
    const input = document.getElementById(inputId);
    input.addEventListener('input', () => {
      document.getElementById(displayId).textContent = format(input.value);
    });
  }
  elements.run.addEventListener('click', () => _startPlayback(true));
  elements.step.addEventListener('click', _stepSimulation);
  elements.pause.addEventListener('click', () => {
    if (playbackState === 'playing') {
      clearTimeout(playbackTimer);
      playbackState = 'paused';
      elements.pause.textContent = 'Resume';
      elements.status.textContent = `Paused at generation ${currentSnapshot?.generation ?? 0}`;
    } else if (playbackState === 'paused') {
      _applyBreedingPool();
      playbackState = 'playing';
      elements.pause.textContent = 'Pause';
      elements.status.textContent = 'Running...';
      _advancePlayback();
    }
  });
  elements.randomize.addEventListener('click', () => {
    founderDiploid = new DiploidGenome(Genome.random(), Genome.random());
    _startPlayback(false);
  });
  document.getElementById('btn-edit-founder').addEventListener('click', async () => {
    const edited = await founderEditor.show(founderDiploid, _value('ctrl-dominance'));
    if (!edited) return;
    founderDiploid = edited;
    _setShareHash();
    _startPlayback(false);
  });
  document.getElementById('btn-copy-diploid').addEventListener('click', () => {
    if (!selectedIndividual) return;
    navigator.clipboard.writeText(_serializeDiploid(selectedIndividual.genome)).catch(() => {});
  });
  document.getElementById('btn-share-diploid').addEventListener('click', () => {
    if (!selectedIndividual) return;
    window.location.hash = `g=${_serializeDiploid(selectedIndividual.genome)}`;
    navigator.clipboard.writeText(window.location.href).catch(() => {});
  });
  document.getElementById('btn-compare-individual').addEventListener('click', () => {
    if (!selectedIndividual) return;
    compareCandidate = selectedIndividual;
    elements.status.textContent = 'Select another individual to compare';
  });
  elements.picker.addEventListener('input', () => _showSnapshot(Number(elements.picker.value)));
  window.addEventListener('resize', () => currentSnapshot && _drawCharts());
}

function _applyBreedingPool() {
  if (!simulation) return;
  simulation.setBreedingPool(
    document.getElementById('ctrl-manual-breeding').checked ? breederIds : null,
  );
}

function _bindTabs() {
  for (const button of document.querySelectorAll('[data-view]')) {
    button.addEventListener('click', () => {
      document.querySelectorAll('[data-view]').forEach(tab => tab.classList.toggle('active', tab === button));
      document.querySelectorAll('.workspace-view').forEach(view =>
        view.classList.toggle('active', view.id === button.dataset.view)
      );
      if (button.dataset.view === 'charts-view') _drawCharts();
      if (button.dataset.view === 'ancestry-view' && selectedIndividual) ancestryView.resetView();
      if (button.dataset.view === 'lineage-view') _renderLineage();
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
    const [a, b = a] = window.location.hash.slice(3).split('.');
    return new DiploidGenome(Genome.fromString(a), Genome.fromString(b));
  } catch {
    return null;
  }
}

function _serializeDiploid(genome) {
  return `${genome.haplotypeA.sequence}.${genome.haplotypeB.sequence}`;
}

function _setShareHash() {
  window.location.hash = `g=${_serializeDiploid(founderDiploid)}`;
}
