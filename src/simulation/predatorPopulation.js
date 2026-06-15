import { decodeDiploidPhenotype } from '../creature/phenotype.js';
import { DiploidGenome } from '../genome/diploidGenome.js';
import { ALPHABET, Genome, TOTAL_LENGTH } from '../genome/genome.js';
import { ecologicalTraits } from '../selection/phenotypeFitness.js';

export class PredatorPopulation {
  constructor({ size = 30, mutationRate, recombinationRate, dominanceModel, rng }) {
    this.size = size;
    this.mutationRate = mutationRate;
    this.recombinationRate = recombinationRate;
    this.dominanceModel = dominanceModel;
    this.rng = rng;
    this.nextId = 1;
    this.population = Array.from({ length: size }, () => this._create(
      new DiploidGenome(this._randomGenome(), this._randomGenome()),
      0,
      [],
    ));
  }

  advance(preyPopulation, generation) {
    this._score(preyPopulation);
    const offspring = [];
    while (offspring.length < this.size) {
      const a = this._sample();
      const b = this._sample(a.id);
      offspring.push(this._create(new DiploidGenome(
        a.genome.makeGamete(this._gameteOptions()),
        b.genome.makeGamete(this._gameteOptions()),
      ), generation, [a.id, b.id]));
    }
    this.population = offspring;
    this._score(preyPopulation);
  }

  evasionScore(prey) {
    if (this.population.length === 0) return 1;
    return Math.min(...this.population.map(predator => _traitDistance(prey, predator)));
  }

  _score(preyPopulation) {
    for (const predator of this.population) {
      const nearest = Math.min(...preyPopulation.map(prey => _traitDistance(prey, predator)));
      predator.fitness = Math.exp(-3 * nearest);
    }
  }

  _sample(excludeId = null) {
    const candidates = this.population.filter(predator => predator.id !== excludeId);
    const total = candidates.reduce((sum, predator) => sum + predator.fitness, 0);
    let draw = this.rng.next() * total;
    for (const predator of candidates) {
      draw -= predator.fitness;
      if (draw <= 0) return predator;
    }
    return candidates.at(-1);
  }

  _create(genome, generation, parentIds) {
    return {
      id: `p${this.nextId++}`,
      genome,
      phenotype: decodeDiploidPhenotype(genome, this.dominanceModel),
      generation,
      parentIds,
      fitness: 1,
    };
  }

  _gameteOptions() {
    return {
      mutationRate: this.mutationRate,
      recombinationRate: this.recombinationRate,
      rng: this.rng,
    };
  }

  _randomGenome() {
    return new Genome(Array.from(
      { length: TOTAL_LENGTH },
      () => this.rng.pick(ALPHABET),
    ).join(''));
  }
}

function _traitDistance(a, b) {
  const left = ecologicalTraits(a.phenotype);
  const right = ecologicalTraits(b.phenotype);
  return Math.sqrt(Object.keys(left).reduce(
    (sum, key) => sum + (left[key] - right[key]) ** 2,
    0,
  ) / Object.keys(left).length);
}
