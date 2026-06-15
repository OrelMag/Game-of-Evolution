import { CreatureRenderer } from '../creature/renderer.js';
import {
  buildIndividualIndex,
  DEFAULT_ANCESTRY_DEPTH,
  DEFAULT_ANCESTRY_NODE_CAP,
  extractAncestry,
  layoutAncestry,
} from './ancestryGraph.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const NODE_WIDTH = 94;
const NODE_HEIGHT = 76;

export class AncestryView {
  constructor({ onSelect, nodeCap = DEFAULT_ANCESTRY_NODE_CAP } = {}) {
    this.onSelect = onSelect;
    this.nodeCap = nodeCap;
    this.renderer = new CreatureRenderer();
    this.svg = document.getElementById('ancestry-svg');
    this.graphGroup = document.getElementById('ancestry-graph');
    this.empty = document.getElementById('ancestry-empty');
    this.notice = document.getElementById('ancestry-notice');
    this.depthInput = document.getElementById('ancestry-depth');
    this.depthValue = document.getElementById('ancestry-depth-value');
    this.transform = { x: 0, y: 0, scale: 1 };
    this.snapshots = [];
    this.selected = null;
    this._bind();
  }

  setSnapshots(snapshots) {
    this.snapshots = snapshots;
    this.index = buildIndividualIndex(snapshots);
  }

  clear() {
    this.selected = null;
    this.graphGroup.innerHTML = '';
    this.empty.classList.remove('hidden');
    this.notice.textContent = '';
  }

  show(selectedIndividual) {
    this.selected = selectedIndividual;
    if (!selectedIndividual) {
      this.clear();
      return;
    }
    const maximumDepth = Math.max(0, selectedIndividual.generation);
    this.depthInput.max = maximumDepth;
    this.depthInput.value = Math.min(DEFAULT_ANCESTRY_DEPTH, maximumDepth);
    this._render();
  }

  fitView() {
    const nodes = [...this.graphGroup.querySelectorAll('.ancestry-node')];
    if (nodes.length === 0) return;
    const rect = this.svg.getBoundingClientRect();
    const bounds = nodes.map(node => ({
      x: Number(node.dataset.x),
      y: Number(node.dataset.y),
    }));
    const minX = Math.min(...bounds.map(point => point.x)) - NODE_WIDTH;
    const maxX = Math.max(...bounds.map(point => point.x)) + NODE_WIDTH;
    const minY = Math.min(...bounds.map(point => point.y)) - NODE_HEIGHT;
    const maxY = Math.max(...bounds.map(point => point.y)) + NODE_HEIGHT;
    const scale = Math.min(
      1.4,
      (rect.width - 50) / Math.max(1, maxX - minX),
      (rect.height - 50) / Math.max(1, maxY - minY),
    );
    this.transform = {
      scale,
      x: (rect.width - (maxX - minX) * scale) / 2 - minX * scale,
      y: (rect.height - (maxY - minY) * scale) / 2 - minY * scale,
    };
    this._applyTransform();
  }

  resetView() {
    this.transform = {
      x: Math.max(120, this.svg.clientWidth - 120),
      y: this.svg.clientHeight / 2,
      scale: 1,
    };
    this._applyTransform();
  }

  _render() {
    const depth = Number(this.depthInput.value);
    this.depthValue.textContent = depth;
    const graph = extractAncestry(this.index, this.selected, depth, this.nodeCap);
    const positions = layoutAncestry(graph);
    this.graphGroup.innerHTML = '';

    for (const edge of graph.edges) this._drawEdge(edge, positions);
    for (const node of graph.nodes) this._drawNode(node.individual, positions.get(node.individual.id));

    this.empty.classList.toggle('hidden', graph.nodes.length > 0);
    const messages = [];
    if (graph.truncatedByDepth) messages.push(`Showing ${depth} ancestral generations`);
    if (graph.truncatedByCap) messages.push(`Limited to ${this.nodeCap} individuals`);
    this.notice.textContent = messages.join(' | ');
    requestAnimationFrame(() => this.resetView());
  }

