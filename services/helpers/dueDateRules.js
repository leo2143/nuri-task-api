import { toFloatingYmd, toLocalYmd } from './dateTime.js';

export const DUE_DATE_PAST_MESSAGE = 'La fecha límite no puede ser anterior al día actual';
export const DUE_DATE_INVALID_MESSAGE = 'Debe ser una fecha válida';

/**
 * YYYY-MM-DD del calendario recibido (primeros 10 caracteres); un Date se lee como su día UTC.
 * null si no hay fecha o es inválida.
 */
export function toDueDateYmd(dueDate) {
  if (dueDate === undefined || dueDate === null || dueDate === '') return null;
  if (Number.isNaN(new Date(dueDate).getTime())) return null;

  return dueDate instanceof Date ? dueDate.toISOString().slice(0, 10) : String(dueDate).slice(0, 10);
}

/**
 * Fecha límite entrante en su forma flotante (mediodía UTC del día recibido); null si no hay fecha.
 * Un valor que no se puede interpretar se devuelve tal cual para que la validación lo rechace.
 */
export function normalizeDueDate(dueDate) {
  if (dueDate === undefined || dueDate === null || dueDate === '') return null;
  if (dueDate instanceof Date && Number.isNaN(dueDate.getTime())) return dueDate;

  return toFloatingYmd(dueDate) ?? dueDate;
}

/** "Hoy" (YYYY-MM-DD) en ART. */
export function getTodayYmd() {
  return toLocalYmd(new Date());
}

/** true si la fecha límite cae antes de "hoy"; sin fecha o inválida, false. */
export function isDueDateInPast(dueDate, todayYmd = getTodayYmd()) {
  const dueYmd = toDueDateYmd(dueDate);
  return dueYmd !== null && dueYmd < todayYmd;
}

/** Error si la fecha límite cambia respecto de la guardada y queda en el pasado; null si no. Para UPDATE. */
export function getDueDateChangeError(incomingDueDate, storedDueDate, todayYmd = getTodayYmd()) {
  const incomingYmd = toDueDateYmd(incomingDueDate);
  if (incomingYmd === null) return null;
  if (incomingYmd === toDueDateYmd(storedDueDate)) return null;

  return incomingYmd < todayYmd ? DUE_DATE_PAST_MESSAGE : null;
}
