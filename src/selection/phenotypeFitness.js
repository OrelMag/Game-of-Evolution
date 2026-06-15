const ENVIRONMENTS = {
  neutral: { label: 'Neutral laboratory', bodyArea: 0.45, tail: 0.45, eyes: 0.45, markings: 0.35 },
  arctic: { label: 'Arctic tundra', bodyArea: 0.8, tail: 0.75, eyes: 0.35, markings: 0.15 },
  deepSea: { label: 'Deep sea', bodyArea: 0.45, tail: 0.65, eyes: 0.75, markings: 0.9 },
  desert: { label: 'Hot desert', bodyArea: 0.3, tail: 0.25, eyes: 0.35, markings: 0.15 },
  forest: { label: 'Dense forest', bodyArea: 0.45, tail: 0.55, eyes: 0.6, markings: 0.5 },
  volcanic: { label: 'Volcanic vents', bodyArea: 0.7, tail: 0.45, eyes: 0.25, markings: 0.7 },
};

export { ENVIRONMENTS as PHENOTYPE_ENVIRONMENTS };

export function ecologicalTraits(phenotype) {
  return {
    bodyArea: _clamp01((phenotype.body.width * phenotype.body.height - 6300) / 25700),
    tail: _clamp01(phenotype.tail.length / 92),
    eyes: _clamp01((phenotype.eyes.count - 2) / 4),
    markings: _clamp01(phenotype.markings.intensity / 0.72),
  };
}

export function environmentFitness(phenotype, environment = 'neutral') {
  if (environment === 'neutral') return 1;
  const target = typeof environment === 'string'
    ? (ENVIRONMENTS[environment] ?? ENVIRONMENTS.neutral)
    : environment;
  const traits = ecologicalTraits(phenotype);
  const distance = Object.keys(traits).reduce(
    (sum, key) => sum + (traits[key] - target[key]) ** 2,
    0,
  );
  return Math.exp(-2.5 * distance);
}

export function competitionFitness(individual, population, nicheWidth = 0.2) {
  const focal = ecologicalTraits(individual.phenotype);
  let competitors = 0;
  for (const peer of population) {
    if (peer === individual) continue;
    const other = ecologicalTraits(peer.phenotype);
    const distance = Math.sqrt(Object.keys(focal).reduce(
      (sum, key) => sum + (focal[key] - other[key]) ** 2,
      0,
    ));
    if (distance < nicheWidth) competitors++;
  }
  return 1 / (1 + competitors / Math.max(1, population.length * 0.15));
}

export function relativeReproductiveFitness(score, strength) {
  return Math.exp(Math.max(0, strength) * 4 * (score - 1));
}

function _clamp01(value) {
  return Math.max(0, Math.min(1, value));
}
