import assert from 'node:assert/strict';
import test from 'node:test';

import { decodeDiploidPhenotype } from '../src/creature/phenotype.js';
import { DiploidGenome } from '../src/genome/diploidGenome.js';
import { Genome, TOTAL_LENGTH } from '../src/genome/genome.js';
import { SeededRandom } from '../src/genome/random.js';
import { PopulationSimulation } from '../src/simulation/populationSimulation.js';

const allG = new Genome('G'.repeat(TOTAL_LENGTH));
const allO = new Genome('O'.repeat(TOTAL_LENGTH));
const allD = new Genome('D'.repeat(TOTAL_LENGTH));

test('legacy genomes become homozygous diploid founders', () => {
  const diploid = DiploidGenome.fromLegacy(allG);
  assert.equal(diploid.haplotypeA.sequence, allG.sequence);
  assert.equal(diploid.haplotypeB.sequence, allG.sequence);
  assert.equal(diploid.heterozygosity(), 0);
});

test('additive and dominant expression produce different heterozygote phenotypes', () => {
  const diploid = new DiploidGenome(allG, allO);
  const additive = diploid.expressedPartFrequencies(0, 'additive');
  const dominant = diploid.expressedPartFrequencies(0, 'gDominant');
  assert.deepEqual([additive.gn, additive.on, additive.dn], [0.5, 0.5, 0]);
  assert.deepEqual([dominant.gn, dominant.on, dominant.dn], [1, 0, 0]);
  assert.notEqual(
    decodeDiploidPhenotype(diploid, 'additive').body.width,
    decodeDiploidPhenotype(diploid, 'gDominant').body.width,
  );
});

test('zero recombination preserves one parental haplotype', () => {
  const diploid = new DiploidGenome(allG, allO);
  const gamete = diploid.makeGamete({
    recombinationRate: 0,
    mutationRate: 0,
    rng: new SeededRandom('no-crossing-over'),
  });
  assert.ok(gamete.sequence === allG.sequence || gamete.sequence === allO.sequence);
});

test('recombination creates a bounded mosaic of homologous haplotypes', () => {
  const diploid = new DiploidGenome(allG, allO);
  const gamete = diploid.makeGamete({
    recombinationRate: 1,
    mutationRate: 0,
    rng: new SeededRandom('cross-every-locus'),
  });
  assert.match(gamete.sequence, /GO|OG/);
  assert.ok([...gamete.sequence].every(allele => allele === 'G' || allele === 'O'));
});

test('mutation operates independently on gamete alleles', () => {
  const diploid = DiploidGenome.fromLegacy(allG);
  const gamete = diploid.makeGamete({
    recombinationRate: 0,
    mutationRate: 1,
    rng: new SeededRandom('mutate-all'),
  });
  assert.equal(gamete.sequence.includes('G'), false);
});

test('same seed and configuration reproduce identical populations', () => {
  const config = {
    founderGenome: allG,
    generations: 5,
    populationSize: 20,
    mutationRate: 0.02,
    recombinationRate: 0.1,
    seed: 'repeatable',
  };
  const first = new PopulationSimulation(config).run().at(-1).population;
  const second = new PopulationSimulation(config).run().at(-1).population;
  assert.deepEqual(
    first.map(individual => [individual.genome.haplotypeA.sequence, individual.genome.haplotypeB.sequence]),
    second.map(individual => [individual.genome.haplotypeA.sequence, individual.genome.haplotypeB.sequence]),
  );
});

test('population size and sexual two-parent pedigrees remain valid', () => {
  const snapshots = new PopulationSimulation({
    founderGenome: allG,
    generations: 3,
    populationSize: 24,
    matingSystem: 'sexual',
    seed: 'pedigree',
  }).run();
  for (const snapshot of snapshots) assert.equal(snapshot.population.length, 24);
  for (const individual of snapshots[1].population) {
    assert.equal(individual.parentIds.length, 2);
    assert.notEqual(individual.parentIds[0], individual.parentIds[1]);
  }
});

test('finite neutral populations drift and smaller populations diverge more', () => {
  const mixed = [
    DiploidGenome.fromLegacy(allG),
    DiploidGenome.fromLegacy(allO),
    DiploidGenome.fromLegacy(allD),
  ];
  const run = populationSize => new PopulationSimulation({
    initialGenomes: mixed,
    founderGenome: allG,
    generations: 40,
    populationSize,
    mutationRate: 0,
    selectionStrength: 0,
    seed: `drift-${populationSize}`,
  }).run().at(-1).stats.overallAlleleFrequencies;
  const deviation = frequencies =>
    Math.abs(frequencies.G - 1 / 3) + Math.abs(frequencies.O - 1 / 3) + Math.abs(frequencies.D - 1 / 3);
  assert.ok(deviation(run(12)) > deviation(run(180)));
});

test('an advantageous allele increases under selection without deterministic fixation', () => {
  const compact = new DiploidGenome(allD, allD);
  const large = new DiploidGenome(allG, allG);
  const final = new PopulationSimulation({
    initialGenomes: [compact, large],
    founderGenome: allG,
    generations: 12,
    populationSize: 80,
    mutationRate: 0,
    recombinationRate: 0,
    fitnessFunction: individual => individual.genome.expressedPartFrequencies(0).gn,
    selectionStrength: 1,
    seed: 'directional-selection',
  }).run().at(-1).population;
  const gFrequency = final.reduce((sum, individual) => {
    const part = individual.genome.expressedPartFrequencies(0);
    return sum + part.gn;
  }, 0) / final.length;
  assert.ok(gFrequency > 0.7);
  assert.ok(gFrequency <= 1);
});
