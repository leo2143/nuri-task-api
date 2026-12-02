import cloudinary from '../../config/cloudinary.js';

export class CloudinaryHelper {
  /** true si es una URL http(s) de res.cloudinary.com bajo el cloud configurado en CLOUDINARY_CLOUD_NAME. */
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

  /** public_id de una URL de Cloudinary; null si no coincide. */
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

  /** Elimina una imagen de Cloudinary; si ya no existe cuenta como éxito. */
  static async deleteImage(imageUrl) {
    if (!this.isCloudinaryDeliveryUrl(imageUrl)) {
      return {
        success: false,
        error: 'La URL no es una imagen de Cloudinary de este proyecto',
      };
    }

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

  /** Guarda en Mongo primero y borra la imagen anterior de Cloudinary después. */
  static async updateImageWithCleanup(oldImageUrl, newImageUrl, updateAndSaveFn) {
    const updatedDocument = await updateAndSaveFn();

    if (oldImageUrl && oldImageUrl !== newImageUrl) {
      await this.deleteImage(oldImageUrl);
    }

    return updatedDocument;
  }
}

