import Goal from '../../models/goalsModel.js';
import { ConflictResponseModel } from '../../models/responseModel.js';

export const COMPLETED_GOAL_CONFLICT_MESSAGE =
  'Esta meta ya está completada. Reabrila desde su detalle para sumarle tareas o submetas. Si no ves el botón, actualizá la app.';

/** 409 si la meta está completada; null si no. Se llama antes de escribir. */
export async function assertGoalOpen(goalId, userId) {
  if (!goalId) return null;

  const completedGoal = await Goal.exists({ _id: goalId, userId, status: 'completed' });
  return completedGoal ? new ConflictResponseModel(COMPLETED_GOAL_CONFLICT_MESSAGE) : null;
}
