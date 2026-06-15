import { ALPHABET, PART_COUNT, PART_LENGTH, TOTAL_LENGTH } from '../genome/genome.js';

export function collectPopulationStats(population, generation, previous = null) {
  const alleleCounts = Array.from({ length: TOTAL_LENGTH }, () => ({ G: 0, O: 0, D: 0 }));
  let heterozygosity = 0;
  let meanFitness = 0;
  let meanBodyArea = 0;

  for (const individual of population) {
    heterozygosity += individual.genome.heterozygosity();
    meanFitness += individual.fitness;
    meanBodyArea += individual.phenotype.body.width * individual.phenotype.body.height;
    for (let locus = 0; locus < TOTAL_LENGTH; locus++) {
      const [a, b] = individual.genome.getGenotype(locus);
      alleleCounts[locus][a]++;
      alleleCounts[locus][b]++;
    }
  }

  const denominator = population.length * 2;
  const locusFrequencies = alleleCounts.map(counts => ({
    G: counts.G / denominator,
    O: counts.O / denominator,
    D: counts.D / denominator,
  }));
  const overall = { G: 0, O: 0, D: 0 };
  for (const frequencies of locusFrequencies) {
    for (const allele of ALPHABET) overall[allele] += frequencies[allele] / TOTAL_LENGTH;
  }

  const fixationEvents = [];
  if (previous) {
    for (let locus = 0; locus < TOTAL_LENGTH; locus++) {
      for (const allele of ALPHABET) {
        const before = previous.locusFrequencies[locus][allele];
        const after = locusFrequencies[locus][allele];
        if (before > 0 && after === 0) fixationEvents.push({ type: 'lost', locus, allele });
        if (before < 1 && after === 1) fixationEvents.push({ type: 'fixed', locus, allele });
      }
    }
  }

  const moduleFrequencies = Array.from({ length: PART_COUNT }, (_, part) => {
    const result = { G: 0, O: 0, D: 0 };
    for (let offset = 0; offset < PART_LENGTH; offset++) {
      const frequencies = locusFrequencies[part * PART_LENGTH + offset];
      for (const allele of ALPHABET) result[allele] += frequencies[allele] / PART_LENGTH;
    }
    return result;
  });

  return {
    generation,
    populationSize: population.length,
    meanFitness: meanFitness / population.length,
    observedHeterozygosity: heterozygosity / population.length,
    phenotypeVariance: _variance(population.map(individual =>
      individual.phenotype.body.width * individual.phenotype.body.height
    ), meanBodyArea / population.length),
    effectivePopulationSize: _effectivePopulationSize(population),
    overallAlleleFrequencies: overall,
    locusFrequencies,
    moduleFrequencies,
    fixationEvents,
  };
}

function _variance(values, mean) {
  return values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
}

function _effectivePopulationSize(population) {
  const contributions = new Map();
  for (const individual of population) {
    for (const parentId of individual.parentIds) {
      contributions.set(parentId, (contributions.get(parentId) ?? 0) + 0.5);
    }
  }
  if (contributions.size === 0) return population.length;
  const values = [...contributions.values()];
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = _variance(values, mean);
  return Math.max(1, (4 * population.length - 2) / (variance + 2));
}
