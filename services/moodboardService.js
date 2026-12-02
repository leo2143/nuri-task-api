import Moodboard from '../models/moodboardModel.js';
import { NotFoundResponseModel, ErrorResponseModel, BadRequestResponseModel } from '../models/responseModel.js';
import { SuccessResponseModel, CreatedResponseModel } from '../models/responseModel.js';
import { CreateMoodboardDto, UpdateMoodboardDto, AddImageDto, UpdateImageDto } from '../models/dtos/moodboard/index.js';
import { ErrorHandler } from './helpers/errorHandler.js';
import { CloudinaryHelper } from './helpers/cloudinaryHelper.js';
import { CloudinaryService } from './cloudinaryService.js';

/**
 * Servicio para manejar la lógica de negocio del moodboard único del usuario
 * Cada usuario tiene exactamente un moodboard (relación 1:1)
 */
export class MoodboardService {
  /**
   * Busca el moodboard único del usuario
   * @param {string} userId - ID del usuario
   * @returns {Promise<{moodboard: Object|null, error: NotFoundResponseModel|null}>}
   * @private
   */
  static async _findMoodboardByUser(userId) {
    const moodboard = await Moodboard.findOne({ userId });

    if (!moodboard) {
      return { moodboard: null, error: new NotFoundResponseModel('Moodboard no encontrado') };
    }

    return { moodboard, error: null };
  }

