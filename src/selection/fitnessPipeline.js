import { ecologicalTraits, environmentFitness, competitionFitness } from './phenotypeFitness.js';

export class FitnessPipeline {
  constructor(config = {}) {
    this.config = config;
  }

  score(individual, context) {
    const components = [];
    const add = (label, score, strength = 1, category = 'viability') => {
      const clamped = Math.max(0, Math.min(1, score));
      components.push({ label, score: clamped, strength, category });
    };

    add('Environment', environmentFitness(individual.phenotype, context.environmentState.targetTraits),
      this.config.environmentStrength ?? 0);

    if (this.config.competitionEnabled) {
      add('Competition', competitionFitness(individual, context.population, this.config.nicheWidth),
        this.config.competitionStrength ?? 0.5);
    }
    if (this.config.metabolismEnabled) {
      add('Metabolism', _metabolicFitness(individual.phenotype, this.config.metabolicBudget),
        this.config.metabolismStrength ?? 0.5);
    }
    if (this.config.epistasisEnabled) {
      add('Epistasis', _epistasisFitness(individual.phenotype),
        this.config.epistasisStrength ?? 0.5);
    }
    if (this.config.targetGenome) {
      add('Artificial target', _diploidTargetFitness(individual.genome, this.config.targetGenome),
        this.config.targetStrength ?? 0.5, 'artificial');
    }
    if (context.predatorPopulation) {
      add('Predator evasion', context.predatorPopulation.evasionScore(individual),
        this.config.predatorStrength ?? 0.6);
    }

    let combined = 1;
    for (const component of components) {
      combined *= (1 - component.strength) + component.strength * component.score;
    }
    return { combined, components };
  }
}

export function ornamentValue(individual, trait = 'crest') {
  const phenotype = individual.phenotype;
  if (trait === 'markings') return phenotype.markings.intensity / 0.72;
  if (trait === 'tail') return phenotype.tail.length / 92;
  if (trait === 'body') return ecologicalTraits(phenotype).bodyArea;
  return phenotype.crest.height / 42;
}

function _metabolicFitness(phenotype, budget = 0.4) {
  const limbs = Object.values(phenotype.limbs).reduce((sum, limb) => sum + limb.length / 65, 0) / 4;
  const cost = (
    ecologicalTraits(phenotype).bodyArea +
    (phenotype.eyes.count - 2) / 4 +
    limbs +
    phenotype.tail.length / 92 +
    phenotype.crest.height / 42 +
    phenotype.dorsal.height / 48 +
    phenotype.markings.intensity / 0.72
  ) / 7;
  if (cost <= budget) return 1;
  return Math.max(0, 1 - (cost - budget) / Math.max(0.01, 1 - budget));
}

function _epistasisFitness(phenotype) {
  let score = 0.5;
  const limbs = phenotype.limbs;
  const meanLimb = Object.values(limbs).reduce((sum, limb) => sum + limb.length, 0) / 4;
  if (phenotype.body.width > 130 && meanLimb < 20) score -= 0.25;
  if (phenotype.snout.length > 25 && phenotype.eyes.count >= 5) score += 0.2;
  if (phenotype.dorsal.height > 30 && phenotype.tail.length > 55) score += 0.2;
  if (phenotype.head.size < 0.45 && phenotype.snout.length > 25) score -= 0.2;
  const symmetry = Math.abs(limbs.leftFore.length - limbs.rightFore.length)
    + Math.abs(limbs.leftHind.length - limbs.rightHind.length);
  if (symmetry < 8) score += 0.15;
  return Math.max(0, Math.min(1, score));
}

function _diploidTargetFitness(genome, targetGenome) {
  const direct = (
    genome.haplotypeA.hammingDistance(targetGenome.haplotypeA) +
    genome.haplotypeB.hammingDistance(targetGenome.haplotypeB)
  ) / 240;
  const swapped = (
    genome.haplotypeA.hammingDistance(targetGenome.haplotypeB) +
    genome.haplotypeB.hammingDistance(targetGenome.haplotypeA)
  ) / 240;
  return 1 - Math.min(direct, swapped);
}
