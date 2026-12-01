import { z } from 'zod';
import mongoose from 'mongoose';
import { ValidationHelpers } from '../../services/helpers/validationHelpers.js';
import { canonicalTimeZone } from '../../services/helpers/dateTime.js';
import {
  DUE_DATE_INVALID_MESSAGE,
  DUE_DATE_PAST_MESSAGE,
  isDueDateInPast,
} from '../../services/helpers/dueDateRules.js';

/**
 * Corre un schema Zod y lo adapta a { isValid, errors }.
 * @param {import('zod').ZodTypeAny} schema
 * @param {Object} data
 * @returns {{ isValid: boolean, errors: string[], data: Object|null }}
 */
export function mergeValidations(...results) {
  const errors = results.flatMap(result => result.errors);
  return { isValid: errors.length === 0, errors };
}

export const optionalDateField = z
  .union([z.date(), z.string()])
  .optional()
  .refine(value => !value || !Number.isNaN(new Date(value).getTime()), 'Debe ser una fecha válida');

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * YYYY-MM-DD se interpreta como medianoche UTC; el filtro "hasta" debe incluir ese día.
 */
export function toInclusiveDueDateTo(value) {
  const date = new Date(value);
  if (typeof value === 'string' && DATE_ONLY_PATTERN.test(value)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
}

export function validateZod(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) {
    return { isValid: true, errors: [], data: result.data };
  }
  return {
    isValid: false,
    errors: result.error.issues.map(issue => issue.message),
    data: null,
  };
}

export const emailField = z
  .string({ required_error: 'El email es requerido', invalid_type_error: 'El email es requerido' })
  .min(1, 'El email es requerido')
  .email('Email inválido');

/**
 * Query string o boolean → boolean. No usar Boolean() ("false" sería true).
 */
export function toQueryBoolean(value) {
  return value === true || value === 'true';
}

export const passwordField = z
  .string({ required_error: 'La contraseña es requerida', invalid_type_error: 'La contraseña es requerida' })
  .min(1, 'La contraseña es requerida')
  .min(6, 'La contraseña debe tener al menos 6 caracteres');

export const loginPasswordField = z
  .string({ required_error: 'La contraseña es requerida', invalid_type_error: 'La contraseña es requerida' })
  .min(1, 'La contraseña es requerida');

export const tokenField = z
  .string({ required_error: 'Token requerido', invalid_type_error: 'Token requerido' })
  .trim()
  .min(1, 'Token requerido');

export const objectIdField = z
  .string({ required_error: 'ID inválido', invalid_type_error: 'ID inválido' })
  .refine(value => mongoose.Types.ObjectId.isValid(value), 'Debe ser un ID válido');

/** Query/body boolean. No usar z.coerce.boolean() ("false" sería true). */
export const queryBooleanField = z.union([z.boolean(), z.literal('true'), z.literal('false')], {
  errorMap: () => ({ message: 'Debe ser un valor booleano' }),
});

export const queryNumberField = z.union([
  z.number({ invalid_type_error: 'Debe ser un número' }),
  z
    .string()
    .min(1, 'Debe ser un número')
    .refine(value => !Number.isNaN(Number(value)), 'Debe ser un número')
    .transform(value => Number(value)),
]);

export const priorityField = z.enum(['low', 'medium', 'high'], {
  errorMap: () => ({ message: 'La prioridad debe ser una de: low, medium, high' }),
});

export const goalStatusField = z.enum(['active', 'paused', 'completed'], {
  errorMap: () => ({ message: 'El estado debe ser uno de: active, paused, completed' }),
});

export const sortOrderField = z.enum(['asc', 'desc'], {
  errorMap: () => ({ message: 'sortOrder debe ser uno de: asc, desc' }),
});

export const titleField = z
  .string({ required_error: 'El título es requerido y debe ser un string válido' })
  .trim()
  .min(3, 'El título debe tener al menos 3 caracteres')
  .max(50, 'El título no puede superar los 50 caracteres');

export const optionalTitleField = z
  .string({ invalid_type_error: 'El título debe ser un string válido' })
  .trim()
  .min(3, 'El título debe tener al menos 3 caracteres')
  .max(50, 'El título no puede superar los 50 caracteres')
  .optional();

export const optionalDescriptionField = z
  .string({ invalid_type_error: 'La descripción debe ser un string válido' })
  .max(100, 'La descripción no puede superar los 100 caracteres')
  .optional();

/**
 * Fecha límite flotante (calendario, sin zona horaria): opcional, nullable y con formato de fecha válido.
 * No valida que sea futura; eso lo hacen los DTOs de creación o el servicio en los updates.
 */
export const optionalDueDateField = z
  .union([z.date(), z.string(), z.null()])
  .optional()
  .refine(value => !value || !Number.isNaN(new Date(value).getTime()), DUE_DATE_INVALID_MESSAGE);

/**
 * Fecha límite flotante que no puede estar antes de "hoy". Solo para DTOs de creación.
 * @param {Object} [options]
 * @param {string} [options.todayYmd] - Fecha actual del usuario (YYYY-MM-DD); si no se envía, se usa la de Argentina
 * @param {string} [options.message]
 */
export function dueDateNotPastField({ todayYmd, message = DUE_DATE_PAST_MESSAGE } = {}) {
  return optionalDueDateField.refine(value => !isDueDateInPast(value, todayYmd), { message });
}

/**
 * Zona horaria IANA del dispositivo, LENIENTE: un valor inválido se descarta (queda `undefined`) y la request
 * sigue su curso, nunca falla por un dato de zona raro. Un valor válido sale en la forma que resuelve `Intl`
 * (por ejemplo `asia/kolkata` → la grafía de Kolkata de este runtime), que es la que se guarda.
 */
export const timezoneField = z
  .unknown()
  .optional()
  .transform(value => canonicalTimeZone(value) ?? undefined);

export function imageUrlField(required = true, fieldName = 'La URL de la imagen') {
  return z
    .string({
      required_error: `${fieldName} es requerida y debe ser un string válido`,
      invalid_type_error: `${fieldName} debe ser un string válido`,
    })
    .superRefine((value, ctx) => {
      const error = ValidationHelpers.validateImageUrl(value, required, fieldName);
      if (error) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: error });
      }
    });
}

export function cloudinaryImageUrlField(fieldName = 'La URL de la imagen') {
  return z.string().superRefine((value, ctx) => {
    const error = ValidationHelpers.validateCloudinaryImageUrl(value, true, fieldName);
    if (error) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: error });
    }
  });
}

export const paginationSchema = z.object({
  cursor: z
    .string()
    .optional()
    .nullable()
    .refine(value => !value || mongoose.Types.ObjectId.isValid(value), 'El cursor debe ser un ID válido'),
  limit: z
    .number({ invalid_type_error: 'El límite debe estar entre 1 y 100' })
    .min(1, 'El límite debe estar entre 1 y 100')
    .max(100, 'El límite debe estar entre 1 y 100'),
});