  /**
   * Obtiene el moodboard único del usuario autenticado
   * @param {string} userId - ID del usuario autenticado
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>}
   */
  static async getMoodboard(userId) {
    try {
      const moodboard = await Moodboard.findOne({ userId });

      if (!moodboard) {
        return new NotFoundResponseModel('Moodboard no encontrado');
      }

      return new SuccessResponseModel(moodboard, 'Moodboard obtenido correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'obtener moodboard');
    }
  }

  /**
   * Crea el moodboard inicial para un usuario recién registrado
   * @param {string} userId - ID del usuario
   * @returns {Promise<CreatedResponseModel|ErrorResponseModel>}
   */
  static async createMoodboardForUser(userId) {
    try {
      const createDto = new CreateMoodboardDto({ images: [] });
      const validation = createDto.validate();
      if (!validation.isValid) {
        return new BadRequestResponseModel(validation.errors.join(', '));
      }

      const moodboard = new Moodboard({
        userId,
        ...createDto.toPlainObject(),
      });

      const savedMoodboard = await moodboard.save();
      return new CreatedResponseModel(savedMoodboard, 'Moodboard creado correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'crear moodboard');
    }
  }

  /**
   * Actualiza el moodboard del usuario (imágenes en batch)
   * @param {Object} moodboardData - Datos a actualizar
   * @param {Array} [moodboardData.images] - Array de imágenes
   * @param {string} userId - ID del usuario autenticado
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>}
   */
  static async updateMoodboard(moodboardData, userId) {
    try {
      const updateDto = new UpdateMoodboardDto(moodboardData);
      const validation = updateDto.validate();

      if (!validation.isValid) {
        return new BadRequestResponseModel(validation.errors.join(', '));
      }

      const cleanData = updateDto.toPlainObject();

      const ownershipError = await CloudinaryService.ensureOwnedImages(
        (cleanData.images || []).map(image => image.imageUrl),
        userId
      );
      if (ownershipError) {
        return ownershipError;
      }

      const moodboard = await Moodboard.findOneAndUpdate({ userId }, cleanData, {
        new: true,
        runValidators: true,
      });

      if (!moodboard) {
        return new NotFoundResponseModel('Moodboard no encontrado');
      }

      return new SuccessResponseModel(moodboard, 'Moodboard actualizado correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'actualizar moodboard');
    }
  }

  /**
   * Agrega una imagen al moodboard del usuario
   * @param {Object} imageData - Datos de la imagen
   * @param {string} imageData.imageUrl - URL de la imagen (requerido)
   * @param {string} imageData.imageAlt - Texto alternativo (requerido)
   * @param {number} imageData.imagePositionNumber - Posición de la imagen (requerido)
   * @param {string} userId - ID del usuario autenticado
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>}
   */
  static async addImage(imageData, userId) {
    try {
      const addImageDto = new AddImageDto(imageData);
      const validation = addImageDto.validate();

      if (!validation.isValid) {
        return new BadRequestResponseModel(validation.errors.join(', '));
      }

      const { moodboard: existingMoodboard, error } = await this._findMoodboardByUser(userId);
      if (error) return error;

      const cleanImage = addImageDto.toPlainObject();

      const ownershipError = await CloudinaryService.ensureOwnedImages([cleanImage.imageUrl], userId);
      if (ownershipError) {
        return ownershipError;
      }

      const moodboard = await Moodboard.findOneAndUpdate(
        { userId },
        { $push: { images: cleanImage }, $set: { lastImageAddedAt: new Date() } },
        { new: true, runValidators: true }
      );

      return new SuccessResponseModel(moodboard, 'Imagen agregada correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'agregar imagen');
    }
  }

  /**
   * Elimina una imagen del moodboard del usuario
   * @param {string} imageId - ID de la imagen a eliminar
   * @param {string} userId - ID del usuario autenticado
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>}
   */
  static async removeImage(imageId, userId) {
    try {
      const { moodboard: existingMoodboard, error } = await this._findMoodboardByUser(userId);
      if (error) return error;

      const imageToDelete = existingMoodboard.images.id(imageId);
      if (!imageToDelete) {
        return new NotFoundResponseModel('Imagen no encontrada en el moodboard');
      }

      const imageUrl = imageToDelete.imageUrl;

      const moodboard = await Moodboard.findOneAndUpdate(
        { userId },
        {
          $pull: {
            images: { _id: imageId },
          },
        },
        { new: true }
      );

      if (!moodboard) {
        return new NotFoundResponseModel('Moodboard no encontrado');
      }

      // Si falla, solo queda una imagen huérfana
      await CloudinaryHelper.deleteImage(imageUrl);

      return new SuccessResponseModel(moodboard, 'Imagen eliminada correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'eliminar imagen');
    }
  }

  /**
   * Actualiza una imagen específica del moodboard del usuario
   * @param {string} imageId - ID de la imagen a actualizar
   * @param {Object} imageData - Datos de la imagen a actualizar
   * @param {string} [imageData.imageUrl] - URL de la imagen
   * @param {string} [imageData.imageAlt] - Texto alternativo
   * @param {number} [imageData.imagePositionNumber] - Posición de la imagen
   * @param {string} userId - ID del usuario autenticado
   * @returns {Promise<SuccessResponseModel|NotFoundResponseModel|ErrorResponseModel>}
   */
  static async updateImage(imageId, imageData, userId) {
    try {
      const updateDto = new UpdateImageDto(imageData || {});
      const validation = updateDto.validate();
      if (!validation.isValid) {
        return new BadRequestResponseModel(validation.errors.join(', '));
      }

      const cleanData = updateDto.toPlainObject();
      const { moodboard, error } = await this._findMoodboardByUser(userId);
      if (error) return error;

      const image = moodboard.images.id(imageId);
      if (!image) {
        return new NotFoundResponseModel('Imagen no encontrada');
      }

      const oldImageUrl = cleanData.imageUrl !== undefined && cleanData.imageUrl !== image.imageUrl ? image.imageUrl : null;
      const newImageUrl = cleanData.imageUrl;

      if (oldImageUrl) {
        const ownershipError = await CloudinaryService.ensureOwnedImages([newImageUrl], userId);
        if (ownershipError) {
          return ownershipError;
        }
      }

      const updatedMoodboard = await CloudinaryHelper.updateImageWithCleanup(
        oldImageUrl,
        newImageUrl,
        async () => {
          if (cleanData.imageUrl !== undefined) image.imageUrl = cleanData.imageUrl;
          if (cleanData.imageAlt !== undefined) image.imageAlt = cleanData.imageAlt;
          if (cleanData.imagePositionNumber !== undefined) image.imagePositionNumber = cleanData.imagePositionNumber;
          return await moodboard.save();
        }
      );

      return new SuccessResponseModel(updatedMoodboard, 'Imagen actualizada correctamente');
    } catch (error) {
      return ErrorHandler.handleDatabaseError(error, 'actualizar imagen');
    }
  }
}
