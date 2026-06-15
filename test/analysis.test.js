import assert from 'node:assert/strict';
import test from 'node:test';

import { Genome, TOTAL_LENGTH } from '../src/genome/genome.js';
import { DiploidGenome } from '../src/genome/diploidGenome.js';
import { closestSharedAncestor, lineagePath, sharedAncestorIds } from '../src/simulation/pedigreeAnalysis.js';
import { positionEntropy } from '../src/simulation/populationStats.js';

test('pedigree comparison finds shared and closest ancestors', () => {
  const founder = { id: 1, parentIds: [], generation: 0 };
  const a = { id: 2, parentIds: [1, 1], generation: 1 };
  const b = { id: 3, parentIds: [1, 1], generation: 1 };
  const index = new Map([founder, a, b].map(individual => [individual.id, individual]));
  assert.deepEqual(sharedAncestorIds(a, b, index).sort(), [1]);
  assert.equal(closestSharedAncestor(a, b, index).id, 1);
  assert.deepEqual(lineagePath(a, index).map(individual => individual.id), [1, 2]);
});

test('position entropy includes both homologs', () => {
  const allG = new Genome('G'.repeat(TOTAL_LENGTH));
  const allO = new Genome('O'.repeat(TOTAL_LENGTH));
  const population = [
    { genome: new DiploidGenome(allG, allO) },
    { genome: new DiploidGenome(allG, allO) },
  ];
  const entropy = positionEntropy(population);
  assert.equal(entropy.length, TOTAL_LENGTH);
  assert.equal(entropy[0], 1);
});
