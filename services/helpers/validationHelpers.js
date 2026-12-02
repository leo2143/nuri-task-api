import { CloudinaryHelper } from './cloudinaryHelper.js';

/** Validaciones de campos compartidas por varios DTOs. */
export class ValidationHelpers {
  /** Boolean desde true/false o "true"/"false"; undefined si falta (undefined, null o ''), null si no es parseable. */
  static parseBoolean(value) {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (value === true || value === 'true') {
      return true;
    }
    if (value === false || value === 'false') {
      return false;
    }
    return null;
  }

  /** Number desde number o string numérico; undefined si falta (undefined, null o ''), null si no es parseable. */
  static parseNumber(value) {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (typeof value === 'number' && !Number.isNaN(value)) {
      return value;
    }
    if (typeof value === 'string') {
      const parsed = Number(value);
      if (!Number.isNaN(parsed)) {
        return parsed;
      }
    }
    return null;
  }
  /** Error si la URL falta (con `required`) o no es un string no vacío; null si es válida. */
  static validateImageUrl(imageUrl, required = true, fieldName = 'La URL de la imagen') {
    if (imageUrl === undefined || imageUrl === null) {
      if (required) {
        return `${fieldName} es requerida y debe ser un string válido`;
      }
      return null;
    }

    if (typeof imageUrl !== 'string' || imageUrl.trim() === '') {
      if (required) {
        return `${fieldName} es requerida y debe ser un string válido`;
      }
      return `${fieldName} debe ser un string válido`;
    }

    return null;
  }

  /** Error si la URL no es válida o no es de entrega de Cloudinary de este proyecto; null si es válida. */
  static validateCloudinaryImageUrl(imageUrl, required = true, fieldName = 'La URL de la imagen') {
    const baseError = this.validateImageUrl(imageUrl, required, fieldName);
    if (baseError) {
      return baseError;
    }
    if (imageUrl === undefined || imageUrl === null) {
      return null;
    }

    if (!CloudinaryHelper.isCloudinaryDeliveryUrl(imageUrl)) {
      return `${fieldName} debe ser una URL de Cloudinary de este proyecto`;
    }

    return null;
  }
}

