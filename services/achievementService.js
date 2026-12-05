import Achievement from '../models/achievementModel.js';
import UserAchievement from '../models/userAchievementModel.js';
import {
  ACHIEVEMENT_TYPES,
  buildAchievementCatalog,
  buildDisallowedConditionsMessage,
  getDisallowedConditionKeys,
} from '../models/achievementCatalog.js';
import {
  NotFoundResponseModel,
  ErrorResponseModel,
  BadRequestResponseModel,
  ConflictResponseModel,
} from '../models/responseModel.js';
import { SuccessResponseModel, CreatedResponseModel } from '../models/responseModel.js';
import { CreateAchievementDto, UpdateAchievementDto, AchievementFilterDto } from '../models/dtos/achievements/index.js';
import { ErrorHandler } from './helpers/errorHandler.js';
import { UserAchievementService } from './userAchievementService.js';
import { CloudinaryService } from './cloudinaryService.js';
import mongoose from 'mongoose';

/**
 * Serializa `conditions` en forma canónica para compararlas (sin `sameWindow` equivale a `sameWindow: false`).
 * @param {Object|null|undefined} conditions
 * @returns {string}
 */
function toComparableConditions(conditions) {
  return JSON.stringify({
    timeWindow: conditions?.timeWindow ? { start: conditions.timeWindow.start, end: conditions.timeWindow.end } : null,
    sameWindow: conditions?.sameWindow === true,
    maxDurationHours: conditions?.maxDurationHours ?? null,
  });
}

/**
 * Indica si un cambio de evento o de condiciones invalida el progreso en curso.
 * @param {Object} existing - Logro guardado
 * @param {Object} cleanData - Cambios validados
 * @returns {boolean}
 */
function changesProgressMeaning(existing, cleanData) {
  const triggerChanged = cleanData.triggerEvent !== undefined && cleanData.triggerEvent !== existing.triggerEvent;
  const conditionsChanged =
    cleanData.conditions !== undefined &&
    toComparableConditions(cleanData.conditions) !== toComparableConditions(existing.conditions);
  return triggerChanged || conditionsChanged;
}

// Tope para abrir intentos de transacción desde que empezó el PUT (maxDuration de 60 s)
const TRANSACTION_ATTEMPT_DEADLINE_MS = 40_000;
const TRANSACTION_COMMIT_MAX_TIME_MS = 10_000;

/** La edición agotó su presupuesto de tiempo antes de abrir un intento de transacción. */
class EditBudgetExceededError extends Error {}

/**
 * Servicio para gestionar plantillas globales de logros (solo administradores)
 */
