import { decodeDiploidPhenotype } from '../creature/phenotype.js';
import { DiploidGenome } from '../genome/diploidGenome.js';
import { Genome } from '../genome/genome.js';
import { SeededRandom } from '../genome/random.js';
import { EnvironmentSchedule } from '../selection/environmentSchedule.js';
import {
  competitionFitness,
  environmentFitness,
  relativeReproductiveFitness,
} from '../selection/phenotypeFitness.js';
import { Individual } from './individual.js';
import { collectPopulationStats } from './populationStats.js';

export const DEFAULT_SIMULATION_CONFIG = Object.freeze({
  generations: 30,
  populationSize: 100,
  mutationRate: 0.001,
  recombinationRate: 0.01,
  matingSystem: 'sexual',
  dominanceModel: 'additive',
  seed: 'evolution',
  selectionStrength: 0,
  environment: 'neutral',
  competitionEnabled: false,
  nicheWidth: 0.2,
  translocationRate: 0,
  sampleSize: 24,
  environmentSchedule: null,
});

export class PopulationSimulation {
  constructor(config = {}) {
    this.config = { ...DEFAULT_SIMULATION_CONFIG, ...config };
    this.rng = new SeededRandom(this.config.seed);
    this.environmentSchedule = new EnvironmentSchedule(
      this.config.environmentSchedule ?? { source: this.config.environment },
    );
    Individual.resetIds();
    this.population = this._createFounderPopulation(this.config.founderGenome ?? Genome.random());
    this.snapshots = [];
  }

  run() {
    this.snapshots = [];
    let previousStats = null;
    for (let generation = 0; generation <= this.config.generations; generation++) {
      const environmentState = this.environmentSchedule.atGeneration(generation);
      this._scorePopulation(generation, environmentState);
      const stats = collectPopulationStats(this.population, generation, previousStats);
      const snapshot = this._snapshot(generation, stats, environmentState);
      this.snapshots.push(snapshot);
      previousStats = stats;
      if (generation < this.config.generations) this.population = this._breedNextGeneration(generation + 1);
    }
    return this.snapshots;
  }

  *_runGenerator() {
    this.snapshots = [];
    let previousStats = null;
    for (let generation = 0; generation <= this.config.generations; generation++) {
      const environmentState = this.environmentSchedule.atGeneration(generation);
      this._scorePopulation(generation, environmentState);
      const stats = collectPopulationStats(this.population, generation, previousStats);
      const snapshot = this._snapshot(generation, stats, environmentState);
      this.snapshots.push(snapshot);
      previousStats = stats;
      yield snapshot;
      if (generation < this.config.generations) this.population = this._breedNextGeneration(generation + 1);
    }
  }

  runGenerator() {
    return this._runGenerator();
  }

  _createFounderPopulation(founderGenome) {
    const initialGenomes = this.config.initialGenomes?.length
      ? this.config.initialGenomes
      : [DiploidGenome.fromLegacy(founderGenome)];
    return Array.from({ length: this.config.populationSize }, (_, index) => this._makeIndividual({
      genome: initialGenomes[index % initialGenomes.length],
      generation: 0,
      parentIds: [],
    }));
  }

  _makeIndividual({ genome, generation, parentIds }) {
    return new Individual({
      genome,
      generation,
      parentIds,
      phenotype: decodeDiploidPhenotype(genome, this.config.dominanceModel),
    });
  }

  _scorePopulation(generation, environmentState) {
    for (const individual of this.population) {
      let score;
      if (this.config.fitnessFunction) {
        score = this.config.fitnessFunction(individual, this.population, generation);
      } else {
        score = environmentFitness(individual.phenotype, environmentState.targetTraits);
        if (this.config.competitionEnabled) {
          score *= competitionFitness(individual, this.population, this.config.nicheWidth);
        }
      }
      individual.fitness = relativeReproductiveFitness(score, this.config.selectionStrength);
    }
  }

  _breedNextGeneration(generation) {
    const offspring = [];
    while (offspring.length < this.config.populationSize) {
      const parentA = this._sampleParent();
      const sexual = this.config.matingSystem === 'sexual' && this.population.length > 1;
      const parentB = sexual ? this._sampleParent(parentA.id) : parentA;
      const gameteA = parentA.genome.makeGamete(this._gameteOptions());
      const gameteB = parentB.genome.makeGamete(this._gameteOptions());
      let genome = new DiploidGenome(gameteA, gameteB);
      if (this.config.translocationRate > 0 && this.rng.next() < this.config.translocationRate) {
        genome = genome.translocateModule(this.rng);
      }
      offspring.push(this._makeIndividual({
        genome,
        generation,
        parentIds: [parentA.id, parentB.id],
      }));
    }
    return offspring;
  }

  _gameteOptions() {
    return {
      recombinationRate: this.config.recombinationRate,
      mutationRate: this.config.mutationRate,
      rng: this.rng,
    };
  }

  _sampleParent(excludeId = null) {
    const candidates = excludeId == null
      ? this.population
      : this.population.filter(individual => individual.id !== excludeId);
    const total = candidates.reduce((sum, individual) => sum + individual.fitness, 0);
    let draw = this.rng.next() * total;
    for (const individual of candidates) {
      draw -= individual.fitness;
      if (draw <= 0) return individual;
    }
    return candidates[candidates.length - 1];
  }

  _snapshot(generation, stats, environmentState) {
    const representatives = _sampleEvenly(
      [...this.population].sort((a, b) => b.fitness - a.fitness),
      Math.min(this.config.sampleSize, this.population.length),
    );
    return {
      generation,
      population: this.population,
      representatives,
      stats,
      environmentState,
      assumptions: {
        overlappingGenerations: false,
        constantPopulationSize: true,
        abstractAlleles: true,
      },
    };
  }
}

function _sampleEvenly(items, count) {
  if (count >= items.length) return items;
  return Array.from({ length: count }, (_, index) =>
    items[Math.floor(index * items.length / count)]
  );
}
