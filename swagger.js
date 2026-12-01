import swaggerAutogen from 'swagger-autogen';

// Detectar el host durante el build
const getHost = () => {
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return process.env.VERCEL_PROJECT_PRODUCTION_URL;
  }
  if (process.env.VERCEL_URL) {
    return process.env.VERCEL_URL;
  }
  return 'localhost:3000';
};

const isVercel = process.env.VERCEL === '1';

console.log('==========================================');
console.log('    INICIANDO GENERACIÓN DE SWAGGER');
console.log('==========================================');

const doc = {
  info: {
    title: 'Nuri Task API',
    version: '1.0.0',
    description: 'API REST para la gestión de tareas, metas, métricas y logros personales',
  },
  host: getHost(),
  basePath: '/',
  schemes: isVercel ? ['https'] : ['http'],
  consumes: ['application/json'],
  produces: ['application/json'],
  tags: [
    { name: 'Users', description: 'Gestión de usuarios y autenticación' },
    { name: 'Google Auth', description: 'Inicio de sesión con Google' },
    { name: 'Todos', description: 'Gestión de tareas' },
    { name: 'Goals', description: 'Gestión de metas' },
    { name: 'Metrics', description: 'Métricas de progreso' },
    { name: 'Moodboards', description: 'Gestión de tableros de inspiración' },
    { name: 'Achievements', description: 'Gestión de logros (solo admin)' },
    { name: 'User Achievements', description: 'Progreso personal de logros' },
    { name: 'Cloudinary', description: 'Operaciones con imágenes en Cloudinary' },
    { name: 'Notifications - Demo', description: 'Disparo on-demand de jobs de notificación (solo admin)' },
  ],
  securityDefinitions: {
    bearerAuth: {
      type: 'apiKey',
      in: 'header',
      name: 'Authorization',
      description: 'Token JWT en formato: Bearer {token}',
    },
  },
};

const outputFile = './swagger_output.json';
const endpointsFiles = [
  './routes/routes.js',
  './controllers/todos/routes.js',
  './controllers/users/routes.js',
  './controllers/goals/routes.js',
  './controllers/metrics/routes.js',
  './controllers/moodboard/routes.js',
  './controllers/achievements/routes.js',
  './controllers/cloudinary/routes.js',
  './controllers/googleAuth/routes.js',
  './controllers/admin/routes.js',
];

swaggerAutogen(outputFile, endpointsFiles, doc).then(() => {
  console.log('==========================================');
  console.log('     SWAGGER GENERADO EXITOSAMENTE');
  console.log('==========================================');

  // Importar y ejecutar el servidor después de generar swagger (solo en dev local)
  if (!process.env.VERCEL) {
    void import('./index.js');
  }
});
