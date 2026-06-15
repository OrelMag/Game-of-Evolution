import { PHENOTYPE_ENVIRONMENTS } from './phenotypeFitness.js';

export class EnvironmentSchedule {
  constructor({
    source = 'neutral',
    target = 'neutral',
    mode = 'static',
    timescale = 15,
  } = {}) {
    this.source = PHENOTYPE_ENVIRONMENTS[source] ? source : 'neutral';
    this.target = PHENOTYPE_ENVIRONMENTS[target] ? target : this.source;
    this.mode = mode;
    this.timescale = Math.max(1, timescale);
  }

  atGeneration(generation) {
    const blend = this._blend(generation);
    return {
      source: this.source,
      target: this.target,
      mode: this.mode,
      blend,
      targetTraits: _blendTargets(
        PHENOTYPE_ENVIRONMENTS[this.source],
        PHENOTYPE_ENVIRONMENTS[this.target],
        blend,
      ),
    };
  }

  _blend(generation) {
    if (this.mode === 'static' || this.source === this.target) return 0;
    if (this.mode === 'drift') return Math.min(1, generation / this.timescale);
    if (this.mode === 'oscillate') {
      return (Math.sin((2 * Math.PI * generation) / this.timescale - Math.PI / 2) + 1) / 2;
    }
    if (this.mode === 'catastrophe') {
      return Math.floor(generation / this.timescale) % 2;
    }
    return 0;
  }
}

function _blendTargets(source, target, blend) {
  const result = {};
  for (const key of ['bodyArea', 'tail', 'eyes', 'markings']) {
    result[key] = source[key] + (target[key] - source[key]) * blend;
  }
  return result;
}
