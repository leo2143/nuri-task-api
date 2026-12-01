import UserAchievement from '../models/userAchievementModel.js';
import Achievement from '../models/achievementModel.js';
import User from '../models/userModel.js';
import { NotFoundResponseModel } from '../models/responseModel.js';
import { SuccessResponseModel } from '../models/responseModel.js';
import { PaginationDto } from '../models/dtos/paginationDto.js';
import { ErrorHandler } from './helpers/errorHandler.js';
import { persistAndNotify } from './helpers/persistAndNotify.js';
import { evaluateAchievementConditions, conditionsNeedTimezone, getCurrentWindowKey } from './achievementConditions.js';
import {
  buildAbsoluteProgressPipeline,
  buildIncrementProgressPipeline,
  buildWindowProgressPipeline,
} from './helpers/achievementProgressPipeline.js';
import { resolveTimeZone } from './helpers/dateTime.js';
import {
  PREMIUM_ACCESS_USER_SELECT,
  hasPremiumAccess,
  partitionByPremiumVisibility,
  toLockedAchievementView,
} from './helpers/premiumAccess.js';
import mongoose from 'mongoose';
import chalk from 'chalk';

const POPULATE_USER_FIELDS = 'name email';
// Tandas con presupuesto de tiempo al completar usuarios tras bajar un objetivo (maxDuration de 60 s)
const COMPLETION_BATCH_SIZE = 200;
const COMPLETION_TIME_BUDGET_MS = 40_000;
const COMPLETION_CONCURRENCY = 10;
// Pasado este lease un resumen reclamado y no confirmado se puede reclamar de nuevo
const PREMIUM_SUMMARY_LEASE_MS = 2 * 60 * 1000;
const DEFAULT_PROGRESS = {
  currentCount: 0,
  status: 'locked',
  unlockedAt: null,
  completedAt: null,
};

/**
 * Corre `task` sobre cada elemento con a lo sumo `limit` ejecuciones en paralelo.
 * @template T, R
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T) => Promise<R>} task
 * @returns {Promise<R[]>} Resultados en el mismo orden que `items`
 */
async function mapWithConcurrency(items, limit, task) {
  const results = [];
  for (let start = 0; start < items.length; start += limit) {
    results.push(...(await Promise.all(items.slice(start, start + limit).map(task))));
  }
  return results;
}

/**
 * Servicio para gestionar el progreso del usuario en logros
 */
