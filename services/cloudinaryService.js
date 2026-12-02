import User from '../models/userModel.js';
import Moodboard from '../models/moodboardModel.js';
import Achievement from '../models/achievementModel.js';
import PendingCloudinaryImage from '../models/pendingCloudinaryImageModel.js';
import { CloudinaryHelper } from './helpers/cloudinaryHelper.js';
import {
  BadRequestResponseModel,
  ForbiddenResponseModel,
  SuccessResponseModel,
  CreatedResponseModel,
} from '../models/responseModel.js';
import { ErrorHandler } from './helpers/errorHandler.js';
import { DeleteCloudinaryImageDto } from '../models/dtos/users/DeleteCloudinaryImageDto.js';

/**
 * Servicio para manejar operaciones con Cloudinary
 */
export class CloudinaryService {
  /**
   * Parsea el DTO y extrae el public_id. Devuelve error de validación o los datos limpios.
   * @returns {{ cleanData: { imageUrl: string }, publicId: string } | BadRequestResponseModel}
   */
  static _parseImagePayload(imageData) {
    const deleteDto = new DeleteCloudinaryImageDto(imageData);
    const validation = deleteDto.validate();

    if (!validation.isValid) {
      return new BadRequestResponseModel(validation.errors.join(', '));
    }

    const cleanData = deleteDto.toPlainObject();
    const publicId = CloudinaryHelper.extractPublicId(cleanData.imageUrl);

    if (!publicId) {
      return new BadRequestResponseModel('No se pudo extraer el public_id de la URL');
    }

    return { cleanData, publicId };
  }

