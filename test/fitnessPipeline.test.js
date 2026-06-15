import assert from 'node:assert/strict';
import test from 'node:test';

import { decodeDiploidPhenotype } from '../src/creature/phenotype.js';
import { DiploidGenome } from '../src/genome/diploidGenome.js';
import { Genome, TOTAL_LENGTH } from '../src/genome/genome.js';
import { SeededRandom } from '../src/genome/random.js';
import { FitnessPipeline } from '../src/selection/fitnessPipeline.js';
import { PopulationSimulation } from '../src/simulation/populationSimulation.js';

const allG = new Genome('G'.repeat(TOTAL_LENGTH));
const allD = new Genome('D'.repeat(TOTAL_LENGTH));

function specimen(genome) {
  return {
    genome,
    phenotype: decodeDiploidPhenotype(genome),
  };
}

test('fitness pipeline records enabled pressure components', () => {
  const genome = new DiploidGenome(allG, allD);
  const individual = specimen(genome);
  const pipeline = new FitnessPipeline({
    environmentStrength: 0.5,
    metabolismEnabled: true,
    metabolicBudget: 0.2,
    metabolismStrength: 0.8,
    epistasisEnabled: true,
    epistasisStrength: 0.5,
    targetGenome: DiploidGenome.fromLegacy(allG),
    targetStrength: 0.7,
  });
  const result = pipeline.score(individual, {
    population: [individual],
    environmentState: { targetTraits: { bodyArea: 0.5, tail: 0.5, eyes: 0.5, markings: 0.5 } },
  });
  assert.deepEqual(
    result.components.map(component => component.label),
    ['Environment', 'Metabolism', 'Epistasis', 'Artificial target'],
  );
  assert.ok(result.combined >= 0 && result.combined <= 1);
});

test('mutation bias favors the configured allele', () => {
  const diploid = DiploidGenome.fromLegacy(allG);
  const gamete = diploid.makeGamete({
    mutationRate: 1,
    mutationBias: { allele: 'D', strength: 1 },
    rng: new SeededRandom('biased'),
  });
  assert.equal(gamete.sequence, 'D'.repeat(TOTAL_LENGTH));
});

test('manual breeding pool restricts parent IDs', () => {
  const simulation = new PopulationSimulation({
    founderGenome: allG,
    generations: 1,
    populationSize: 10,
    seed: 'breeding-pool',
  });
  const generator = simulation.runGenerator();
  const founders = generator.next().value.population;
  const allowed = founders.slice(0, 2).map(individual => individual.id);
  simulation.setBreedingPool(allowed);
  const offspring = generator.next().value.population;
  assert.ok(offspring.every(individual =>
    individual.parentIds.every(parentId => allowed.includes(parentId))
  ));
});

test('sexual selection records mate-choice scores separately from viability', () => {
  const snapshots = new PopulationSimulation({
    initialGenomes: [DiploidGenome.fromLegacy(allG), DiploidGenome.fromLegacy(allD)],
    founderGenome: allG,
    generations: 0,
    populationSize: 4,
    sexualSelection: { enabled: true, trait: 'body' },
  }).run();
  const scores = snapshots[0].population.map(individual => individual.matingScore);
  assert.ok(new Set(scores).size > 1);
  assert.ok(snapshots[0].population.every(individual => individual.viabilityScore > 0));
});
