let nextIndividualId = 1;

export class Individual {
  constructor({ genome, generation, parentIds = [], phenotype, fitness = 1, subpopulation = 0 }) {
    this.id = nextIndividualId++;
    this.genome = genome;
    this.generation = generation;
    this.parentIds = [...parentIds];
    this.phenotype = phenotype;
    this.fitness = fitness;
    this.viabilityScore = fitness;
    this.matingScore = 1;
    this.fitnessBreakdown = [];
    this.age = 0;
    this.subpopulation = subpopulation;
  }

  static resetIds() {
    nextIndividualId = 1;
  }
}