  /**
   * Coincide con cualquier URL (versión o formato) del mismo public_id.
   */
  static _publicIdUrlPattern(publicId) {
    const escaped = publicId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`/upload/(?:v\\d+/)?${escaped}\\.\\w+$`);
  }

  /**
   * El public_id está referenciado por algún perfil, moodboard o logro.
   * Con excludeUserId se ignoran el perfil y el moodboard de ese usuario.
   */
  static async _isReferenced(publicId, excludeUserId = null) {
    const urlPattern = this._publicIdUrlPattern(publicId);
    const userFilter = excludeUserId ? { _id: { $ne: excludeUserId } } : {};
    const moodboardFilter = excludeUserId ? { userId: { $ne: excludeUserId } } : {};
    const [user, moodboard, achievement] = await Promise.all([
      User.exists({ profileImageUrl: urlPattern, ...userFilter }),
      Moodboard.exists({ 'images.imageUrl': urlPattern, ...moodboardFilter }),
      Achievement.exists({ imageUrl: urlPattern }),
    ]);

    return Boolean(user || moodboard || achievement);
  }

  /**
   * Destruye la imagen en Cloudinary salvo que el public_id siga referenciado.
   * Debe llamarse con Mongo ya actualizado.
   * @returns {Promise<{ success: boolean, skipped?: boolean, result?: Object, error?: string }>}
   */
  static async deleteUnusedImage(imageUrl) {
    const publicId = CloudinaryHelper.isCloudinaryDeliveryUrl(imageUrl)
      ? CloudinaryHelper.extractPublicId(imageUrl)
      : null;

    if (publicId && (await this._isReferenced(publicId))) {
      console.warn('Cloudinary: destroy omitido, la imagen sigue en uso:', publicId);
      return { success: true, skipped: true };
    }

    return CloudinaryHelper.deleteImage(imageUrl);
  }

  /** Guarda en Mongo primero y borra la imagen anterior de Cloudinary después. */
  static async updateImageWithCleanup(oldImageUrl, newImageUrl, updateAndSaveFn) {
    const updatedDocument = await updateAndSaveFn();

    if (oldImageUrl && oldImageUrl !== newImageUrl) {
      await this.deleteUnusedImage(oldImageUrl);
    }

    return updatedDocument;
  }

  /**
   * La imagen es del usuario si es su pending, su foto de perfil o una imagen de su moodboard.
   */
  static async _isOwnedByUser(imageUrl, publicId, userId) {
    if (publicId && (await PendingCloudinaryImage.exists({ userId, publicId }))) {
      return true;
    }

    const [ownProfile, ownMoodboard] = await Promise.all([
      User.exists({ _id: userId, profileImageUrl: imageUrl }),
      Moodboard.exists({ userId, 'images.imageUrl': imageUrl }),
    ]);

    return Boolean(ownProfile || ownMoodboard);
  }

  /**
   * Verifica que todas las URLs pertenezcan al usuario antes de guardarlas.
   * @param {string[]} imageUrls
   * @param {string} userId
   * @returns {Promise<ForbiddenResponseModel|null>} Error 403 o null si todas son del usuario
   */
  static async ensureOwnedImages(imageUrls, userId) {
    for (const imageUrl of new Set(imageUrls)) {
      const publicId = CloudinaryHelper.extractPublicId(imageUrl);
      if (!(await this._isOwnedByUser(imageUrl, publicId, userId))) {
        return new ForbiddenResponseModel('No se puede usar una imagen que no pertenece al usuario');
      }
    }

    return null;
  }

  /**
   * Registra una URL recién subida para poder borrarla como huérfana.
   * @param {Object} imageData
   * @param {string} imageData.imageUrl
   * @param {string} userId
   */
  static async registerPendingImage(imageData, userId) {
    try {
      const parsed = this._parseImagePayload(imageData);
      if (parsed instanceof BadRequestResponseModel) {
        return parsed;
      }

      const { cleanData, publicId } = parsed;

      if (await this._isReferenced(publicId, userId)) {
        return new ForbiddenResponseModel('No se puede registrar una imagen que no pertenece al usuario');
      }

      await PendingCloudinaryImage.findOneAndUpdate(
        { userId, publicId },
        { userId, publicId, imageUrl: cleanData.imageUrl, createdAt: new Date() },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );

      return new CreatedResponseModel({ imageUrl: cleanData.imageUrl }, 'Imagen pendiente registrada');
    } catch (error) {
      if (error.code === 11000) {
        return new ForbiddenResponseModel('No se puede registrar una imagen que no pertenece al usuario');
      }
      return ErrorHandler.handleDatabaseError(error, 'registrar imagen pendiente de Cloudinary');
    }
  }

  /**
   * Elimina una imagen de Cloudinary si pertenece al usuario (perfil, moodboard o pending).
   * @param {Object} imageData
   * @param {string} imageData.imageUrl
   * @param {string} userId
   */
  static async deleteImage(imageData, userId) {
    try {
      const parsed = this._parseImagePayload(imageData);
      if (parsed instanceof BadRequestResponseModel) {
        return parsed;
      }

      const { cleanData, publicId } = parsed;

      const allowed = await this._isOwnedByUser(cleanData.imageUrl, publicId, userId);
      if (!allowed) {
        return new ForbiddenResponseModel('No se puede eliminar una imagen que no pertenece al usuario');
      }

      const deleteResult = await this.deleteUnusedImage(cleanData.imageUrl);

      if (!deleteResult.success) {
        return new BadRequestResponseModel(
          deleteResult.error || 'No se pudo eliminar la imagen de Cloudinary'
        );
      }

      await PendingCloudinaryImage.deleteOne({ userId, publicId });

      if (deleteResult.skipped) {
        return new SuccessResponseModel(
          {
            imageUrl: cleanData.imageUrl,
            deleted: false,
            message: 'La imagen sigue en uso y no se eliminó de Cloudinary',
          },
          'Operación completada'
        );
      }

      return new SuccessResponseModel(
        {
          imageUrl: cleanData.imageUrl,
          deleted: deleteResult.result?.result === 'ok',
          message:
            deleteResult.result?.result === 'ok'
              ? 'Imagen eliminada correctamente de Cloudinary'
              : 'Imagen no encontrada en Cloudinary (ya estaba eliminada)',
        },
        'Operación completada'
      );
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'eliminar imagen de Cloudinary');
    }
  }
}
