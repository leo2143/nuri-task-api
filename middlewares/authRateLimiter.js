import { rateLimit } from 'express-rate-limit';
import { ErrorResponseModel } from '../models/responseModel.js';

const WINDOW_MS = 15 * 60 * 1000;
/** Intentos por ventana; se ajusta con AUTH_RATE_LIMIT_MAX (por defecto 10). */
const MAX_ATTEMPTS = Number(process.env.AUTH_RATE_LIMIT_MAX) || 10;

function sendTooManyRequests(_req, res) {
  res
    .status(429)
    .json(new ErrorResponseModel('Demasiados intentos. Probá de nuevo en unos minutos', 429));
}

/**
 * Store in-memory: en Vercel el conteo es por instancia, no global.
 */
const sharedLimiterOptions = {
  windowMs: WINDOW_MS,
  limit: MAX_ATTEMPTS,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: sendTooManyRequests,
};

/**
 * Techo de intentos por IP.
 */
export const authRateLimiter = rateLimit({
  ...sharedLimiterOptions,
  ipv6Subnet: 56,
});

/**
 * Techo de intentos por email, cuando el body lo trae.
 */
export const authEmailRateLimiter = rateLimit({
  ...sharedLimiterOptions,
  skip: req => typeof req.body?.email !== 'string' || !req.body.email.trim(),
  keyGenerator: req => {
    const email = req.body.email.trim().toLowerCase();
    return `email:${email}`;
  },
  validate: { keyGeneratorIpFallback: false },
});

/**
 * Limitadores por IP y por email.
 */
export const publicAuthRateLimiters = [authRateLimiter, authEmailRateLimiter];
