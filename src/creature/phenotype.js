import { PART_COUNT } from '../genome/genome.js';
import { decodeTraitFrequencies } from './traits.js';

export function decodeDiploidPhenotype(diploidGenome, dominanceModel = 'additive') {
  const frequencies = Array.from(
    { length: PART_COUNT },
    (_, part) => diploidGenome.expressedPartFrequencies(part, dominanceModel),
  );
  const traits = decodeTraitFrequencies(frequencies);
  traits.expression = {
    dominanceModel,
    partFrequencies: frequencies,
  };
  return traits;
}
