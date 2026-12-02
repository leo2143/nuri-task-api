import mongoose from 'mongoose';
import { paginationSchema, validateZod } from './zodHelpers.js';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

export class PaginationDto {
  static schema = paginationSchema;

  /** Límite entre 1 y MAX_LIMIT; ausente o inválido usa DEFAULT_LIMIT. */
  static normalizeLimit(value) {
    const limit = Math.trunc(Number(value));
    if (!Number.isFinite(limit) || limit < 1) return DEFAULT_LIMIT;
    return Math.min(limit, MAX_LIMIT);
  }

  constructor(data) {
    this.cursor = data.cursor || null;
    this.limit = PaginationDto.normalizeLimit(data.limit);
  }

  /**
   * Valida los campos de paginación
   * @returns {{ isValid: boolean, errors: string[] }}
   */
  validate() {
    return validateZod(PaginationDto.schema, { cursor: this.cursor, limit: this.limit });
  }

  /**
   * Procesa los resultados y calcula la metadata de paginación
   * @param {Array} items - Array de resultados (debe incluir limit + 1)
   * @returns {{ results: Array, meta: Object }}
   */
  processPaginationResults(items) {
    const hasMore = items.length > this.limit;
    const results = hasMore ? items.slice(0, this.limit) : items;
    const nextCursor = hasMore && results.length > 0 ? results[results.length - 1]._id.toString() : null;

    return {
      results,
      meta: {
        count: results.length,
        nextCursor,
        hasMore,
        limit: this.limit,
      },
    };
  }

  /**
   * Sort alineado al cursor. ObjectId es cronológico (≈ createdAt) y usa el índice nativo.
   * @param {string} sortOrder - 'asc' | 'desc'
   * @returns {{ _id: 1 | -1 }}
   */
  toMongoSort(sortOrder = 'desc') {
    return { _id: sortOrder === 'asc' ? 1 : -1 };
  }

  /**
   * Aplica condición del cursor al query de MongoDB.
   * El sort del find tiene que ser `{ _id }` con el mismo sortOrder.
   * @param {Object} query - Query de MongoDB existente
   * @param {string} sortOrder - Orden de clasificación ('asc' o 'desc')
   * @returns {Object} Query con cursor agregado
   */
  applyCursorToQuery(query, sortOrder = 'desc') {
    if (this.cursor) {
      const operator = sortOrder === 'asc' ? '$gt' : '$lt';
      query._id = { [operator]: mongoose.Types.ObjectId.createFromHexString(this.cursor) };
    }
    return query;
  }
}
