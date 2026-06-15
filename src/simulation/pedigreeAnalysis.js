export function sharedAncestorIds(individualA, individualB, individualIndex) {
  const ancestorsA = _ancestorDepths(individualA, individualIndex);
  const ancestorsB = _ancestorDepths(individualB, individualIndex);
  return [...ancestorsA.keys()].filter(id => ancestorsB.has(id));
}

export function closestSharedAncestor(individualA, individualB, individualIndex) {
  const ancestorsA = _ancestorDepths(individualA, individualIndex);
  const ancestorsB = _ancestorDepths(individualB, individualIndex);
  let best = null;
  let bestDistance = Infinity;
  for (const [id, depthA] of ancestorsA) {
    const depthB = ancestorsB.get(id);
    if (depthB == null) continue;
    if (depthA + depthB < bestDistance) {
      best = individualIndex.get(id);
      bestDistance = depthA + depthB;
    }
  }
  return best;
}

export function lineagePath(individual, individualIndex) {
  const path = [];
  let current = individual;
  while (current) {
    path.push(current);
    current = individualIndex.get(current.parentIds[0]);
  }
  return path.reverse();
}

function _ancestorDepths(individual, index) {
  const result = new Map();
  const queue = [[individual.id, 0]];
  while (queue.length) {
    const [id, depth] = queue.shift();
    if (result.has(id)) continue;
    result.set(id, depth);
    const current = index.get(id);
    for (const parentId of current?.parentIds ?? []) queue.push([parentId, depth + 1]);
  }
  return result;
}
