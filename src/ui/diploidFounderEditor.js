import { CreatureRenderer } from '../creature/renderer.js';
import { decodeDiploidPhenotype } from '../creature/phenotype.js';
import { DiploidGenome } from '../genome/diploidGenome.js';
import { Genome, PART_COUNT } from '../genome/genome.js';
import { PART_NAMES } from '../creature/traits.js';

export class DiploidFounderEditor {
  constructor() {
    this.renderer = new CreatureRenderer();
    this.overlay = document.createElement('div');
    this.overlay.className = 'genome-editor-overlay hidden';
    this.overlay.innerHTML = `
      <div class="genome-editor-modal diploid-editor-modal">
        <div class="genome-editor-header"><h2>Edit Diploid Founder</h2><button class="genome-editor-close">x</button></div>
        <div class="genome-editor-body">
          <div class="genome-editor-preview"><canvas width="240" height="292"></canvas><button class="btn btn-ghost btn-sm copy-homolog">Copy A to B</button></div>
          <div class="genome-editor-parts diploid-editor-parts"></div>
        </div>
        <div class="genome-editor-footer"><button class="btn btn-secondary randomize-founder">Randomize</button><button class="btn btn-ghost cancel-founder">Cancel</button><button class="btn btn-primary apply-founder">Apply</button></div>
      </div>`;
    document.body.appendChild(this.overlay);
    this.canvas = this.overlay.querySelector('canvas');
    this.parts = this.overlay.querySelector('.diploid-editor-parts');
    this.overlay.querySelector('.genome-editor-close').addEventListener('click', () => this._finish(null));
    this.overlay.querySelector('.cancel-founder').addEventListener('click', () => this._finish(null));
    this.overlay.querySelector('.apply-founder').addEventListener('click', () => this._apply());
    this.overlay.querySelector('.copy-homolog').addEventListener('click', () => this._copyAtoB());
    this.overlay.querySelector('.randomize-founder').addEventListener('click', () => this._randomize());
  }

  show(genome, dominanceModel = 'additive') {
    this.dominanceModel = dominanceModel;
    this._renderInputs(genome);
    this.overlay.classList.remove('hidden');
    return new Promise(resolve => { this.resolve = resolve; });
  }

  _renderInputs(genome) {
    this.parts.innerHTML = '';
    for (let part = 0; part < PART_COUNT; part++) {
      const row = document.createElement('div');
      row.className = 'diploid-editor-row';
      row.innerHTML = `<span>${PART_NAMES[part]}</span>
        <input data-homolog="A" data-part="${part}" maxlength="8" value="${genome.haplotypeA.getSubstring(part)}">
        <input data-homolog="B" data-part="${part}" maxlength="8" value="${genome.haplotypeB.getSubstring(part)}">`;
      row.querySelectorAll('input').forEach(input => input.addEventListener('input', () => {
        input.value = input.value.toUpperCase().replace(/[^GOD]/g, '').slice(0, 8);
        this._preview();
      }));
      this.parts.appendChild(row);
    }
    this._preview();
  }

  _read() {
    const sequence = homolog => [...this.parts.querySelectorAll(`[data-homolog="${homolog}"]`)]
      .map(input => input.value).join('');
    const a = sequence('A');
    const b = sequence('B');
    if (a.length !== 120 || b.length !== 120) return null;
    return new DiploidGenome(new Genome(a), new Genome(b));
  }

  _preview() {
    const genome = this._read();
    if (genome) this.renderer.renderPhenotype(
      decodeDiploidPhenotype(genome, this.dominanceModel),
      this.canvas,
    );
  }

  _copyAtoB() {
    const a = [...this.parts.querySelectorAll('[data-homolog="A"]')];
    const b = [...this.parts.querySelectorAll('[data-homolog="B"]')];
    b.forEach((input, index) => { input.value = a[index].value; });
    this._preview();
  }

  _randomize() {
    this._renderInputs(new DiploidGenome(Genome.random(), Genome.random()));
  }

  _apply() {
    const genome = this._read();
    if (genome) this._finish(genome);
  }

  _finish(value) {
    this.overlay.classList.add('hidden');
    this.resolve?.(value);
    this.resolve = null;
  }
}
