import { diffYmdDays } from './dateTime.js';

/** Racha vigente al leer: 0 si pasó más de un día desde la última actividad. No escribe. */
export function getEffectiveStreak(metrics, todayYmd) {
  const storedStreak = metrics.currentStreak ?? 0;
  if (!metrics.lastActivityDay) return storedStreak;

  return diffYmdDays(todayYmd, metrics.lastActivityDay) > 1 ? 0 : storedStreak;
}

/**
 * Racha tras una actividad en `day` (día activo = día local con una tarea o una meta completada).
 * - sin actividad previa: racha 1
 * - diff <= 0 (mismo día o un día anterior): la racha no cambia y `lastActivityDay` no retrocede
 * - diff 1: racha + 1
 * - diff > 1: la racha se reinicia en 1
 */
export function describeStreakTransition(previous, day) {
  const storedStreak = previous.currentStreak ?? 0;
  const storedBest = previous.bestStreak ?? 0;
  const lastActivityDay = previous.lastActivityDay ?? null;

  const dayDiff = lastActivityDay ? diffYmdDays(day, lastActivityDay) : null;

  let currentStreak;
  if (dayDiff === null) {
    currentStreak = 1;
  } else if (dayDiff <= 0) {
    currentStreak = storedStreak;
  } else if (dayDiff === 1) {
    currentStreak = storedStreak + 1;
  } else {
    currentStreak = 1;
  }

  const prevEffectiveStreak = dayDiff !== null && dayDiff > 1 ? 0 : storedStreak;

  return {
    currentStreak,
    bestStreak: Math.max(storedBest, currentStreak),
    lastActivityDay: dayDiff === null || dayDiff > 0 ? day : lastActivityDay,
    prevEffectiveStreak,
    streakIncreased: currentStreak > prevEffectiveStreak,
  };
}
