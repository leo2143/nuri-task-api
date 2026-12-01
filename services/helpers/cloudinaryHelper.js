import cloudinary from '../../config/cloudinary.js';

/**
 * Helper para operaciones con Cloudinary
 */
export class CloudinaryHelper {
  /**
   * Extrae el public_id de una URL de Cloudinary
   * @param {string} cloudinaryUrl - URL completa de la imagen en Cloudinary
   * @returns {string|null} - public_id extraído o null si no es válida
   */
  /**
   * Comprueba que la URL sea de entrega de este cloud (http/https + res.cloudinary.com + CLOUDINARY_CLOUD_NAME).
   * @param {string} imageUrl - URL a validar
   * @returns {boolean}
   */
  static isCloudinaryDeliveryUrl(imageUrl) {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    if (!cloudName || !imageUrl || typeof imageUrl !== 'string') {
      return false;
    }

    try {
      const parsed = new URL(imageUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return false;
      }
      if (parsed.hostname !== 'res.cloudinary.com') {
        return false;
      }
      return parsed.pathname.startsWith(`/${cloudName}/`);
    } catch {
      return false;
    }
  }

  static extractPublicId(cloudinaryUrl) {
    if (!cloudinaryUrl || typeof cloudinaryUrl !== 'string') {
      return null;
    }

    try {
      // Soporta URLs con o sin versión (v1234567890)
      const regex = /\/upload\/(?:v\d+\/)?(.+)\.\w+$/;
      const match = cloudinaryUrl.match(regex);
      return match ? match[1] : null;
    } catch (error) {
      console.error('Error extrayendo public_id:', error);
      return null;
    }
  }

  /**
   * Elimina una imagen de Cloudinary
   * @param {string} imageUrl - URL completa de la imagen en Cloudinary
   * @returns {Promise<{success: boolean, result?: object, error?: string}>}
   */
  static async deleteImage(imageUrl) {
    const publicId = this.extractPublicId(imageUrl);

    if (!publicId) {
      return {
        success: false,
        error: 'No se pudo extraer el public_id de la URL',
      };
    }

    try {
      const result = await cloudinary.uploader.destroy(publicId);

      if (result.result === 'ok') {
        console.log('Imagen eliminada de Cloudinary:', publicId);
        return { success: true, result };
      }

      // 'not found' no es un error crítico, la imagen ya no existe
      if (result.result === 'not found') {
        console.log('Imagen no encontrada en Cloudinary (ya eliminada):', publicId);
        return { success: true, result };
      }

      return {
        success: false,
        error: `Resultado inesperado de Cloudinary: ${result.result}`,
      };
    } catch (error) {
      console.error('Error eliminando imagen de Cloudinary:', error);
      return {
        success: false,
        error: error.message || 'Error al eliminar imagen de Cloudinary',
      };
    }
  }

  /**
   * Actualiza un campo de imagen y elimina la imagen antigua de Cloudinary
   * Sigue el patrón: actualizar en MongoDB PRIMERO, eliminar de Cloudinary DESPUÉS
   * @param {string} oldImageUrl - URL de la imagen antigua (puede ser null/undefined)
   * @param {string} newImageUrl - Nueva URL de la imagen
   * @param {Function} updateAndSaveFn - Función async que actualiza el campo y guarda el documento
   * @returns {Promise<Object>} Documento actualizado
   */
  static async updateImageWithCleanup(oldImageUrl, newImageUrl, updateAndSaveFn) {
    const updatedDocument = await updateAndSaveFn();

    if (oldImageUrl && oldImageUrl !== newImageUrl) {
      await this.deleteImage(oldImageUrl);
    }

    return updatedDocument;
  }
}