export class AchievementService {
  /**
   * Obtiene todas las plantillas de logros con filtros opcionales
   * @param {Object} [filters={}] - Filtros de búsqueda (type, isActive, search, sortBy, sortOrder)
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>} Respuesta con la lista de
   * plantillas o error
   */
  static async getAllAchievements(filters = {}) {
    try {
      const filterDto = new AchievementFilterDto(filters);
      const validation = filterDto.validate();

      if (!validation.isValid) {
        return new BadRequestResponseModel(validation.errors.join(', '));
      }

      const query = filterDto.toMongoQuery();
      const sort = filterDto.toMongoSort();

      const achievements = await Achievement.find(query)
        .sort(sort)
        .limit(filterDto.limit + 1)
        .lean();

      const { results, meta } = filterDto.processPaginationResults(achievements);

      if (results.length === 0) {
        return new NotFoundResponseModel('No se encontraron plantillas de logros');
      }

      return new SuccessResponseModel(results, 'Plantillas de logros obtenidas correctamente', 200, meta);
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'obtener plantillas de logros');
    }
  }

  /**
   * Obtiene el catálogo de eventos disparadores y las condiciones permitidas por cada uno
   * @returns {SuccessResponseModel} Respuesta con `{ triggers: [{ triggerEvent, allowedConditions }], types }`
   */
  static getAchievementCatalog() {
    return new SuccessResponseModel(buildAchievementCatalog(), 'Catálogo de logros obtenido correctamente');
  }

  /**
   * Cuenta los usuarios con progreso sin completar en un logro
   * @param {string} achievementId - ID del logro
   * @returns {Promise<SuccessResponseModel|BadRequestResponseModel|NotFoundResponseModel|ErrorResponseModel>}
   *   Respuesta con `{ inProgressCount }`
   */
  static async getInProgressCount(achievementId) {
    try {
      if (!mongoose.isValidObjectId(achievementId)) {
        return new BadRequestResponseModel('El id del logro no es válido');
      }

      const achievement = await Achievement.findById(achievementId).select('conditions').lean();
      if (!achievement) {
        return new NotFoundResponseModel('Plantilla de logro no encontrada');
      }

      const inProgressCount = await UserAchievementService.countInProgress(achievement);

      return new SuccessResponseModel({ inProgressCount }, 'Usuarios con progreso en curso obtenidos correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'contar usuarios con progreso en curso');
    }
  }

  /**
   * Obtiene una plantilla de logro por ID
   * @param {string} achievementId - ID del logro
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>} Respuesta con la plantilla o
   * error
   */
  static async getAchievementById(achievementId) {
    try {
      const achievement = await Achievement.findById(achievementId);
      if (!achievement) {
        return new NotFoundResponseModel('Plantilla de logro no encontrada');
      }
      return new SuccessResponseModel(achievement, 'Plantilla de logro obtenida correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'obtener plantilla de logro');
    }
  }

  /**
   * Crea una nueva plantilla de logro (solo administradores)
   * @param {Object} achievementData - Datos del logro
   * @param {string} achievementData.title - Título del logro
   * @param {string} achievementData.description - Descripción del logro
   * @param {number} achievementData.targetCount - Cantidad objetivo
   * @param {string} achievementData.type - Tipo de logro
   * @param {string} achievementData.reward - Recompensa del logro
   * @returns {Promise<CreatedResponseModel|ErrorResponseModel>} Respuesta con la plantilla creada o error
   */
  static async createAchievement(achievementData) {
    try {
      const createDto = new CreateAchievementDto(achievementData);
      const validation = createDto.validate();

      if (!validation.isValid) {
        return new BadRequestResponseModel(validation.errors.join(', '));
      }

      const cleanData = createDto.toPlainObject();
      const achievement = new Achievement(cleanData);
      const savedAchievement = await achievement.save();
      return new CreatedResponseModel(savedAchievement, 'Plantilla de logro creada correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'crear plantilla de logro');
    }
  }

  /**
   * Actualiza una plantilla de logro existente (solo administradores)
   * @param {string} achievementId - ID del logro
   * @param {Object} updateData - Datos a actualizar
   * @returns {Promise<SuccessResponseModel|BadRequestResponseModel|NotFoundResponseModel|ConflictResponseModel|ErrorResponseModel>}
   *   Respuesta con la plantilla actualizada y `meta.pendingCompletions` (0 si no hubo cambio de objetivo; null si no se
   *   pudo contar), o error.
   *   409 si otra edición modificó el logro mientras tanto
   */
  static async updateAchievement(achievementId, updateData) {
    const startedAt = Date.now();
    try {
      const updateDto = new UpdateAchievementDto(updateData);
      const validation = updateDto.validate();

      if (!validation.isValid) {
        return new BadRequestResponseModel(validation.errors.join(', '));
      }

      if (!mongoose.isValidObjectId(achievementId)) {
        return new BadRequestResponseModel('El id del logro no es válido');
      }

      const existing = await Achievement.findById(achievementId).lean();
      if (!existing) {
        return new NotFoundResponseModel('Plantilla de logro no encontrada');
      }

      const cleanData = updateDto.toPlainObject();

      // Las condiciones deben ser válidas para el evento resultante
      const resultingTrigger = cleanData.triggerEvent ?? existing.triggerEvent;
      const resultingConditions = cleanData.conditions ?? existing.conditions;
      const disallowedKeys = getDisallowedConditionKeys(resultingTrigger, resultingConditions);
      if (disallowedKeys.length > 0) {
        return new BadRequestResponseModel(buildDisallowedConditionsMessage(resultingTrigger, disallowedKeys));
      }

      // Si cambia el significado del progreso, guardado y reinicio van en UNA transacción; si no, un único guardado con
      // guarda optimista
      const outcome = await this.#saveAndResetProgress(achievementId, existing, cleanData, startedAt);
      if (outcome.conflict) {
        return outcome.stillExists
          ? new ConflictResponseModel('El logro fue modificado por otra edición. Recargalo y volvé a intentar.')
          : new NotFoundResponseModel('Plantilla de logro no encontrada');
      }
      const { achievement } = outcome;

      if (existing.imageUrl && existing.imageUrl !== achievement.imageUrl) {
        await CloudinaryService.deleteUnusedImage(existing.imageUrl);
      }

      const pendingCompletions = await this.#completeIfTargetChanged(existing, cleanData, startedAt);

      return new SuccessResponseModel(achievement, 'Plantilla de logro actualizada correctamente', 200, {
        pendingCompletions,
      });
    } catch (error) {
      if (error instanceof EditBudgetExceededError) return new ErrorResponseModel(error.message, 503);
      return ErrorHandler.handleDatabaseError(error, 'actualizar plantilla de logro');
    }
  }

  /**
   * Guarda la definición y aplica la política de edición sobre el progreso de los usuarios.
   * Un logro completado nunca se revoca; si cambian el evento o las condiciones el progreso en curso se reinicia (en
   * una transacción: ambos o ninguno).
   * Guarda optimista sobre `updatedAt`.
   * La transacción no abre intentos pasados 40 s desde `startedAt` (maxDuration de 60 s).
   * @param {string} achievementId - ID del logro
   * @param {Object} existing - Logro antes del cambio
   * @param {Object} cleanData - Cambios validados
   * @param {number} startedAt - Instante (ms) en que empezó el PUT, para acotar la transacción
   * @returns {Promise<{conflict: false, achievement: Object}|{conflict: true, stillExists: boolean}>}
   */
  static async #saveAndResetProgress(achievementId, existing, cleanData, startedAt) {
    if (!changesProgressMeaning(existing, cleanData)) {
      return this.#saveGuardedDefinition(achievementId, existing, cleanData);
    }

    const session = await mongoose.startSession();
    try {
      let outcome;
      // withTransaction puede repetir el callback: el resultado se recalcula en cada intento
      await session.withTransaction(
        async () => {
          if (Date.now() - startedAt > TRANSACTION_ATTEMPT_DEADLINE_MS) {
            throw new EditBudgetExceededError('La edición del logro superó el tiempo disponible. Volvé a intentar.');
          }

          outcome = await this.#saveGuardedDefinition(achievementId, existing, cleanData, session);
          if (outcome.conflict) return;

          await UserAchievement.updateMany(
            { achievement: existing._id, status: { $ne: 'completed' } },
            { $set: { currentCount: 0, status: 'locked', window: null } },
            { session }
          );
        },
        { maxCommitTimeMS: TRANSACTION_COMMIT_MAX_TIME_MS }
      );
      return outcome;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Guarda la definición con la guarda optimista sobre `updatedAt` (con o sin sesión de transacción). Si la guarda no
   * coincide no escribe nada y distingue "modificado por otra edición" de "ya no existe".
   * @param {string} achievementId - ID del logro
   * @param {Object} existing - Logro antes del cambio
   * @param {Object} cleanData - Cambios validados
   * @param {import('mongoose').ClientSession} [session] - Sesión de la transacción, si hay una
   * @returns {Promise<{conflict: false, achievement: Object}|{conflict: true, stillExists: boolean}>}
   */
  static async #saveGuardedDefinition(achievementId, existing, cleanData, session) {
    const versionGuard = existing.updatedAt ? { updatedAt: existing.updatedAt } : { updatedAt: { $exists: false } };
    const sessionOptions = session ? { session } : {};

    const achievement = await Achievement.findOneAndUpdate(
      { _id: achievementId, ...versionGuard },
      { $set: cleanData },
      { new: true, runValidators: true, ...sessionOptions }
    );
    if (achievement) return { conflict: false, achievement };

    const stillExists = await Achievement.exists({ _id: achievementId }).session(session ?? null);
    return { conflict: true, stillExists: Boolean(stillExists) };
  }

  /**
   * Si solo cambió el targetCount, completa a quien ya alcanzó el nuevo objetivo.
   * @param {Object} existing - Logro antes del cambio
   * @param {Object} cleanData - Cambios aplicados
   * @param {number} startedAt - Instante (ms) en que empezó el PUT, para el presupuesto de tiempo
   * @returns {Promise<number|null>} Filas que quedaron pendientes de completar (null si no se pudo contar)
   */
  static async #completeIfTargetChanged(existing, cleanData, startedAt) {
    const targetChanged = cleanData.targetCount !== undefined && cleanData.targetCount !== existing.targetCount;
    if (changesProgressMeaning(existing, cleanData) || !targetChanged) return 0;

    const { pendingCompletions } = await UserAchievementService.completeReachedTarget(existing._id, startedAt);
    return pendingCompletions;
  }

  /**
   * Elimina una plantilla de logro (solo administradores)
   * @param {string} achievementId - ID del logro
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>} Respuesta con confirmación de
   * eliminación o error
   */
  static async deleteAchievement(achievementId) {
    try {
      const achievement = await Achievement.findByIdAndDelete(achievementId);

      if (!achievement) {
        return new NotFoundResponseModel('Plantilla de logro no encontrada');
      }

      if (achievement.imageUrl) {
        await CloudinaryService.deleteUnusedImage(achievement.imageUrl);
      }

      return new SuccessResponseModel(achievement, 'Plantilla de logro eliminada correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'eliminar plantilla de logro');
    }
  }

  /**
   * Obtiene plantillas de logros por tipo
   * @param {string} type - Tipo de logro (task/goal/metric/streak)
   * @param {Object} pagination - Opciones de paginación
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>} Respuesta con las plantillas
   * filtradas o error
   */
  static async getAchievementsByType(type, pagination = {}) {
    try {
      if (!ACHIEVEMENT_TYPES.includes(type)) {
        return new BadRequestResponseModel(`El tipo debe ser uno de: ${ACHIEVEMENT_TYPES.join(', ')}`);
      }

      const paginationDto = new AchievementFilterDto(pagination);
      const query = { type, isActive: true };
      paginationDto.applyCursorToQuery(query);

      const achievements = await Achievement.find(query)
        .sort(paginationDto.toMongoSort())
        .limit(paginationDto.limit + 1)
        .lean();

      const { results, meta } = paginationDto.processPaginationResults(achievements);

      if (results.length === 0) {
        return new NotFoundResponseModel(`No se encontraron plantillas de logros de tipo ${type}`);
      }

      return new SuccessResponseModel(
        results,
        `Plantillas de logros de tipo ${type} obtenidas correctamente`,
        200,
        meta
      );
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'obtener plantillas de logros por tipo');
    }
  }

  /**
   * Obtiene estadísticas de plantillas de logros
   * @returns {Promise<SuccessResponseModel|ErrorResponseModel>} Respuesta con estadísticas o error
   */
  static async getAchievementStats() {
    try {
      const total = await Achievement.countDocuments();
      const active = await Achievement.countDocuments({ isActive: true });
      const inactive = await Achievement.countDocuments({ isActive: false });

      const byType = await Achievement.aggregate([
        {
          $group: {
            _id: '$type',
            count: { $sum: 1 },
          },
        },
      ]);

      const stats = {
        total,
        active,
        inactive,
        byType: byType.reduce((acc, item) => {
          acc[item._id] = item.count;
          return acc;
        }, {}),
      };

      return new SuccessResponseModel(stats, 'Estadísticas de plantillas de logros obtenidas correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'obtener estadísticas de plantillas de logros');
    }
  }
}
