export class SeededRandom {
  constructor(seed = 'evolution') {
    this.seed = String(seed);
    this._state = _hash(this.seed) || 0x6d2b79f5;
  }

  next() {
    let t = this._state += 0x6d2b79f5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  int(maxExclusive) {
    return Math.floor(this.next() * maxExclusive);
  }

  pick(items) {
    return items[this.int(items.length)];
  }
}

function _hash(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