  _drawEdge(edge, positions) {
    const parent = positions.get(edge.parentId);
    const child = positions.get(edge.childId);
    if (!parent || !child) return;
    const path = document.createElementNS(SVG_NS, 'path');
    const startX = parent.x + NODE_WIDTH / 2;
    const endX = child.x - NODE_WIDTH / 2;
    const midpoint = (startX + endX) / 2;
    path.setAttribute('d', `M${startX},${parent.y} C${midpoint},${parent.y} ${midpoint},${child.y} ${endX},${child.y}`);
    path.setAttribute('class', 'ancestry-edge');
    path.dataset.parentId = edge.parentId;
    path.dataset.childId = edge.childId;
    this.graphGroup.appendChild(path);
  }

  _drawNode(individual, position) {
    if (!position) return;
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('class', `ancestry-node${individual.id === this.selected.id ? ' selected' : ''}`);
    group.setAttribute('transform', `translate(${position.x},${position.y})`);
    group.dataset.id = individual.id;
    group.dataset.x = position.x;
    group.dataset.y = position.y;

    const card = document.createElementNS(SVG_NS, 'rect');
    card.setAttribute('x', -NODE_WIDTH / 2);
    card.setAttribute('y', -NODE_HEIGHT / 2);
    card.setAttribute('width', NODE_WIDTH);
    card.setAttribute('height', NODE_HEIGHT);
    card.setAttribute('rx', 8);
    card.setAttribute('class', 'ancestry-node-card');
    group.appendChild(card);

    const image = document.createElementNS(SVG_NS, 'image');
    image.setAttribute('href', this.renderer.thumbnailPhenotype(individual.phenotype, 48));
    image.setAttribute('x', -43);
    image.setAttribute('y', -29);
    image.setAttribute('width', 48);
    image.setAttribute('height', 58);
    group.appendChild(image);

    const id = _text(`#${individual.id}`, 10, -14, 'ancestry-node-id');
    const generation = _text(`Gen ${individual.generation}`, 10, 2, 'ancestry-node-meta');
    const fitness = _text(`Fit ${individual.fitness.toFixed(2)}`, 10, 17, 'ancestry-node-meta');
    group.append(id, generation, fitness);
    group.addEventListener('click', event => {
      event.stopPropagation();
      this.onSelect?.(individual);
    });
    this.graphGroup.appendChild(group);
  }

  _bind() {
    this.depthInput.addEventListener('input', () => this.selected && this._render());
    document.getElementById('btn-ancestry-fit').addEventListener('click', () => this.fitView());
    document.getElementById('btn-ancestry-reset').addEventListener('click', () => this.resetView());

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let originalX = 0;
    let originalY = 0;
    this.svg.addEventListener('mousedown', event => {
      if (event.target.closest('.ancestry-node')) return;
      dragging = true;
      startX = event.clientX;
      startY = event.clientY;
      originalX = this.transform.x;
      originalY = this.transform.y;
    });
    window.addEventListener('mousemove', event => {
      if (!dragging) return;
      this.transform.x = originalX + event.clientX - startX;
      this.transform.y = originalY + event.clientY - startY;
      this._applyTransform();
    });
    window.addEventListener('mouseup', () => { dragging = false; });
    this.svg.addEventListener('wheel', event => {
      event.preventDefault();
      const factor = event.deltaY > 0 ? 0.9 : 1.1;
      const rect = this.svg.getBoundingClientRect();
      const mouseX = event.clientX - rect.left;
      const mouseY = event.clientY - rect.top;
      this.transform.x = mouseX + (this.transform.x - mouseX) * factor;
      this.transform.y = mouseY + (this.transform.y - mouseY) * factor;
      this.transform.scale = Math.max(0.15, Math.min(4, this.transform.scale * factor));
      this._applyTransform();
    }, { passive: false });
  }

  _applyTransform() {
    this.graphGroup.setAttribute(
      'transform',
      `translate(${this.transform.x},${this.transform.y}) scale(${this.transform.scale})`,
    );
  }
}

function _text(value, x, y, className) {
  const text = document.createElementNS(SVG_NS, 'text');
  text.textContent = value;
  text.setAttribute('x', x);
  text.setAttribute('y', y);
  text.setAttribute('class', className);
  return text;
}
