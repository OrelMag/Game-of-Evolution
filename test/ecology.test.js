import assert from 'node:assert/strict';
import test from 'node:test';

import { Genome, TOTAL_LENGTH } from '../src/genome/genome.js';
import { PopulationSimulation } from '../src/simulation/populationSimulation.js';

const founder = new Genome('G'.repeat(TOTAL_LENGTH));

test('age-structured demography respects carrying capacity and advances age', () => {
  const snapshots = new PopulationSimulation({
    founderGenome: founder,
    generations: 5,
    populationSize: 30,
    seed: 'demography',
    demography: {
      enabled: true,
      carryingCapacity: 24,
      longevity: 6,
      matureAge: 1,
      fecundity: 2,
    },
  }).run();
  assert.ok(snapshots.slice(1).every(snapshot => snapshot.population.length <= 24));
  assert.ok(snapshots.some(snapshot => snapshot.stats.meanAge > 0));
});

test('migration distributes individuals among configured subpopulations', () => {
  const final = new PopulationSimulation({
    founderGenome: founder,
    generations: 3,
    populationSize: 40,
    seed: 'migration',
    migration: { subpopulations: 3, rate: 1 },
  }).run().at(-1);
  assert.deepEqual(
    Object.keys(final.stats.subpopulationCounts).sort(),
    ['0', '1', '2'],
  );
});

test('predators form a finite deterministic co-evolving population', () => {
  const config = {
    founderGenome: founder,
    generations: 3,
    populationSize: 20,
    seed: 'predators',
    predator: { enabled: true, size: 12 },
  };
  const first = new PopulationSimulation(config).run();
  const second = new PopulationSimulation(config).run();
  assert.ok(first.every(snapshot => snapshot.predatorPopulation.length === 12));
  assert.deepEqual(
    first.at(-1).predatorPopulation.map(predator => predator.genome.haplotypeA.sequence),
    second.at(-1).predatorPopulation.map(predator => predator.genome.haplotypeA.sequence),
  );
  assert.ok(first.at(-1).population.every(individual =>
    individual.fitnessBreakdown.some(component => component.label === 'Predator evasion')
  ));
});

test('assortative mating still fills the population when compatible mates are scarce', () => {
  const snapshots = new PopulationSimulation({
    founderGenome: founder,
    generations: 2,
    populationSize: 20,
    seed: 'isolation',
    reproductiveIsolation: { enabled: true, threshold: 0.01 },
    mutationRate: 0.02,
  }).run();
  assert.ok(snapshots.every(snapshot => snapshot.population.length === 20));
});
