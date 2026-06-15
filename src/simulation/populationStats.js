import { ALPHABET, PART_COUNT, PART_LENGTH, TOTAL_LENGTH } from '../genome/genome.js';

export function collectPopulationStats(population, generation, previous = null) {
  const alleleCounts = Array.from({ length: TOTAL_LENGTH }, () => ({ G: 0, O: 0, D: 0 }));
  let heterozygosity = 0;
  let meanFitness = 0;
  let meanBodyArea = 0;
  let bestFitness = 0;

  for (const individual of population) {
    heterozygosity += individual.genome.heterozygosity();
    meanFitness += individual.fitness;
    bestFitness = Math.max(bestFitness, individual.fitness);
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
    bestFitness,
    observedHeterozygosity: heterozygosity / population.length,
    phenotypeVariance: _variance(population.map(individual =>
      individual.phenotype.body.width * individual.phenotype.body.height
    ), meanBodyArea / population.length),
    effectivePopulationSize: _effectivePopulationSize(population),
    overallAlleleFrequencies: overall,
    locusFrequencies,
    moduleFrequencies,
    fixationEvents,
    diversity: _diploidDiversity(population),
    meanAge: population.reduce((sum, individual) => sum + (individual.age ?? 0), 0) / population.length,
    subpopulationCounts: Object.fromEntries(
      [...new Set(population.map(individual => individual.subpopulation ?? 0))]
        .map(subpopulation => [
          subpopulation,
          population.filter(individual => (individual.subpopulation ?? 0) === subpopulation).length,
        ]),
    ),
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

function _diploidDiversity(population) {
  if (population.length < 2) return 0;
  const pairs = Math.min(40, population.length - 1);
  let total = 0;
  for (let i = 0; i < pairs; i++) {
    const a = population[i];
    const b = population[(i * 7 + 1) % population.length];
    total += (
      a.genome.haplotypeA.hammingDistance(b.genome.haplotypeA) +
      a.genome.haplotypeB.hammingDistance(b.genome.haplotypeB)
    ) / 240;
  }
  return total / pairs;
}

export function positionEntropy(population) {
  const entropy = new Float32Array(TOTAL_LENGTH);
  for (let locus = 0; locus < TOTAL_LENGTH; locus++) {
    const counts = { G: 0, O: 0, D: 0 };
    for (const individual of population) {
      const [a, b] = individual.genome.getGenotype(locus);
      counts[a]++;
      counts[b]++;
    }
    const total = population.length * 2;
    for (const allele of ALPHABET) {
      const frequency = counts[allele] / total;
      if (frequency > 0) entropy[locus] -= frequency * Math.log2(frequency);
    }
  }
  return entropy;
}
