import { GoogleAuthController } from './googleAuthController.js';
import { authRateLimiter } from '../../middlewares/authRateLimiter.js';

export const setupGoogleAuthRoutes = app => {
  app.post('/api/auth/google', authRateLimiter, (req, res) => {
    // #swagger.tags = ['Google Auth']
    // #swagger.summary = 'Inicia sesión o registra con Google OAuth'
    /* #swagger.parameters['body'] = {
         in: 'body',
         description: 'Código de autorización de Google',
         required: true,
         schema: {
           code: '4/0AX4XfWj...'
         }
    } */
    return GoogleAuthController.googleLogin(req, res);
  });
};
