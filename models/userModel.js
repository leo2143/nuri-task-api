import mongoose from 'mongoose';

/**
 * Esquema de Mongoose para el modelo de Usuario
 * @typedef {Object} UserSchema
 * @property {string} name - Nombre del usuario (requerido)
 * @property {string} email - Email del usuario (requerido, único)
 * @property {string} password - Contraseña hasheada del usuario (opcional para usuarios de Google)
 * @property {string} googleId - ID de Google del usuario (opcional)
 * @property {boolean} isAdmin - Indica si el usuario es administrador (default: false)
 */

/**
 * Esquema de usuario para la base de datos MongoDB
 * Define la estructura y validaciones para los documentos de usuario
 * @constant {mongoose.Schema} userSchema
 */
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
    required: false,
    default: null,
  },
  googleId: {
    type: String,
    sparse: true,
    unique: true,
  },
  isAdmin: {
    type: Boolean,
    default: false,
  },
  subscription: {
    isActive: {
      type: Boolean,
      default: false,
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    mercadoPagoId: {
      type: String,
      default: null,
    },
    // Fecha de cancelación; mientras `endDate` no pase, la suscripción sigue vigente
    cancelledAt: {
      type: Date,
      default: null,
    },
    // Pendiente de mostrar la bienvenida Premium; la fija el webhook al activar y se limpia al confirmarla
    welcomePending: {
      type: Boolean,
      default: false,
    },
  },
  resetPasswordToken: {
    type: String,
    default: null,
  },
  resetPasswordExpires: {
    type: Date,
    default: null,
  },
  profileImageUrl: {
    type: String,
    default: null,
  },
  onboardingCompleted: {
    type: Boolean,
    default: false,
  },
  emailVerified: {
    type: Boolean,
    default: false,
  },
  emailVerificationToken: {
    type: String,
    default: null,
  },
  emailVerificationExpires: {
    type: Date,
    default: null,
  },
}, {
  timestamps: true,
});

userSchema.index({ 'subscription.mercadoPagoId': 1 }, { sparse: true });

/**
 * Modelo de Usuario para MongoDB
 * @class User
 * @extends mongoose.Model
 * @description Modelo que representa un usuario en la base de datos
 */
const User = mongoose.model('User', userSchema);
export default User;
