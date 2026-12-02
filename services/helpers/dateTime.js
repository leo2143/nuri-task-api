/**
 * Primitivas de fecha en la zona del producto (ART, `DEFAULT_TIMEZONE`).
 *
 * Dos tipos de fecha que nunca se mezclan:
 * - INSTANTES (createdAt, completedAt, occurredAt): se resuelven en ART.
 * - FECHAS FLOTANTES (dueDate, guardada como `YYYY-MM-DDT12:00:00Z`): se comparan y muestran como su Y-M-D UTC.
 *
 * La lógica de días usa claves `YYYY-MM-DD` y aritmética sobre esas claves, nunca ms / 24h.
 */

/** Zona del producto: Argentina (ART, UTC-3 sin horario de verano). */
export const DEFAULT_TIMEZONE = 'America/Argentina/Buenos_Aires';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const YMD_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;
const HOUR_MINUTE_PATTERN = /^(\d{2}):(\d{2})$/;

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: DEFAULT_TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/**
 * Partes de calendario de un instante en ART.
 * @param {Date|number} instant
 * @returns {{year:number, month:number, day:number, hour:number, minute:number, second:number, weekday:number}}
 *   `month` 1-12 y `weekday` 0 (domingo) a 6 (sábado)
 */
export function getZonedParts(instant) {
  const parts = {};
  for (const { type, value } of partsFormatter.formatToParts(instant)) {
    if (type !== 'literal') {
      parts[type] = Number(value);
    }
  }

  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    // Algunos ICU devuelven 24 a medianoche con h23
    hour: parts.hour === 24 ? 0 : parts.hour,
    minute: parts.minute,
    second: parts.second,
    weekday: new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay(),
  };
}

/**
 * Desfase de ART respecto de UTC en ms, evaluado en el instante dado.
 * @param {number} timestamp
 * @returns {number}
 */
function getOffsetMs(timestamp) {
  const { year, month, day, hour, minute, second } = getZonedParts(timestamp);
  const wholeSecondTimestamp = timestamp - (((timestamp % 1000) + 1000) % 1000);
  return Date.UTC(year, month - 1, day, hour, minute, second) - wholeSecondTimestamp;
}

/**
 * Clave de día `YYYY-MM-DD` de un instante en ART.
 * @param {Date|number} instant
 * @returns {string}
 */
export function toLocalYmd(instant) {
  const { year, month, day } = getZonedParts(instant);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Minutos transcurridos desde la medianoche ART del instante (0-1439).
 * @param {Date|number} instant
 * @returns {number}
 */
export function localMinutesOfDay(instant) {
  const { hour, minute } = getZonedParts(instant);
  return hour * 60 + minute;
}

/**
 * @param {string} ymd - `YYYY-MM-DD`
 * @returns {number} ms UTC de la medianoche de esa fecha
 */
function ymdToUtcMs(ymd) {
  const match = YMD_PATTERN.exec(ymd);
  if (!match) {
    throw new RangeError(`Invalid YMD: ${ymd}`);
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/**
 * Suma `days` (puede ser negativo) a una clave `YYYY-MM-DD`. Aritmética de calendario pura.
 * @param {string} ymd
 * @param {number} days
 * @returns {string}
 */
export function addDaysToYmd(ymd, days) {
  return new Date(ymdToUtcMs(ymd) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/**
 * Días de calendario entre dos claves `YYYY-MM-DD`: `a - b` (positivo cuando `a` es posterior).
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function diffYmdDays(a, b) {
  return Math.round((ymdToUtcMs(a) - ymdToUtcMs(b)) / MS_PER_DAY);
}

/**
 * Instante UTC de una hora de pared ART (`ymd` + `HH:mm`).
 * @param {string} ymd - `YYYY-MM-DD`
 * @param {string} hourMinute - `HH:mm`
 * @returns {Date}
 */
export function zonedTimeToInstant(ymd, hourMinute) {
  const match = HOUR_MINUTE_PATTERN.exec(hourMinute);
  if (!match) {
    throw new RangeError(`Invalid HH:mm: ${hourMinute}`);
  }

  const wallClockAsUtc = ymdToUtcMs(ymd) + (Number(match[1]) * 60 + Number(match[2])) * 60 * 1000;
  return new Date(wallClockAsUtc - getOffsetMs(wallClockAsUtc));
}

/**
 * Ventana [start, end) de un día ART: de la medianoche de `ymd` a la de `ymd + 1`.
 * @param {string} ymd - `YYYY-MM-DD`
 * @returns {{start: Date, end: Date}}
 */
export function getLocalDayRange(ymd) {
  return {
    start: zonedTimeToInstant(ymd, '00:00'),
    end: zonedTimeToInstant(addDaysToYmd(ymd, 1), '00:00'),
  };
}

/**
 * Normaliza una fecha límite a su forma flotante: mediodía UTC del día de calendario recibido (primeros 10 caracteres).
 * @param {Date|string|null|undefined} dueDate
 * @returns {Date|null} null si no hay fecha o no es válida
 */
export function toFloatingYmd(dueDate) {
  if (dueDate === undefined || dueDate === null || dueDate === '') return null;

  const ymd = dueDate instanceof Date ? dueDate.toISOString().slice(0, 10) : String(dueDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;

  const floating = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(floating.getTime()) || floating.toISOString().slice(0, 10) !== ymd) return null;

  return floating;
}

/**
 * Ventana UTC [start, end) que contiene la fecha flotante de `ymd` (guardada a las 12:00Z).
 * @param {string} ymd - `YYYY-MM-DD`
 * @returns {{start: Date, end: Date}}
 */
export function getFloatingDayRange(ymd) {
  const startMs = ymdToUtcMs(ymd);
  return { start: new Date(startMs), end: new Date(startMs + MS_PER_DAY) };
}
