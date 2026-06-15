import assert from 'node:assert/strict';
import test from 'node:test';

import { Genome, TOTAL_LENGTH } from '../src/genome/genome.js';
import { EnvironmentSchedule } from '../src/selection/environmentSchedule.js';
import { PopulationSimulation } from '../src/simulation/populationSimulation.js';

test('environment schedules return expected boundary blends', () => {
  assert.equal(new EnvironmentSchedule({ source: 'arctic', target: 'desert' }).atGeneration(10).blend, 0);
  assert.equal(new EnvironmentSchedule({
    source: 'arctic', target: 'desert', mode: 'drift', timescale: 10,
  }).atGeneration(5).blend, 0.5);
  assert.equal(new EnvironmentSchedule({
    source: 'arctic', target: 'desert', mode: 'drift', timescale: 10,
  }).atGeneration(20).blend, 1);
  assert.equal(new EnvironmentSchedule({
    source: 'arctic', target: 'desert', mode: 'catastrophe', timescale: 3,
  }).atGeneration(3).blend, 1);
  assert.equal(new EnvironmentSchedule({
    source: 'arctic', target: 'desert', mode: 'catastrophe', timescale: 3,
  }).atGeneration(6).blend, 0);
});

test('oscillation begins at source and reaches target halfway through period', () => {
  const schedule = new EnvironmentSchedule({
    source: 'forest', target: 'volcanic', mode: 'oscillate', timescale: 12,
  });
  assert.equal(schedule.atGeneration(0).blend, 0);
  assert.equal(schedule.atGeneration(6).blend, 1);
});

test('synchronous and generator runs produce identical seeded snapshots', () => {
  const config = {
    founderGenome: new Genome('G'.repeat(TOTAL_LENGTH)),
    generations: 6,
    populationSize: 20,
    mutationRate: 0.01,
    seed: 'generator-equality',
    environmentSchedule: {
      source: 'arctic',
      target: 'desert',
      mode: 'drift',
      timescale: 6,
    },
  };
  const sync = new PopulationSimulation(config).run();
  const live = [...new PopulationSimulation(config).runGenerator()];
  assert.deepEqual(
    live.map(snapshot => snapshot.population.map(individual => individual.genome.haplotypeA.sequence)),
    sync.map(snapshot => snapshot.population.map(individual => individual.genome.haplotypeA.sequence)),
  );
  assert.deepEqual(
    live.map(snapshot => snapshot.environmentState),
    sync.map(snapshot => snapshot.environmentState),
  );
});
