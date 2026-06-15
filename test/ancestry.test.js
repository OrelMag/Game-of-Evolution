import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildIndividualIndex,
  extractAncestry,
  layoutAncestry,
} from '../src/ui/ancestryGraph.js';

function individual(id, generation, parentIds = []) {
  return { id, generation, parentIds, fitness: 1, phenotype: {} };
}

function snapshots(...generations) {
  return generations.map((population, generation) => ({ generation, population }));
}

test('founders produce a one-node ancestry graph', () => {
  const founder = individual(1, 0);
  const index = buildIndividualIndex(snapshots([founder]));
  const graph = extractAncestry(index, founder);
  assert.deepEqual(graph.nodes.map(node => node.individual.id), [1]);
  assert.deepEqual(graph.edges, []);
});

test('two-parent offspring include both parent edges', () => {
  const parentA = individual(1, 0);
  const parentB = individual(2, 0);
  const child = individual(3, 1, [1, 2]);
  const index = buildIndividualIndex(snapshots([parentA, parentB], [child]));
  const graph = extractAncestry(index, child);
  assert.deepEqual(new Set(graph.nodes.map(node => node.individual.id)), new Set([1, 2, 3]));
  assert.deepEqual(graph.edges, [
    { parentId: 1, childId: 3 },
    { parentId: 2, childId: 3 },
  ]);
});

test('shared ancestors appear once with all descendant edges', () => {
  const founder = individual(1, 0);
  const parentA = individual(2, 1, [1, 1]);
  const parentB = individual(3, 1, [1, 1]);
  const child = individual(4, 2, [2, 3]);
  const index = buildIndividualIndex(snapshots([founder], [parentA, parentB], [child]));
  const graph = extractAncestry(index, child);
  assert.equal(graph.nodes.filter(node => node.individual.id === 1).length, 1);
  assert.ok(graph.edges.some(edge => edge.parentId === 1 && edge.childId === 2));
  assert.ok(graph.edges.some(edge => edge.parentId === 1 && edge.childId === 3));
});

test('depth limits stop traversal and report truncation', () => {
  const founder = individual(1, 0);
  const parent = individual(2, 1, [1, 1]);
  const child = individual(3, 2, [2, 2]);
  const index = buildIndividualIndex(snapshots([founder], [parent], [child]));
  const graph = extractAncestry(index, child, 1);
  assert.deepEqual(new Set(graph.nodes.map(node => node.individual.id)), new Set([2, 3]));
  assert.equal(graph.truncatedByDepth, true);
});

test('node caps keep closest ancestors and report truncation', () => {
  const parents = [individual(1, 0), individual(2, 0)];
  const child = individual(3, 1, [1, 2]);
  const index = buildIndividualIndex(snapshots(parents, [child]));
  const graph = extractAncestry(index, child, 8, 2);
  assert.deepEqual(graph.nodes.map(node => node.individual.id), [3, 1]);
  assert.equal(graph.truncatedByCap, true);
});

test('layout is deterministic and all edges reference positioned nodes', () => {
  const founders = [individual(1, 0), individual(2, 0)];
  const children = [
    individual(3, 1, [1, 2]),
    individual(4, 1, [1, 2]),
  ];
  const selected = individual(5, 2, [3, 4]);
  const index = buildIndividualIndex(snapshots(founders, children, [selected]));
  const graph = extractAncestry(index, selected);
  const first = layoutAncestry(graph);
  const second = layoutAncestry(graph);
  assert.deepEqual([...first], [...second]);
  for (const edge of graph.edges) {
    assert.ok(first.has(edge.parentId));
    assert.ok(first.has(edge.childId));
  }
});
