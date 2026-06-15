import { decodeDiploidPhenotype } from '../creature/phenotype.js';
import { DiploidGenome } from '../genome/diploidGenome.js';
import { Genome } from '../genome/genome.js';
import { SeededRandom } from '../genome/random.js';
import { EnvironmentSchedule } from '../selection/environmentSchedule.js';
import { FitnessPipeline, ornamentValue } from '../selection/fitnessPipeline.js';
import {
  competitionFitness,
  environmentFitness,
  relativeReproductiveFitness,
} from '../selection/phenotypeFitness.js';
import { Individual } from './individual.js';
import { collectPopulationStats } from './populationStats.js';
import { PredatorPopulation } from './predatorPopulation.js';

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
  fitnessPressures: {},
  mutationBias: null,
  sexualSelection: null,
  demography: null,
  migration: null,
  reproductiveIsolation: null,
  predator: null,
});

export class PopulationSimulation {
  constructor(config = {}) {
    this.config = { ...DEFAULT_SIMULATION_CONFIG, ...config };
    this.rng = new SeededRandom(this.config.seed);
    this.environmentSchedule = new EnvironmentSchedule(
      this.config.environmentSchedule ?? { source: this.config.environment },
    );
    this.fitnessPipeline = new FitnessPipeline({
      environmentStrength: this.config.selectionStrength,
      competitionEnabled: this.config.competitionEnabled,
      ...this.config.fitnessPressures,
    });
    this.breedingPoolIds = null;
    this.predators = this.config.predator?.enabled
      ? new PredatorPopulation({
          size: this.config.predator.size ?? 30,
          mutationRate: this.config.mutationRate,
          recombinationRate: this.config.recombinationRate,
          dominanceModel: this.config.dominanceModel,
          rng: this.rng,
        })
      : null;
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
      if (generation < this.config.generations) this._advanceGeneration(generation + 1);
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
      if (generation < this.config.generations) this._advanceGeneration(generation + 1);
    }
  }

  runGenerator() {
    return this._runGenerator();
  }

  setBreedingPool(ids) {
    this.breedingPoolIds = ids ? new Set(ids) : null;
  }

  _createFounderPopulation(founderGenome) {
    const initialGenomes = this.config.initialGenomes?.length
      ? this.config.initialGenomes
      : [DiploidGenome.fromLegacy(founderGenome)];
    const subpopulations = Math.max(1, this.config.migration?.subpopulations ?? 1);
    return Array.from({ length: this.config.populationSize }, (_, index) => this._makeIndividual({
      genome: initialGenomes[index % initialGenomes.length],
      generation: 0,
      parentIds: [],
      subpopulation: index % subpopulations,
    }));
  }

  _makeIndividual({ genome, generation, parentIds, subpopulation = 0 }) {
    return new Individual({
      genome,
      generation,
      parentIds,
      phenotype: decodeDiploidPhenotype(genome, this.config.dominanceModel),
      subpopulation,
    });
  }

  _scorePopulation(generation, environmentState) {
    for (const individual of this.population) {
      let result;
      if (this.config.fitnessFunction) {
        result = {
          combined: this.config.fitnessFunction(individual, this.population, generation),
          components: [],
        };
      } else {
        result = this.fitnessPipeline.score(individual, {
          population: this.population,
          generation,
          environmentState,
          predatorPopulation: this.predators,
        });
      }
      individual.viabilityScore = result.combined;
      individual.fitnessBreakdown = result.components;
      individual.fitness = relativeReproductiveFitness(result.combined, 1);
      individual.matingScore = this.config.sexualSelection?.enabled
        ? 0.05 + ornamentValue(individual, this.config.sexualSelection.trait)
        : 1;
    }
  }

  _breedNextGeneration(generation) {
    const offspring = [];
    while (offspring.length < this.config.populationSize) {
      const parentA = this._sampleParent();
      const sexual = this.config.matingSystem === 'sexual' && this.population.length > 1;
      const parentB = sexual ? this._sampleMate(parentA) : parentA;
      const gameteA = parentA.genome.makeGamete(this._gameteOptions());
      const gameteB = parentB.genome.makeGamete(this._gameteOptions());
      let genome = new DiploidGenome(gameteA, gameteB);
      if (this.config.translocationRate > 0 && this.rng.next() < this.config.translocationRate) {
        genome = genome.translocateModule(this.rng);
      }
      const subpopulation = this._offspringSubpopulation(parentA.subpopulation);
      offspring.push(this._makeIndividual({
        genome,
        generation,
        parentIds: [parentA.id, parentB.id],
        subpopulation,
      }));
    }
    return offspring;
  }

  _advanceGeneration(generation) {
    this.predators?.advance(this.population, generation);
    this.population = this.config.demography?.enabled
      ? this._advanceDemography(generation)
      : this._breedNextGeneration(generation);
  }

  _advanceDemography(generation) {
    const config = this.config.demography;
    for (const individual of this.population) individual.age++;
    const mature = this.population.filter(individual => individual.age >= config.matureAge);
    const original = this.population;
    this.population = mature.length > 1 ? mature : original;
    const targetBirths = Math.max(1, mature.length * config.fecundity);
    const previousSize = this.config.populationSize;
    this.config.populationSize = targetBirths;
    const newborns = this._breedNextGeneration(generation);
    this.config.populationSize = previousSize;
    this.population = original;
    const viableAdults = original.filter(individual => individual.age < config.longevity);
    const candidates = [...viableAdults, ...newborns];
    return _weightedSampleWithoutReplacement(
      candidates,
      Math.min(config.carryingCapacity, candidates.length),
      individual => individual.fitness,
      this.rng,
    );
  }

  _sampleMate(parent) {
    const isolation = this.config.reproductiveIsolation;
    if (!isolation?.enabled) return this._sampleParent(parent.id);
    const originalPool = this.population;
    const compatible = originalPool.filter(candidate =>
      candidate.id !== parent.id
      && candidate.genome.haplotypeA.hammingDistance(parent.genome.haplotypeA) / 120 <= isolation.threshold
    );
    if (compatible.length === 0) return this._sampleParent(parent.id);
    const previous = this.population;
    this.population = compatible;
    const mate = this._sampleParent();
    this.population = previous;
    return mate;
  }

  _offspringSubpopulation(parentSubpopulation) {
    const migration = this.config.migration;
    if (!migration || migration.subpopulations <= 1 || this.rng.next() >= migration.rate) {
      return parentSubpopulation;
    }
    let destination = this.rng.int(migration.subpopulations - 1);
    if (destination >= parentSubpopulation) destination++;
    return destination;
  }

  _gameteOptions() {
    return {
      recombinationRate: this.config.recombinationRate,
      mutationRate: this.config.mutationRate,
      mutationBias: this.config.mutationBias,
      rng: this.rng,
    };
  }

  _sampleParent(excludeId = null) {
    let candidates = this.breedingPoolIds
      ? this.population.filter(individual => this.breedingPoolIds.has(individual.id))
      : this.population;
    if (excludeId != null) candidates = candidates.filter(individual => individual.id !== excludeId);
    if (candidates.length === 0) candidates = this.population.filter(individual => individual.id !== excludeId);
    const total = candidates.reduce(
      (sum, individual) => sum + individual.fitness * individual.matingScore,
      0,
    );
    let draw = this.rng.next() * total;
    for (const individual of candidates) {
      draw -= individual.fitness * individual.matingScore;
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
      predatorPopulation: this.predators?.population ?? [],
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

function _weightedSampleWithoutReplacement(items, count, weight, rng) {
  const pool = [...items];
  const selected = [];
  while (selected.length < count && pool.length > 0) {
    const total = pool.reduce((sum, item) => sum + Math.max(0.0001, weight(item)), 0);
    let draw = rng.next() * total;
    let selectedIndex = pool.length - 1;
    for (let index = 0; index < pool.length; index++) {
      draw -= Math.max(0.0001, weight(pool[index]));
      if (draw <= 0) {
        selectedIndex = index;
        break;
      }
    }
    selected.push(pool.splice(selectedIndex, 1)[0]);
  }
  return selected;
}
