import { ALPHABET, Genome, PART_LENGTH, TOTAL_LENGTH } from './genome.js';

const DOMINANCE_ORDER = {
  additive: null,
  gDominant: ['G', 'O', 'D'],
  oDominant: ['O', 'G', 'D'],
  dDominant: ['D', 'G', 'O'],
};

export class DiploidGenome {
  constructor(haplotypeA, haplotypeB) {
    if (!(haplotypeA instanceof Genome) || !(haplotypeB instanceof Genome)) {
      throw new TypeError('DiploidGenome requires two Genome instances');
    }
    this.haplotypeA = haplotypeA;
    this.haplotypeB = haplotypeB;
  }

  static fromLegacy(genome) {
    return new DiploidGenome(genome, new Genome(genome.sequence));
  }

  getGenotype(locus) {
    _validateLocus(locus);
    return [this.haplotypeA.sequence[locus], this.haplotypeB.sequence[locus]];
  }

  heterozygosity() {
    let heterozygous = 0;
    for (let locus = 0; locus < TOTAL_LENGTH; locus++) {
      if (this.haplotypeA.sequence[locus] !== this.haplotypeB.sequence[locus]) heterozygous++;
    }
    return heterozygous / TOTAL_LENGTH;
  }

  expressedPartFrequencies(partIndex, dominanceModel = 'additive') {
    const start = partIndex * PART_LENGTH;
    const counts = { G: 0, O: 0, D: 0 };
    for (let locus = start; locus < start + PART_LENGTH; locus++) {
      const [a, b] = this.getGenotype(locus);
      if (a === b || dominanceModel === 'additive') {
        counts[a] += 0.5;
        counts[b] += 0.5;
      } else {
        const order = DOMINANCE_ORDER[dominanceModel] ?? DOMINANCE_ORDER.additive;
        const expressed = order?.find(allele => allele === a || allele === b);
        counts[expressed ?? a] += 1;
      }
    }
    return {
      g: counts.G,
      o: counts.O,
      d: counts.D,
      gn: counts.G / PART_LENGTH,
      on: counts.O / PART_LENGTH,
      dn: counts.D / PART_LENGTH,
    };
  }

  makeGamete({ recombinationRate = 0, mutationRate = 0, mutationBias = null, rng }) {
    if (!rng) throw new Error('makeGamete requires a random number generator');
    let source = rng.next() < 0.5 ? 0 : 1;
    const chars = new Array(TOTAL_LENGTH);

    for (let locus = 0; locus < TOTAL_LENGTH; locus++) {
      if (locus > 0 && rng.next() < recombinationRate) source = 1 - source;
      const allele = source === 0
        ? this.haplotypeA.sequence[locus]
        : this.haplotypeB.sequence[locus];
      chars[locus] = rng.next() < mutationRate
        ? _mutatedAllele(allele, mutationBias, rng)
        : allele;
    }
    return new Genome(chars.join(''));
  }

  translocateModule(rng) {
    const haplotypes = [this.haplotypeA, this.haplotypeB];
    const target = rng.int(2);
    const chars = [...haplotypes[target].sequence];
    const partA = rng.int(TOTAL_LENGTH / PART_LENGTH);
    let partB = rng.int((TOTAL_LENGTH / PART_LENGTH) - 1);
    if (partB >= partA) partB++;
    const startA = partA * PART_LENGTH;
    const startB = partB * PART_LENGTH;
    const moduleA = chars.slice(startA, startA + PART_LENGTH);
    const moduleB = chars.slice(startB, startB + PART_LENGTH);
    chars.splice(startA, PART_LENGTH, ...moduleB);
    chars.splice(startB, PART_LENGTH, ...moduleA);
    const changed = new Genome(chars.join(''));
    return target === 0
      ? new DiploidGenome(changed, this.haplotypeB)
      : new DiploidGenome(this.haplotypeA, changed);
  }
}

function _mutatedAllele(current, mutationBias, rng) {
  const candidates = ALPHABET.filter(candidate => candidate !== current);
  if (!mutationBias?.allele || !candidates.includes(mutationBias.allele)) return rng.pick(candidates);
  const strength = Math.max(0, Math.min(1, mutationBias.strength ?? 0));
  if (rng.next() < strength) return mutationBias.allele;
  return rng.pick(candidates);
}

function _validateLocus(locus) {
  if (!Number.isInteger(locus) || locus < 0 || locus >= TOTAL_LENGTH) {
    throw new RangeError(`Locus must be an integer from 0 to ${TOTAL_LENGTH - 1}`);
  }
}
