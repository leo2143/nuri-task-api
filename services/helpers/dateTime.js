/**
 * Fechas en ART (`DEFAULT_TIMEZONE`). INSTANTES (createdAt, completedAt) se resuelven en ART; FECHAS FLOTANTES
 * (dueDate, `YYYY-MM-DDT12:00:00Z`) se leen como su Y-M-D UTC. Los días son claves `YYYY-MM-DD`, nunca ms / 24h.
 */

/** Zona del producto: Argentina (ART, UTC-3 sin horario de verano). */
export const DEFAULT_TIMEZONE = 'America/Argentina/Buenos_Aires';

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

/** Partes de calendario de un instante en ART; `month` 1-12, `weekday` 0 (domingo) a 6. */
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

/** Desfase de ART respecto de UTC en ms, evaluado en el instante dado. */
function getOffsetMs(timestamp) {
  const { year, month, day, hour, minute, second } = getZonedParts(timestamp);
  const wholeSecondTimestamp = timestamp - (((timestamp % 1000) + 1000) % 1000);
  return Date.UTC(year, month - 1, day, hour, minute, second) - wholeSecondTimestamp;
}

/** Clave de día `YYYY-MM-DD` de un instante en ART. */
export function toLocalYmd(instant) {
  const { year, month, day } = getZonedParts(instant);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Minutos transcurridos desde la medianoche ART del instante (0-1439). */
export function localMinutesOfDay(instant) {
  const { hour, minute } = getZonedParts(instant);
  return hour * 60 + minute;
}

/** ms UTC de la medianoche de una clave `YYYY-MM-DD`; lanza RangeError si el formato es inválido. */
function ymdToUtcMs(ymd) {
  const match = YMD_PATTERN.exec(ymd);
  if (!match) {
    throw new RangeError(`Invalid YMD: ${ymd}`);
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Suma `days` (puede ser negativo) a una clave `YYYY-MM-DD`. */
export function addDaysToYmd(ymd, days) {
  return new Date(ymdToUtcMs(ymd) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Días de calendario entre dos claves `YYYY-MM-DD`: `a - b` (positivo cuando `a` es posterior). */
export function diffYmdDays(a, b) {
  return Math.round((ymdToUtcMs(a) - ymdToUtcMs(b)) / MS_PER_DAY);
}

/** Instante UTC de una hora de pared ART (`ymd` = `YYYY-MM-DD`, `hourMinute` = `HH:mm`). */
export function zonedTimeToInstant(ymd, hourMinute) {
  const match = HOUR_MINUTE_PATTERN.exec(hourMinute);
  if (!match) {
    throw new RangeError(`Invalid HH:mm: ${hourMinute}`);
  }

  const wallClockAsUtc = ymdToUtcMs(ymd) + (Number(match[1]) * 60 + Number(match[2])) * 60 * 1000;
  return new Date(wallClockAsUtc - getOffsetMs(wallClockAsUtc));
}

/** Ventana [start, end) de un día ART: de la medianoche de `ymd` a la de `ymd + 1`. */
export function getLocalDayRange(ymd) {
  return {
    start: zonedTimeToInstant(ymd, '00:00'),
    end: zonedTimeToInstant(addDaysToYmd(ymd, 1), '00:00'),
  };
}

/** Fecha límite en su forma flotante (mediodía UTC del día recibido); null si falta o es inválida. */
export function toFloatingYmd(dueDate) {
  if (dueDate === undefined || dueDate === null || dueDate === '') return null;

  const ymd = dueDate instanceof Date ? dueDate.toISOString().slice(0, 10) : String(dueDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;

  const floating = new Date(`${ymd}T12:00:00Z`);
  if (Number.isNaN(floating.getTime()) || floating.toISOString().slice(0, 10) !== ymd) return null;

  return floating;
}

/** Ventana UTC [start, end) que contiene la fecha flotante de `ymd` (guardada a las 12:00Z). */
export function getFloatingDayRange(ymd) {
  const startMs = ymdToUtcMs(ymd);
  return { start: new Date(startMs), end: new Date(startMs + MS_PER_DAY) };
}
