import Goal from '../../models/goalsModel.js';
import { NotFoundResponseModel } from '../../models/responseModel.js';

/** Meta del usuario; sin goalId devuelve goal y error en null, y si no existe, error NotFound. */
export async function findOwnedGoal(goalId, userId) {
  if (!goalId) {
    return { goal: null, error: null };
  }

  const goal = await Goal.findOne({ _id: goalId, userId });
  if (!goal) {
    return { goal: null, error: new NotFoundResponseModel('Meta no encontrada') };
  }

  return { goal, error: null };
}
