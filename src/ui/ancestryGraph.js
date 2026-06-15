export const DEFAULT_ANCESTRY_DEPTH = 8;
export const DEFAULT_ANCESTRY_NODE_CAP = 500;

export function buildIndividualIndex(snapshots) {
  const index = new Map();
  for (const snapshot of snapshots) {
    for (const individual of snapshot.population) index.set(individual.id, individual);
  }
  return index;
}

export function extractAncestry(
  individualIndex,
  selectedIndividual,
  maxDepth = DEFAULT_ANCESTRY_DEPTH,
  nodeCap = DEFAULT_ANCESTRY_NODE_CAP,
) {
  if (!selectedIndividual) {
    return { nodes: [], edges: [], truncatedByDepth: false, truncatedByCap: false };
  }

  const nodes = [];
  const edges = [];
  const depths = new Map([[selectedIndividual.id, 0]]);
  const queue = [selectedIndividual.id];
  let truncatedByDepth = false;
  let truncatedByCap = false;

  while (queue.length > 0) {
    const childId = queue.shift();
    const child = individualIndex.get(childId);
    const depth = depths.get(childId);
    if (!child) continue;

    nodes.push({ individual: child, depth });
    if (child.parentIds.length === 0) continue;
    if (depth >= maxDepth) {
      truncatedByDepth = true;
      continue;
    }

    for (const parentId of child.parentIds) {
      const parent = individualIndex.get(parentId);
      if (!parent) continue;

      if (!depths.has(parentId)) {
        if (depths.size >= nodeCap) {
          truncatedByCap = true;
          continue;
        }
        depths.set(parentId, depth + 1);
        queue.push(parentId);
      }

      if (depths.has(parentId)) edges.push({ parentId, childId });
    }
  }

  return {
    nodes,
    edges: _deduplicateEdges(edges),
    truncatedByDepth,
    truncatedByCap,
  };
}

export function layoutAncestry(graph, { generationGap = 180, nodeGap = 86 } = {}) {
  const layers = new Map();
  for (const node of graph.nodes) {
    if (!layers.has(node.depth)) layers.set(node.depth, []);
    layers.get(node.depth).push(node.individual);
  }

  const childIdsByParent = new Map();
  for (const edge of graph.edges) {
    if (!childIdsByParent.has(edge.parentId)) childIdsByParent.set(edge.parentId, []);
    childIdsByParent.get(edge.parentId).push(edge.childId);
  }

  const positions = new Map();
  const maxDepth = Math.max(0, ...layers.keys());
  for (let depth = 0; depth <= maxDepth; depth++) {
    const layer = layers.get(depth) ?? [];
    const previousOrder = new Map(
      (layers.get(depth - 1) ?? []).map((individual, index) => [individual.id, index]),
    );

    layer.sort((a, b) => {
      const baryA = _barycenter(childIdsByParent.get(a.id), previousOrder);
      const baryB = _barycenter(childIdsByParent.get(b.id), previousOrder);
      return baryA - baryB || a.id - b.id;
    });

    const totalHeight = (layer.length - 1) * nodeGap;
    layer.forEach((individual, index) => {
      positions.set(individual.id, {
        x: -depth * generationGap,
        y: index * nodeGap - totalHeight / 2,
        depth,
      });
    });
  }

  return positions;
}

function _barycenter(childIds = [], previousOrder) {
  const positions = childIds
    .map(id => previousOrder.get(id))
    .filter(value => value != null);
  if (positions.length === 0) return Number.POSITIVE_INFINITY;
  return positions.reduce((sum, value) => sum + value, 0) / positions.length;
}

function _deduplicateEdges(edges) {
  const seen = new Set();
  return edges.filter(edge => {
    const key = `${edge.parentId}:${edge.childId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
