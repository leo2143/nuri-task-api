import User from '../models/userModel.js';
import {
  SuccessResponseModel,
  NotFoundResponseModel,
  BadRequestResponseModel,
  ErrorResponseModel,
} from '../models/responseModel.js';
import { MercadoPagoService } from './mercadoPagoService.js';
import { ErrorHandler } from './helpers/errorHandler.js';
import { UserAchievementService } from './userAchievementService.js';
import { isSubscriptionActive, toSubscriptionView } from './helpers/premiumAccess.js';
import chalk from 'chalk';

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const API_URL = process.env.API_URL || 'http://localhost:3000';

const MP_STATUS_MAP = {
  authorized: true,
  pending: false,
  paused: false,
  cancelled: false,
};

export class SubscriptionService {
  static async activateSubscription(userId) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return new NotFoundResponseModel('Usuario no encontrado');
      }

      if (isSubscriptionActive(user.subscription)) {
        if (user.subscription.cancelledAt) {
          return new BadRequestResponseModel(
            'Tu Premium sigue activo hasta que termine el período pagado. Cuando termine, vas a poder suscribirte de nuevo'
          );
        }
        return new BadRequestResponseModel('Ya tenés una suscripción activa');
      }

      const mpSubscription = await MercadoPagoService.createSubscription({
        payerEmail: user.email,
        externalReference: user._id.toString(),
        backUrl: `${FRONTEND_URL}/subscription/callback`,
        notificationUrl: `${API_URL}/api/webhooks/mercadopago`,
      });

      user.subscription = {
        ...user.subscription,
        mercadoPagoId: mpSubscription.id,
      };

      try {
        await user.save();
      } catch (saveError) {
        console.error(chalk.red('Error al guardar suscripción tras crear preapproval MP, reintento:'), saveError);
        try {
          await user.save();
        } catch (retryError) {
          console.error(
            chalk.red(`No se persistió mercadoPagoId=${mpSubscription.id} para user=${userId}. Compensando cancelación MP.`),
            retryError
          );
          try {
            await MercadoPagoService.cancelSubscription(mpSubscription.id);
          } catch (cancelError) {
            console.error(chalk.red('No se pudo cancelar el preapproval huérfano de MP:'), cancelError);
          }
          return new ErrorResponseModel('No se pudo activar la suscripción. Intentá de nuevo');
        }
      }

      return new SuccessResponseModel(
        { init_point: mpSubscription.init_point },
        'Redirigiendo a Mercado Pago para completar el pago'
      );
    } catch (error) {
      console.error(chalk.red('Error al crear suscripción en MercadoPago:', error.message));
      return ErrorHandler.handleDatabaseError(error, 'activar suscripción');
    }
  }

  static async deactivateSubscription(userId) {
    try {
      const user = await User.findById(userId);
      if (!user) {
        return new NotFoundResponseModel('Usuario no encontrado');
      }

      const { startDate, mercadoPagoId, cancelledAt } = user.subscription ?? {};
      let endDate = user.subscription?.endDate ?? new Date();

      if (!isSubscriptionActive(user.subscription)) {
        return new BadRequestResponseModel('No tenés una suscripción activa');
      }

      if (cancelledAt) {
        return new BadRequestResponseModel('Tu suscripción ya está cancelada. Premium sigue activo hasta que termine el período pagado');
      }

      if (mercadoPagoId) {
        const mpData = await MercadoPagoService.getSubscription(mercadoPagoId);
        endDate = MercadoPagoService.computePaidThroughDate(mpData);
        if (mpData.status !== 'cancelled') {
          await MercadoPagoService.cancelSubscription(mercadoPagoId);
        }
      }

      user.subscription = {
        isActive: true,
        startDate,
        endDate,
        mercadoPagoId,
        cancelledAt: new Date(),
        welcomePending: false,
      };

      try {
        await user.save();
      } catch (saveError) {
        console.error(chalk.red('MP ya canceló; error al persistir, reintento:'), saveError);
        try {
          await user.save();
        } catch (retryError) {
          console.error(
            chalk.red(`Suscripción MP cancelada pero user=${userId} sigue sin cancelar en Mongo.`),
            retryError
          );
          return new ErrorResponseModel('La cancelación en Mercado Pago se hizo, pero no pudimos actualizar tu cuenta. Reintentá.');
        }
      }

      return new SuccessResponseModel(
        { subscription: toSubscriptionView(user.subscription) },
        'Suscripción cancelada correctamente'
      );
    } catch (error) {
      console.error(chalk.red('Error al cancelar suscripción en MercadoPago:', error.message));
      return ErrorHandler.handleDatabaseError(error, 'cancelar suscripción');
    }
  }

  static async getSubscriptionStatus(userId) {
    try {
      const user = await User.findById(userId).select('subscription').lean();
      if (!user) {
        return new NotFoundResponseModel('Usuario no encontrado');
      }

      return new SuccessResponseModel(
        { subscription: toSubscriptionView(user.subscription) },
        'Estado de suscripción obtenido correctamente'
      );
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'obtener estado de suscripción');
    }
  }

  /**
   * Marca como vista la bienvenida Premium del usuario.
   * @param {string} userId
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>}
   */
  static async acknowledgeWelcome(userId) {
    try {
      const { matchedCount } = await User.updateOne({ _id: userId }, { $set: { 'subscription.welcomePending': false } });
      if (!matchedCount) {
        return new NotFoundResponseModel('Usuario no encontrado');
      }

      return new SuccessResponseModel(null, 'Bienvenida confirmada');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'confirmar bienvenida');
    }
  }

  static async processWebhook(type, dataId) {
    if (type === 'subscription_preapproval') {
      return this.#handleSubscriptionUpdate(dataId);
    }

    if (type === 'subscription_authorized_payment') {
      console.log(chalk.blue(`Pago de suscripción recibido: ${dataId}`));
      return true;
    }

    console.log(chalk.yellow(`Webhook tipo no manejado: ${type}`));
    return true;
  }

  static #subscriptionAlreadyApplied(user, isActive, mercadoPagoId) {
    const hasStaleCancellation = isActive && Boolean(user.subscription?.cancelledAt);
    return (
      isSubscriptionActive(user.subscription) === isActive &&
      user.subscription?.mercadoPagoId === mercadoPagoId &&
      !hasStaleCancellation
    );
  }

  /** La bienvenida queda pendiente en la activación y se conserva mientras siga vigente y sin confirmar. */
  static #shouldPendWelcome(user, isActive) {
    return isActive && (!isSubscriptionActive(user.subscription) || Boolean(user.subscription?.welcomePending));
  }

  /**
   * Con la suscripción activa intenta el resumen de logros Premium silenciosos.
   */
  static async #sendPremiumSummaryIfActive(userId, isActive) {
    if (!isActive) return;
    await UserAchievementService.notifyEarnedPremiumAchievements(userId);
  }

  static async #saveUserWithRetry(user) {
    try {
      await user.save();
    } catch (firstError) {
      console.error(chalk.red('Error al persistir usuario tras MP, reintento:'), firstError);
      await user.save();
    }
  }

  /** Aplica al usuario el estado del preapproval de MP. */
  static async #applyPreapprovalStatus(user, subscriptionId, mpData) {
    const isActive = MP_STATUS_MAP[mpData.status] ?? false;
    const current = user.subscription;

    // Cancelación del preapproval vigente: conserva el acceso hasta el fin del período pagado
    if (mpData.status === 'cancelled' && current?.mercadoPagoId === subscriptionId) {
      if (current.cancelledAt) return true;

      if (isSubscriptionActive(current)) {
        user.subscription = {
          isActive: true,
          startDate: current.startDate,
          endDate: MercadoPagoService.computePaidThroughDate(mpData),
          mercadoPagoId: subscriptionId,
          cancelledAt: new Date(),
          welcomePending: false,
        };
        await this.#saveUserWithRetry(user);
        console.log(chalk.green(`Suscripción cancelada por MP para usuario ${user._id}: Premium hasta el fin del período pagado`));
        return true;
      }
    }

    if (this.#subscriptionAlreadyApplied(user, isActive, subscriptionId)) {
      await this.#sendPremiumSummaryIfActive(user._id, isActive);
      return true;
    }

    user.subscription = {
      isActive,
      startDate: isActive ? new Date(mpData.date_created) : current?.startDate,
      endDate: null,
      mercadoPagoId: subscriptionId,
      cancelledAt: null,
      welcomePending: this.#shouldPendWelcome(user, isActive),
    };
    await this.#saveUserWithRetry(user);
    await this.#sendPremiumSummaryIfActive(user._id, isActive);

    console.log(chalk.green(`Suscripción actualizada para usuario ${user._id}: ${mpData.status} → isActive: ${isActive}`));
    return true;
  }

  static async #handleSubscriptionUpdate(subscriptionId) {
    const mpData = await MercadoPagoService.getSubscription(subscriptionId);

    let user = await User.findOne({ 'subscription.mercadoPagoId': subscriptionId });

    if (!user && mpData.external_reference) {
      user = await User.findById(mpData.external_reference);

      // Un aviso de un preapproval anterior no pisa el vigente
      const currentMpId = user?.subscription?.mercadoPagoId;
      if (user && mpData.status !== 'authorized' && currentMpId && currentMpId !== subscriptionId) {
        console.log(chalk.yellow(`Evento ${mpData.status} de preapproval anterior ${subscriptionId} ignorado para usuario ${user._id}`));
        return true;
      }
    }

    if (!user) {
      console.error(chalk.yellow(`No se encontró usuario para suscripción MP: ${subscriptionId}`));
      return false;
    }

    return this.#applyPreapprovalStatus(user, subscriptionId, mpData);
  }
}
