/**
 * Transiciones de status de meta. Completar no se deriva del progreso.
 */

export const COMPLETED_GOAL_STATUS_MESSAGE =
  'Esta meta ya está completada. Si querés retomarla, reabrila desde su detalle.';

export const COMPLETED_GOAL_EDIT_MESSAGE =
  'Esta meta ya está completada. Reabrila desde su detalle para editarla. Si no ves el botón, actualizá la app.';

/** true si el cambio de status es una reapertura (completed -> active). */
export function isReopenTransition(currentStatus, nextStatus) {
  return currentStatus === 'completed' && nextStatus === 'active';
}

/** Mensaje de error si la transición de status no está permitida; null si es válida. */
export function getStatusTransitionError(currentStatus, nextStatus) {
  if (!nextStatus || currentStatus === nextStatus) return null;

  if (isReopenTransition(currentStatus, nextStatus)) return null;

  if (currentStatus === 'completed') {
    return COMPLETED_GOAL_STATUS_MESSAGE;
  }

  if (nextStatus === 'completed' && currentStatus === 'paused') {
    return 'Reanudá la meta antes de cerrarla';
  }

  return null;
}

/** Mensaje de error si la meta no se puede cerrar (exige al menos un hijo y todos hechos); null si se puede. */
export function getCompleteEligibilityError(goal) {
  const totalTasks = goal.totalTasks || 0;
  const totalSubGoals = goal.totalSubGoals || 0;
  const totalChildren = totalTasks + totalSubGoals;

  if (totalChildren === 0) {
    return 'No se puede cerrar una meta vacía. Agregá al menos una tarea o submeta.';
  }

  const allTasksDone = (goal.completedTasks || 0) === totalTasks;
  const allSubGoalsDone = (goal.completedSubGoals || 0) === totalSubGoals;
  if (!allTasksDone || !allSubGoalsDone) {
    return 'No se puede cerrar la meta: hay tareas o submetas pendientes.';
  }

  return null;
}
