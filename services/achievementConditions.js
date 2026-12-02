import { addDaysToYmd, localMinutesOfDay, toLocalYmd } from './helpers/dateTime.js';

const MS_PER_HOUR = 60 * 60 * 1000;

/**
 * @param {string} hourMinute - `HH:mm`
 * @returns {number} Minutos desde la medianoche
 */
function toMinutesOfDay(hourMinute) {
  const [hours, minutes] = hourMinute.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Evaluadores puros por condición: reciben el valor configurado y el contexto del evento y responden si el evento los
 * cumple.
 * `sameWindow` no filtra eventos: cambia cómo se cuenta el progreso.
 * @type {Object<string, (conditionValue: any, context: EvaluationContext) => boolean>}
 */
const CONDITION_EVALUATORS = {
  /**
   * Franja ART `[start, end)`: el inicio se incluye, el fin no. Si start > end la franja cruza la medianoche.
   * Se evalúa por la hora de pared ART del instante del evento.
   */
  timeWindow({ start, end }, { occurredAt }) {
    const minutesOfDay = localMinutesOfDay(occurredAt);
    const startMinutes = toMinutesOfDay(start);
    const endMinutes = toMinutesOfDay(end);

    return startMinutes < endMinutes
      ? minutesOfDay >= startMinutes && minutesOfDay < endMinutes
      : minutesOfDay >= startMinutes || minutesOfDay < endMinutes;
  },

  /** Tiempo transcurrido (instantes reales) entre la creación de la meta y su primer cierre. */
  maxDurationHours(maxHours, { occurredAt, startedAt }) {
    if (!startedAt) return false;
    return new Date(occurredAt).getTime() - new Date(startedAt).getTime() <= maxHours * MS_PER_HOUR;
  },
};

/**
 * Identidad de la instancia de franja a la que pertenece el evento (`YYYY-MM-DD`, ordenable como string).
 * Con franja es la fecha ART en que EMPEZÓ la franja; sin franja, el día calendario ART.
 * @param {{start: string, end: string}|undefined} timeWindow
 * @param {EvaluationContext} context
 * @returns {string}
 */
function getWindowKey(timeWindow, { occurredAt }) {
  const localDay = toLocalYmd(occurredAt);
  if (!timeWindow) return localDay;

  const crossesMidnight = toMinutesOfDay(timeWindow.start) > toMinutesOfDay(timeWindow.end);
  const startedBeforeMidnight = localMinutesOfDay(occurredAt) >= toMinutesOfDay(timeWindow.start);
  return crossesMidnight && !startedBeforeMidnight ? addDaysToYmd(localDay, -1) : localDay;
}

/**
 * Instancia de franja vigente "ahora".
 * @param {Object|null|undefined} conditions - Condiciones de un logro con `sameWindow`
 * @param {Date} [now]
 * @returns {string}
 */
export function getCurrentWindowKey(conditions, now = new Date()) {
  return getWindowKey(conditions?.timeWindow, { occurredAt: now });
}

/**
 * Evalúa las condiciones de un logro contra un evento. Es pura: solo usa el instante del servidor (`occurredAt`).
 * Las condiciones se combinan con AND. Un logro sin condiciones siempre pasa.
 * @param {Object|null|undefined} conditions - `{ timeWindow?, sameWindow?, maxDurationHours? }`
 * @param {EvaluationContext} context
 * @returns {{passes: boolean, windowKey: string|null}} `windowKey` solo si el logro tiene `sameWindow`
 *
 * @typedef {Object} EvaluationContext
 * @property {Date} occurredAt - Instante del evento: `completedAt` de la tarea o `firstCompletedAt` de la meta
 * @property {Date|null} [startedAt] - Inicio del ciclo medido (`createdAt` de la meta), para `maxDurationHours`
 */
export function evaluateAchievementConditions(conditions, context) {
  const activeConditions = conditions ?? {};

  for (const [conditionKey, evaluator] of Object.entries(CONDITION_EVALUATORS)) {
    const conditionValue = activeConditions[conditionKey];
    if (conditionValue === undefined || conditionValue === null) continue;
    if (!evaluator(conditionValue, context)) return { passes: false, windowKey: null };
  }

  return {
    passes: true,
    windowKey: activeConditions.sameWindow === true ? getWindowKey(activeConditions.timeWindow, context) : null,
  };
}
