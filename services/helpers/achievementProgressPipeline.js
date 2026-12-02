/**
 * Pipelines de progreso de un UserAchievement: cada uno es UNA escritura atómica con upsert por `{ user, achievement }`,
 * aplicada con el driver nativo (Mongoose no castea pipelines).
 * - una fila `completed` queda congelada (conserva `currentCount` y `window`)
 * - el filtro del upsert NUNCA incluye `status`: una fila completada no coincidiría y el upsert insertaría otra (E11000)
 */

const isCompleted = { $eq: ['$status', 'completed'] };

/** `frozenValue` si la fila ya está completada; `activeValue` si sigue en curso. */
const unlessCompleted = (frozenValue, activeValue) => ({ $cond: [isCompleted, frozenValue, activeValue] });

/** Defaults y timestamps que el esquema daría a un documento insertado por upsert, más `progressFields`. */
function withRowDefaults(progressFields) {
  return [
    {
      $set: {
        status: { $ifNull: ['$status', 'locked'] },
        unlockedAt: { $ifNull: ['$unlockedAt', null] },
        completedAt: { $ifNull: ['$completedAt', null] },
        createdAt: { $ifNull: ['$createdAt', '$$NOW'] },
        updatedAt: '$$NOW',
        ...progressFields,
      },
    },
  ];
}

/** Suma 1 al progreso acumulado (logros sin `sameWindow`). */
export function buildIncrementProgressPipeline() {
  return withRowDefaults({
    currentCount: unlessCompleted('$currentCount', { $add: [{ $ifNull: ['$currentCount', 0] }, 1] }),
  });
}

/** Asigna el progreso absoluto (`streak:updated`: la racha actual); una fila completada no cambia. */
export function buildAbsoluteProgressPipeline(value) {
  return withRowDefaults({
    currentCount: unlessCompleted('$currentCount', { $literal: value }),
  });
}

/**
 * Cuenta eventos dentro de una misma instancia de franja (logros con `sameWindow`).
 * Las claves son fechas locales `YYYY-MM-DD`, ordenables como string:
 * - misma clave: suma 1
 * - clave mayor (o sin franja guardada): reinicia en 1
 * - clave MENOR (evento tardío o fuera de orden): se ignora, sin reinicio ni suma
 * `currentCount` refleja el conteo de la instancia vigente.
 */
export function buildWindowProgressPipeline(windowKey) {
  const eventKey = { $literal: windowKey };
  const storedKey = { $ifNull: ['$window.key', null] };
  const storedCount = { $ifNull: ['$window.count', 0] };

  const startsNewInstance = { $or: [{ $eq: [storedKey, null] }, { $gt: [eventKey, storedKey] }] };
  const continuesInstance = { $eq: [storedKey, eventKey] };

  return withRowDefaults({
    window: unlessCompleted('$window', {
      $cond: [
        startsNewInstance,
        { key: eventKey, count: 1 },
        { $cond: [continuesInstance, { key: eventKey, count: { $add: [storedCount, 1] } }, '$window'] },
      ],
    }),
    currentCount: unlessCompleted('$currentCount', {
      $cond: [
        startsNewInstance,
        1,
        { $cond: [continuesInstance, { $add: [storedCount, 1] }, { $ifNull: ['$currentCount', 0] }] },
      ],
    }),
  });
}
