let nextIndividualId = 1;

export class Individual {
  constructor({ genome, generation, parentIds = [], phenotype, fitness = 1 }) {
    this.id = nextIndividualId++;
    this.genome = genome;
    this.generation = generation;
    this.parentIds = [...parentIds];
    this.phenotype = phenotype;
    this.fitness = fitness;
    this.viabilityScore = fitness;
    this.matingScore = 1;
    this.fitnessBreakdown = [];
  }

  static resetIds() {
    nextIndividualId = 1;
  }
}
