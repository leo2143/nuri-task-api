import { ForbiddenResponseModel } from '../models/responseModel.js';
import { getRequestUser } from './requestUser.js';
import { hasPremiumAccess } from '../services/helpers/premiumAccess.js';

/**
 * Permite el acceso a admins y a usuarios con suscripción activa.
 */
export const validateSubscription = async (req, res, next) => {
  try {
    const user = await getRequestUser(req);

    if (!user) {
      const response = new ForbiddenResponseModel('Usuario no encontrado');
      return res.status(response.status).json(response);
    }

    if (!hasPremiumAccess(user)) {
      const response = new ForbiddenResponseModel(
        'Acceso denegado. Se requiere suscripción activa para esta funcionalidad'
      );
      return res.status(response.status).json(response);
    }

    next();
  } catch (error) {
    const response = new ForbiddenResponseModel('Error al verificar permisos');
    return res.status(response.status).json(response);
  }
};
