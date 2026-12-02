import Goal from '../../models/goalsModel.js';

export const MAX_GOAL_DEPTH = 20;

/** IDs de los descendientes de una meta (sin incluirla), acotado por userId; tolera ciclos corruptos. */
export async function getDescendantIds(goalId, userId) {
  const visited = new Set([goalId.toString()]);
  const descendantIds = [];
  let frontier = [goalId];

  for (let depth = 0; depth < MAX_GOAL_DEPTH && frontier.length > 0; depth++) {
    const children = await Goal.find({ parentGoalId: { $in: frontier }, userId })
      .select('_id')
      .lean();

    frontier = [];
    for (const child of children) {
      const childId = child._id.toString();
      if (visited.has(childId)) continue;
      visited.add(childId);
      descendantIds.push(childId);
      frontier.push(child._id);
    }
  }

  return descendantIds;
}

/** Ancestros de una meta (sin incluirla), del padre hacia arriba; tolera ciclos corruptos. */
export async function getAncestorChain(goalId, userId) {
  const visited = new Set([goalId.toString()]);
  const ancestors = [];

  let current = await Goal.findOne({ _id: goalId, userId }).select('parentGoalId').lean();

  while (current?.parentGoalId && ancestors.length < MAX_GOAL_DEPTH) {
    const parentId = current.parentGoalId.toString();
    if (visited.has(parentId)) break;
    visited.add(parentId);

    const parent = await Goal.findOne({ _id: parentId, userId }).select('parentGoalId status firstCompletedAt').lean();
    if (!parent) break;

    ancestors.push(parent);
    current = parent;
  }

  return ancestors;
}

export const GOAL_CYCLE_MESSAGE = 'No se pueden vincular estas metas: una ya forma parte de la otra.';

/** true si colgar goalId bajo newParentId crearía un ciclo. */
export async function wouldCreateGoalCycle(goalId, newParentId, userId) {
  if (goalId.toString() === newParentId.toString()) return true;

  const newParentAncestors = await getAncestorChain(newParentId, userId);
  return newParentAncestors.some(ancestor => ancestor._id.toString() === goalId.toString());
}