export class UserAchievementService {
  /**
   * Obtiene todos los logros con el progreso del usuario.
   * Un usuario sin acceso Premium recibe los logros premium bloqueados (`isAccessible: false`) y sin descripción ni
   * reglas.
   * @param {string} userId - ID del usuario
   * @param {Object} pagination - Opciones de paginación
   * @returns {Promise<SuccessResponseModel|ErrorResponseModel>} Respuesta con los logros y el progreso del usuario
   */
  static async getAllAchievementsWithProgress(userId, pagination = {}) {
    try {
      const paginationDto = new PaginationDto({
        ...pagination,
        limit: pagination.limit || 100,
      });

      const user = await User.findById(userId).select(PREMIUM_ACCESS_USER_SELECT).lean();
      const isPremium = hasPremiumAccess(user);

      const query = { isActive: true };
      paginationDto.applyCursorToQuery(query);

      const achievements = await Achievement.find(query)
        .sort(paginationDto.toMongoSort())
        .limit(paginationDto.limit + 1)
        .lean();

      const { results: paginatedAchievements, meta } = paginationDto.processPaginationResults(achievements);

      const accessibleAchievementIds = paginatedAchievements
        .filter(achievement => isPremium || achievement.tier === 'basic')
        .map(achievement => achievement._id);

      const userProgressRecords = await UserAchievement.find({
        user: userId,
        achievement: { $in: accessibleAchievementIds },
      }).lean();

      const userProgressByAchievementId = new Map(
        userProgressRecords.map(progressRecord => [progressRecord.achievement.toString(), progressRecord])
      );

      const achievementsWithProgress = paginatedAchievements.map(achievement => {
        const isAccessible = isPremium || achievement.tier === 'basic';
        return {
          ...(isAccessible ? achievement : toLockedAchievementView(achievement)),
          isAccessible,
          userProgress: isAccessible
            ? userProgressByAchievementId.get(achievement._id.toString()) || DEFAULT_PROGRESS
            : DEFAULT_PROGRESS,
        };
      });

      return new SuccessResponseModel(achievementsWithProgress, 'Logros obtenidos correctamente', 200, meta);
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'obtener logros con progreso');
    }
  }

  /**
   * Obtiene el progreso del usuario en un logro específico.
   * Un usuario sin acceso Premium ve un logro premium con el progreso por defecto y sin descripción ni reglas.
   * @param {string} userId - ID del usuario
   * @param {string} achievementId - ID del logro
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>} Respuesta con el progreso del
   * usuario
   * Incluye populate de userId (User) y achievementId (Achievement)
   */
  static async getUserAchievementProgress(userId, achievementId) {
    try {
      const achievementData = await Achievement.findById(achievementId);
      if (!achievementData) {
        return new NotFoundResponseModel('Logro no encontrado');
      }

      if (achievementData.tier === 'premium') {
        const user = await User.findById(userId).select(PREMIUM_ACCESS_USER_SELECT).lean();
        if (!hasPremiumAccess(user)) {
          return new SuccessResponseModel(
            { achievement: toLockedAchievementView(achievementData.toObject()), ...DEFAULT_PROGRESS },
            'Progreso de logro obtenido correctamente'
          );
        }
      }

      const userAchievement = await UserAchievement.findOne({ user: userId, achievement: achievementId })
        .populate('user', POPULATE_USER_FIELDS)
        .populate('achievement');

      if (!userAchievement) {
        return new SuccessResponseModel(
          {
            achievement: achievementData,
            ...DEFAULT_PROGRESS,
          },
          'Progreso de logro obtenido correctamente'
        );
      }

      return new SuccessResponseModel(userAchievement, 'Progreso de logro obtenido correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'obtener progreso de logro');
    }
  }

  /**
   * Obtiene estadísticas de logros del usuario.
   * Un usuario sin acceso Premium cuenta solo los logros básicos activos; `premiumLocked` es la cantidad de logros
   * premium activos.
   * Los logros inactivos no cuentan.
   * @param {string} userId - ID del usuario
   * @returns {Promise<SuccessResponseModel|ErrorResponseModel>}
   */
  static async getUserStats(userId) {
    try {
      const user = await User.findById(userId).select(PREMIUM_ACCESS_USER_SELECT).lean();
      const activeAchievements = await Achievement.find({ isActive: true }).select('_id tier').lean();
      const { visibleAchievements, premiumLocked } = partitionByPremiumVisibility(
        activeAchievements,
        hasPremiumAccess(user)
      );

      const totalAchievements = visibleAchievements.length;
      const userProgress =
        totalAchievements === 0
          ? []
          : await UserAchievement.find({
              user: userId,
              achievement: { $in: visibleAchievements.map(achievement => achievement._id) },
            })
              .select('status')
              .lean();

      const statusCounts = userProgress.reduce(
        (acc, progress) => {
          acc[progress.status] = (acc[progress.status] || 0) + 1;
          return acc;
        },
        { locked: 0, unlocked: 0, completed: 0 }
      );

      const notStarted = totalAchievements - userProgress.length;

      const stats = {
        total: totalAchievements,
        notStarted,
        locked: statusCounts.locked,
        unlocked: statusCounts.unlocked,
        completed: statusCounts.completed,
        premiumLocked,
        completionRate: totalAchievements > 0 ? ((statusCounts.completed / totalAchievements) * 100).toFixed(2) : 0,
      };

      return new SuccessResponseModel(stats, 'Estadísticas de logros obtenidas correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'obtener estadísticas de logros');
    }
  }

  /**
   * Resetea el progreso del usuario en un logro (solo administradores)
   * @param {string} userId - ID del usuario
   * @param {string} achievementId - ID del logro
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>} Respuesta con la confirmación de
   * eliminación
   */
  static async resetProgress(userId, achievementId) {
    try {
      const userAchievement = await UserAchievement.findOneAndDelete({ user: userId, achievement: achievementId });

      if (!userAchievement) {
        return new NotFoundResponseModel('No se encontró progreso para este logro');
      }

      return new SuccessResponseModel(userAchievement, 'Progreso reseteado correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'resetear progreso');
    }
  }

  /**
   * Procesa un evento de usuario y actualiza el progreso en todos los logros que lo escuchan.
   * Los errores aquí nunca rompen el flujo principal.
   * @param {string} triggerEvent - Evento disparado ('task:completed', 'goal:completed', 'task:goal-changed',
   * 'streak:updated')
   * @param {string} userId - ID del usuario que disparó el evento
   * @param {number|null} value - Solo para 'streak:updated': valor absoluto del streak actual
   * @param {Object} [context] - Datos del evento
   * @param {Date} [context.occurredAt] - Instante real del evento; si falta se usa el momento actual
   * @param {Date} [context.startedAt] - Inicio del ciclo medido (`createdAt` de la meta), para `maxDurationHours`
   * @param {string} [context.timezone] - Zona del usuario
   * @returns {Promise<{notifiedAchievement: boolean, achievementsUnlocked: Array<{id: string, title: string,
   * description: string}>}>}
   *   Si este evento desbloqueó y notificó un logro, y cuáles se completaron en esta llamada
   */
  static async processEvent(triggerEvent, userId, value = null, context = {}) {
    try {
      const shouldSetAbsoluteValue = triggerEvent === 'streak:updated';

      const matchingAchievements = await Achievement.find({ triggerEvent, isActive: true }).lean();
      if (!matchingAchievements.length) return { notifiedAchievement: false, achievementsUnlocked: [] };

      const evaluationContext = {
        occurredAt: context.occurredAt ?? new Date(),
        startedAt: context.startedAt ?? null,
        timezone: await this._resolveEventTimezone(userId, context.timezone, matchingAchievements),
      };

      const eligibleAchievements = [];
      const progressUpdateOps = [];
      for (const achievement of matchingAchievements) {
        const { passes, windowKey } = evaluateAchievementConditions(achievement.conditions, evaluationContext);
        if (!passes) continue;

        eligibleAchievements.push(achievement);
        progressUpdateOps.push({
          updateOne: {
            filter: { user: new mongoose.Types.ObjectId(userId), achievement: achievement._id },
            update: this._buildProgressPipeline({ achievement, shouldSetAbsoluteValue, value, windowKey }),
            upsert: true,
          },
        });
      }
      if (!progressUpdateOps.length) return { notifiedAchievement: false, achievementsUnlocked: [] };

      await UserAchievement.collection.bulkWrite(progressUpdateOps, { ordered: false });

      return await this._checkAndCompleteAchievements(userId, eligibleAchievements);
    } catch (error) {
      console.error(
        chalk.red('[side-effect] Error al procesar evento de logros (el request no falla; retry en 017):'),
        error
      );
      return { notifiedAchievement: false, achievementsUnlocked: [] };
    }
  }

  /**
   * Zona con la que se evalúan las condiciones.
   * @private
   * @param {string} userId
   * @param {string|undefined} contextTimezone
   * @param {Array} achievements - Logros que escuchan el evento
   * @returns {Promise<string>}
   */
  static async _resolveEventTimezone(userId, contextTimezone, achievements) {
    if (contextTimezone) return resolveTimeZone(contextTimezone);
    if (!achievements.some(achievement => conditionsNeedTimezone(achievement.conditions))) {
      return resolveTimeZone(null);
    }

    const user = await User.findById(userId).select('timezone').lean();
    return resolveTimeZone(user?.timezone);
  }

  /**
   * Pipeline de escritura del progreso según cómo cuenta el logro.
   * @private
   * @param {Object} params
   * @param {Object} params.achievement
   * @param {boolean} params.shouldSetAbsoluteValue
   * @param {number|null} params.value
   * @param {string|null} params.windowKey
   * @returns {Object[]}
   */
  static _buildProgressPipeline({ achievement, shouldSetAbsoluteValue, value, windowKey }) {
    if (shouldSetAbsoluteValue) return buildAbsoluteProgressPipeline(value);
    if (windowKey && achievement.targetCount > 1) return buildWindowProgressPipeline(windowKey);
    return buildIncrementProgressPipeline();
  }

  /**
   * Completa los logros que alcanzaron su targetCount; un logro completado nunca se revierte.
   * @private
   * @param {string} userId
   * @param {Array} achievements - Logros evaluados (con _id y targetCount)
   * @returns {Promise<{notifiedAchievement: boolean, achievementsUnlocked: Array<{id: string, title: string,
   * description: string}>}>}
   */
  static async _checkAndCompleteAchievements(userId, achievements) {
    const achievementById = new Map(achievements.map(achievement => [achievement._id.toString(), achievement]));

    const pendingRows = await UserAchievement.find({
      user: userId,
      achievement: { $in: achievements.map(achievement => achievement._id) },
      status: { $ne: 'completed' },
    }).lean();

    const reachedRows = pendingRows.filter(
      row => row.currentCount >= (achievementById.get(row.achievement.toString())?.targetCount ?? Infinity)
    );

    return this._completeRows(reachedRows, achievementById);
  }

  /**
   * Reclama (completa) filas de forma condicional por fila: si dos llamados compiten solo uno la reclama.
   * Carrera aceptada: un objetivo subido en el medio no se revalida (completar es irreversible). Una finalización
   * silenciosa no escribe `notifiedAt`.
   * @private
   * @param {Array} rows - Filas de UserAchievement que alcanzaron el objetivo
   * @param {Map<string, Object>} achievementById - Logros por id (string)
   * @returns {Promise<Array<{userId: string, achievement: Object, isSilent: boolean}>>} Solo las filas que ESTE llamado
   * reclamó
   */
  static async _claimRows(rows, achievementById) {
    const now = new Date();
    const freeOwnerIds = await this._findFreeOwnerIdsOfPremiumRows(rows, achievementById);

    const claims = await mapWithConcurrency(rows, COMPLETION_CONCURRENCY, async row => {
      const achievement = achievementById.get(row.achievement.toString());
      if (!achievement) return null;

      const isSilent = achievement.tier === 'premium' && freeOwnerIds.has(row.user.toString());

      // El reclamo revalida que el progreso no se reinició (un PUT concurrente pudo hacerlo)
      const claimFilter = {
        _id: row._id,
        status: { $ne: 'completed' },
        currentCount: { $gte: achievement.targetCount },
      };
      if (achievement.conditions?.sameWindow === true) claimFilter['window.key'] = row.window?.key ?? null;

      const claimedRow = await UserAchievement.findOneAndUpdate(claimFilter, {
        $set: {
          status: 'completed',
          completedAt: now,
          unlockedAt: row.unlockedAt || now,
          notifiedAt: isSilent ? null : now,
        },
      });
      return claimedRow ? { userId: row.user.toString(), achievement, isSilent } : null;
    });

    return claims.filter(Boolean);
  }

  /**
   * De las filas que completan un logro premium, los dueños sin acceso Premium.
   * Carrera aceptada: si el usuario pasa a Premium en el medio, la fila queda silenciosa hasta el próximo resumen.
   * @private
   * @param {Array} rows - Filas de UserAchievement a reclamar
   * @param {Map<string, Object>} achievementById - Logros por id (string)
   * @returns {Promise<Set<string>>} Ids (string) de usuarios free
   */
  static async _findFreeOwnerIdsOfPremiumRows(rows, achievementById) {
    const premiumRowOwnerIds = [
      ...new Set(
        rows
          .filter(row => achievementById.get(row.achievement.toString())?.tier === 'premium')
          .map(row => row.user.toString())
      ),
    ];
    if (premiumRowOwnerIds.length === 0) return new Set();

    const owners = await User.find({ _id: { $in: premiumRowOwnerIds } })
      .select(PREMIUM_ACCESS_USER_SELECT)
      .lean();
    const premiumOwnerIds = new Set(owners.filter(hasPremiumAccess).map(owner => owner._id.toString()));
    return new Set(premiumRowOwnerIds.filter(ownerId => !premiumOwnerIds.has(ownerId)));
  }

  /**
   * Notifica los logros recién reclamados con concurrencia acotada; las finalizaciones silenciosas no se notifican.
   * @private
   * @param {Array<{userId: string, achievement: Object, isSilent: boolean}>} claims
   * @returns {Promise<void>}
   */
  static async _notifyClaimedAchievements(claims) {
    const audibleClaims = claims.filter(({ isSilent }) => !isSilent);
    await mapWithConcurrency(audibleClaims, COMPLETION_CONCURRENCY, async ({ userId, achievement }) => {
      try {
        await persistAndNotify({
          userId,
          title: '¡Nuevo logro desbloqueado!',
          body: achievement.title,
          url: '/achievements',
          type: 'achievement_completed',
          icon: '/notifications/crown.svg',
        });
      } catch (error) {
        console.error(chalk.yellow('[side-effect] Error al notificar logro desbloqueado:'), error);
      }
    });
  }

  /**
   * Completa filas de progreso y notifica solo las que ESTE llamado reclamó y no son silenciosas.
   * @private
   * @param {Array} rows - Filas de UserAchievement que alcanzaron el objetivo
   * @param {Map<string, Object>} achievementById - Logros por id (string)
   * @returns {Promise<{notifiedAchievement: boolean, achievementsUnlocked: Array<{id: string, title: string,
   * description: string}>}>}
   */
  static async _completeRows(rows, achievementById) {
    const claims = await this._claimRows(rows, achievementById);
    await this._notifyClaimedAchievements(claims);

    const audibleClaims = claims.filter(({ isSilent }) => !isSilent);
    return {
      notifiedAchievement: audibleClaims.length > 0,
      achievementsUnlocked: audibleClaims.map(({ achievement }) => ({
        id: achievement._id.toString(),
        title: achievement.title,
        description: achievement.description ?? '',
      })),
    };
  }

  /**
   * Avisa con UN solo resumen los logros premium completados en silencio mientras el usuario no era Premium. Nunca
   * lanza.
   * Exactamente una vez: claim con lease (`notifyBatchId`/`notifyClaimedAt`), notificación y confirmación con
   * `notifiedAt`; si falla se libera el lote.
   * Duplicado posible solo si la función muere entre notificar y confirmar (aceptado).
   * @param {string} userId
   * @returns {Promise<{notifiedCount: number}>} Cantidad de logros incluidos en el resumen enviado (0 si no hubo)
   */
  static async notifyEarnedPremiumAchievements(userId) {
    try {
      const premiumAchievements = await Achievement.find({ tier: 'premium', isActive: true }).select('_id').lean();
      if (premiumAchievements.length === 0) return { notifiedCount: 0 };

      const now = new Date();
      const batchId = new mongoose.Types.ObjectId();
      await UserAchievement.updateMany(
        {
          user: userId,
          achievement: { $in: premiumAchievements.map(achievement => achievement._id) },
          status: 'completed',
          notifiedAt: null,
          $or: [
            { notifyClaimedAt: null },
            { notifyClaimedAt: { $lt: new Date(now.getTime() - PREMIUM_SUMMARY_LEASE_MS) } },
          ],
        },
        { $set: { notifyBatchId: batchId, notifyClaimedAt: now } }
      );

      const claimedCount = await UserAchievement.countDocuments({ notifyBatchId: batchId });
      if (claimedCount === 0) return { notifiedCount: 0 };

      try {
        await persistAndNotify({
          userId,
          title: 'Tenés logros esperándote',
          body:
            claimedCount === 1
              ? 'Con lo que venías haciendo ya ganaste 1 logro Premium. Entrá a Logros para verlo.'
              : `Con lo que venías haciendo ya ganaste ${claimedCount} logros Premium. Entrá a Logros para verlos.`,
          url: '/achievements',
          type: 'achievements_premium_summary',
          icon: '/notifications/crown.svg',
        });
      } catch (error) {
        await UserAchievement.updateMany(
          { notifyBatchId: batchId, notifiedAt: null },
          { $unset: { notifyBatchId: '', notifyClaimedAt: '' } }
        );
        throw error;
      }

      await UserAchievement.updateMany({ notifyBatchId: batchId }, { $set: { notifiedAt: new Date() } });
      return { notifiedCount: claimedCount };
    } catch (error) {
      console.error(chalk.yellow('[side-effect] Error al enviar el resumen de logros Premium:'), error);
      return { notifiedCount: 0 };
    }
  }

  /**
   * Claves de la franja vigente "ahora" para las zonas que existen entre los usuarios.
   * @private
   * @param {Object} conditions - Condiciones de un logro con `sameWindow`
   * @param {Date} now
   * @returns {Promise<string[]>}
   */
  static async _findCurrentWindowKeys(conditions, now) {
    const storedTimezones = await User.distinct('timezone');
    const timezones = new Set([...storedTimezones, null].map(timezone => resolveTimeZone(timezone)));
    return [...new Set([...timezones].map(timezone => getCurrentWindowKey(conditions, timezone, now)))];
  }

  /**
   * Se queda con las filas cuya franja guardada es la vigente según la zona de SU usuario.
   * @private
   * @param {Array} rows - Filas de un logro con `sameWindow`
   * @param {Object} conditions
   * @param {Date} now
   * @returns {Promise<Array>}
   */
  static async _keepRowsInCurrentWindow(rows, conditions, now) {
    const owners = await User.find({ _id: { $in: rows.map(row => row.user) } })
      .select('timezone')
      .lean();
    const timezoneByUserId = new Map(owners.map(owner => [owner._id.toString(), owner.timezone]));

    return rows.filter(
      row =>
        row.window?.key ===
        getCurrentWindowKey(conditions, resolveTimeZone(timezoneByUserId.get(row.user.toString())), now)
    );
  }

  /**
   * Cuenta las filas con progreso sin completar de un logro.
   * Con `sameWindow` solo cuentan las filas cuya franja es la vigente de su usuario.
   * @param {Object} achievement - Logro (con `_id` y `conditions`)
   * @returns {Promise<number>}
   */
  static async countInProgress(achievement) {
    const inProgressFilter = { achievement: achievement._id, status: { $ne: 'completed' }, currentCount: { $gt: 0 } };
    if (achievement.conditions?.sameWindow !== true) return UserAchievement.countDocuments(inProgressFilter);

    const now = new Date();
    const candidateKeys = await this._findCurrentWindowKeys(achievement.conditions, now);
    const rowGroups = await UserAchievement.aggregate([
      { $match: { ...inProgressFilter, 'window.key': { $in: candidateKeys } } },
      {
        $lookup: {
          from: User.collection.name,
          let: { userId: '$user' },
          pipeline: [{ $match: { $expr: { $eq: ['$_id', '$$userId'] } } }, { $project: { timezone: 1 } }],
          as: 'owner',
        },
      },
      {
        $group: {
          _id: { windowKey: '$window.key', timezone: { $arrayElemAt: ['$owner.timezone', 0] } },
          count: { $sum: 1 },
        },
      },
    ]);

    return rowGroups.reduce((total, { _id: group, count }) => {
      const currentKey = getCurrentWindowKey(achievement.conditions, resolveTimeZone(group.timezone), now);
      return group.windowKey === currentKey ? total + count : total;
    }, 0);
  }

  /**
   * Tras bajar el `targetCount` de un logro, completa las filas en curso que ya alcanzaron el nuevo objetivo. Un logro
   * inactivo no completa a nadie.
   * Corre por tandas con presupuesto de tiempo; las filas pendientes se completan con el próximo evento del usuario.
   * Un fallo se registra y no deshace el cambio ya guardado.
   * @param {string} achievementId
   * @param {number} [startedAt] - Instante (ms) en que empezó el PUT; el presupuesto de tiempo corre desde ahí
   * @returns {Promise<{completedUsers: number, pendingCompletions: number|null}>} Usuarios completados en esta
   *   llamada y filas que quedaron pendientes (`null` si un fallo impidió contarlas)
   */
  static async completeReachedTarget(achievementId, startedAt = Date.now()) {
    let completedUsers = 0;
    try {
      const achievement = await Achievement.findOne({ _id: achievementId, isActive: true }).lean();
      if (!achievement) return { completedUsers: 0, pendingCompletions: 0 };

      const now = new Date();
      const isSameWindow = achievement.conditions?.sameWindow === true;
      const reachedFilter = {
        achievement: achievement._id,
        status: { $ne: 'completed' },
        currentCount: { $gte: achievement.targetCount },
        ...(isSameWindow && { 'window.key': { $in: await this._findCurrentWindowKeys(achievement.conditions, now) } }),
      };
      const achievementById = new Map([[achievement._id.toString(), achievement]]);
      const deadline = startedAt + COMPLETION_TIME_BUDGET_MS;

      // Se avanza por _id; las filas que no se completan no se reintentan
      // Presupuesto por ronda: cada ronda reclama y notifica sus filas antes de la siguiente
      let lastVisitedId = null;
      let budgetExhausted = false;
      while (!budgetExhausted) {
        if (Date.now() >= deadline) break;
        const batchFilter = lastVisitedId ? { ...reachedFilter, _id: { $gt: lastVisitedId } } : reachedFilter;
        const batchRows = await UserAchievement.find(batchFilter).sort({ _id: 1 }).limit(COMPLETION_BATCH_SIZE).lean();
        if (batchRows.length === 0) break;

        const reachedRows = isSameWindow
          ? await this._keepRowsInCurrentWindow(batchRows, achievement.conditions, now)
          : batchRows;
        for (let start = 0; start < reachedRows.length; start += COMPLETION_CONCURRENCY) {
          if (Date.now() >= deadline) {
            budgetExhausted = true;
            break;
          }
          const claims = await this._claimRows(
            reachedRows.slice(start, start + COMPLETION_CONCURRENCY),
            achievementById
          );
          await this._notifyClaimedAchievements(claims);
          completedUsers += claims.length;
        }

        // Una tanda cortada a la mitad no avanza el cursor
        if (!budgetExhausted) lastVisitedId = batchRows[batchRows.length - 1]._id;
      }

      const unvisitedFilter = lastVisitedId ? { ...reachedFilter, _id: { $gt: lastVisitedId } } : reachedFilter;
      return { completedUsers, pendingCompletions: await UserAchievement.countDocuments(unvisitedFilter) };
    } catch (error) {
      console.error(
        chalk.yellow('[side-effect] Error al completar logros que ya alcanzaron el nuevo objetivo:'),
        error
      );
      return { completedUsers, pendingCompletions: null };
    }
  }
}
