# 🎯 Nuri Task API

![Node.js](https://img.shields.io/badge/Node.js-v20+-green.svg)
![Express](https://img.shields.io/badge/Express-v5.1.0-blue.svg)
![MongoDB](https://img.shields.io/badge/MongoDB-v8.18.1-green.svg)
![License](https://img.shields.io/badge/License-ISC-yellow.svg)

**API RESTful moderna y completa para gestión de tareas, metas y productividad con sistema motivacional integrado.**

Nuri Task API es una solución backend robusta diseñada para ayudar a los usuarios a gestionar sus tareas diarias, establecer metas a largo plazo, y mantener la motivación a través de logros, métricas de progreso y tableros de inspiración personalizados.

---

## 💚 La Visión

**Nuri Task** no es una app más de listas. Es una aplicación creada para ayudarte a construir hábitos y cumplir tus metas de una forma **emocionalmente acompañada, sin presión y sin culpas**.

### ¿Qué hace diferente a Nuri?

Descubrimos que el verdadero problema no es la falta de disciplina, sino la **falta de motivación emocional**. Por eso **Nuri** —tu pequeño compañero— está diseñado para guiarte con calidez en cada paso.

**El propósito de Nuri es:**

🌱 **Acompañarte, no exigirte**

La idea no es que hagas más cosas, sino que te sientas mejor haciéndolas.

🎯 **Ayudarte a crear hábitos sostenibles**

Crear metas, dividirlas en pequeñas tareas manejables, marcar tus avances y recibir apoyo emocional.

💚 **Hacer el proceso amable y disfrutable**

Un espacio donde no te sientes solo, donde no se te juzga por fallar, y donde cada acción tiene un sentido.

✨ **Darte una experiencia más humana**

Celebramos tus progresos y te acompañamos en el camino, con mensajes cálidos y motivadores.

### 📖 Estado Actual del Proyecto

> **Nota:** Este proyecto está en **etapa inicial de desarrollo**. La visión completa de Nuri (con acompañamiento emocional, mensajes motivadores y experiencia personalizada) aún no está completamente implementada. Actualmente cuenta con las funcionalidades base técnicas.

---

## 📋 Tabla de Contenidos

- [💚 La Visión](#-la-visión)
- [✨ Características](#-características)
- [🏗️ Arquitectura](#️-arquitectura)
- [🚀 Inicio Rápido](#-inicio-rápido)
- [⚙️ Configuración](#️-configuración)
- [📚 Documentación](#-documentación) — guía completa en [DOCUMENTACION.md](DOCUMENTACION.md)
- [🔐 Autenticación](#-autenticación)
- [🛠️ Scripts](#️-scripts)
- [🌐 Despliegue](#-despliegue)
- [📧 Sistema de Correos](#-sistema-de-correos)
- [📊 Datos de Prueba](#-datos-de-prueba)
- [📄 Licencia](#-licencia)
- [🌐 Enlaces del Proyecto](#-enlaces-del-proyecto)

---

## ✨ Características

**🎯 Gestión de Tareas**

- CRUD completo con prioridades y fechas límite
- Filtros avanzados y paginación cursor-based
- Vinculación con metas

**🎓 Sistema de Metas**

- Progreso automático basado en tareas y submetas
- Submetas (jerarquía de metas) con detección de ciclos
- Estados: activa, pausada y completada

**🏆 Logros y Gamificación**

- Logros configurables desde el panel de administración
- Desbloqueo automático por eventos (tareas, metas y rachas)
- Condiciones por franja horaria y logros Premium

**📊 Métricas Motivacionales**

- Sistema de rachas (streaks) y mejor racha
- Historial diario de actividad
- Dashboard de progreso

**🎨 Moodboards**

- Imágenes inspiracionales
- Subida de imágenes a Cloudinary

**🔔 Notificaciones**

- Notificaciones in-app y push (Web Push)
- Avisos programados por cron (vencimientos, rachas, resumen del día)
- Reintentos automáticos ante fallos

**💎 Suscripción Premium**

- Pago recurrente con Mercado Pago
- Funciones y logros exclusivos para usuarios Premium

**🛠️ Panel de Administración**

- Gestión de usuarios, logros y suscripciones

**🔐 Seguridad**

- Autenticación JWT en cookie HttpOnly + Bcrypt
- Login con Google
- Verificación de email y recuperación de contraseña
- Límite de intentos en endpoints de autenticación

**📧 Sistema de Emails**

- Templates HTML responsive
- Branding personalizado
- Variables dinámicas

---

## 🏗️ Arquitectura

### Stack Tecnológico

```
Backend:        Express.js v5.1.0
Base de Datos:  MongoDB (Mongoose v8.18.1)
Validación:     Zod
Autenticación:  JWT + Bcrypt, Google OAuth
Email:          Nodemailer v7.0.10
Imágenes:       Cloudinary
Push:           Web Push (VAPID)
Pagos:          Mercado Pago
Documentación:  Swagger UI + JSDoc
Code Style:     Prettier + ESLint
```

### Estructura del Proyecto

```
nuri-task-api/
├── config/             # Configuración de servicios externos (Cloudinary)
├── controllers/        # Controladores y rutas por módulo
├── services/           # Lógica de negocio
│   ├── cron/           # Ejecución de los jobs programados
│   └── helpers/        # Funciones puras reutilizadas por los servicios
├── models/             # Schemas de Mongoose + DTOs (Zod)
├── middlewares/        # Auth, rate limit, cron, suscripción y errores
├── routes/             # Registro central de rutas
├── resources/          # Templates de email y datos de prueba
├── public/             # Assets estáticos
└── swagger_output.json # Documentación API
```

### Patrón de Diseño - Arquitectura en Capas

```
┌──────────────────────┐
│   Controllers        │  ← HTTP Requests/Responses
├──────────────────────┤
│   Services           │  ← Lógica de negocio
├──────────────────────┤
│   Models             │  ← Validación y esquemas
├──────────────────────┤
│   MongoDB            │  ← Persistencia
└──────────────────────┘
```

---

## 🚀 Inicio Rápido

### Prerrequisitos

- Node.js v20+
- npm v10+
- MongoDB v6.0+ (local o cloud)

### Instalación

```bash
# 1. Clonar repositorio
git clone <repository-url>
cd nuri-task-api

# 2. Instalar dependencias
npm install

# 3. Configurar variables de entorno
cp .env.example .env
# Edita .env con tus valores

# 4. Iniciar servidor
npm start
```

El servidor estará disponible en `http://localhost:3000`

---

## ⚙️ Configuración

### Variables de Entorno

`cp .env.example .env` y reemplazá los `change-me`. El example **no** sirve para firmar JWT ni validar webhooks.

| Variable | Prod | Para qué |
|----------|------|----------|
| `MONGO_URI` | **obligatoria** (boot) | MongoDB |
| `JWT_SECRET` | **obligatoria** (boot; sin fallback) | Firma JWT |
| `PORT` | no (Vercel) | Puerto local |
| `NODE_ENV` | opcional | `development` expone `devToken` de reset |
| `FRONTEND_URL` | recomendada | CORS extra + links de mail |
| `API_URL` | recomendada | Back-url de Mercado Pago |
| `EMAIL_USER` / `EMAIL_PASSWORD` | registro / reset | SMTP (Gmail app password) |
| `EMAIL_SERVICE` `EMAIL_HOST` `EMAIL_PORT` `EMAIL_SECURE` `EMAIL_FROM_NAME` | opcional | SMTP; defaults Gmail |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | login Google | OAuth |
| `MP_ACCESS_TOKEN` | suscripciones | Checkout MP |
| `MP_WEBHOOK_SECRET` | **fail-closed** | Firma webhook; sin esto el webhook no valida |
| `MP_SUBSCRIPTION_AMOUNT` | opcional | Monto (default 15) |
| `CRON_SECRET` | **fail-closed** | Auth de `/api/cron/*` |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_EMAIL` | push | Web Push |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | imágenes | Cloudinary |

Vercel setea `VERCEL`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL`. No las pongas en `.env`.

### Configuración de Email (Gmail)

1. Activa **verificación en dos pasos** en Google
2. Genera **contraseña de aplicación**: https://myaccount.google.com/security
3. Usa esa contraseña en `EMAIL_PASSWORD`

> ⚠️ **Importante:** Para usar el servicio de recuperación de contraseña ("Me olvidé la contraseña"), se requiere una cuenta de Gmail con inicio de sesión de aplicación configurado. Es fundamental utilizar los datos especificados en el archivo `.env` con las credenciales correctas de Gmail.

### MongoDB

**Opción 1 - Local:**

```bash
mongod --dbpath=/ruta/a/tu/carpeta/datos
```

**Opción 2 - Cloud (MongoDB Atlas):**

1. Crea cuenta en [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)
2. Crea cluster gratuito
3. Obtén URI de conexión
4. Actualiza `MONGO_URI` en `.env`

---

## 📚 Documentación

La explicación de arquitectura, modelo de datos, endpoints reales, Zod, auth, reglas de negocio e integraciones está en **[DOCUMENTACION.md](DOCUMENTACION.md)**. Este README es el arranque rápido; aquel es la referencia para la tesis.

### Swagger UI

Documentación interactiva disponible en:

```
http://localhost:3000/api-docs
```

#### ⚠️ Solución de Problemas con Swagger en Vercel

Durante el despliegue en Vercel, `swagger-ui-express` presentaba problemas en entornos serverless (error: `SwaggerUIBundle is not defined`). La solución implementada fue servir Swagger UI como archivos estáticos locales en lugar de depender del paquete:

1. **Archivos estáticos versionados**: CSS, JS y assets de Swagger UI se obtuvieron del paquete oficial [swagger-ui-dist](https://www.npmjs.com/package/swagger-ui-dist) y se versionan en Git
2. **Servidos desde `public/`**: Los archivos se sirven estáticamente desde `public/swagger-ui/`
3. **JSON dinámico**: El `swagger.json` se genera y sirve dinámicamente desde Express
4. **Template personalizado**: Se utiliza el `index.html` oficial de [swagger-ui-dist](https://github.com/swagger-api/swagger-ui/blob/master/dist/index.html) adaptado para apuntar a nuestro endpoint `/api-docs/swagger.json`

Esta solución está basada en el enfoque documentado (https://www.linkedin.com/pulse/solving-swaggeruibundle-defined-error-express-swagger-kumar-singh-p71xc/) y garantiza compatibilidad con Vercel.

### Endpoints Principales

La lista completa, con parámetros, cuerpos y respuestas, está en Swagger (`/api-docs`) y en [DOCUMENTACION.md](DOCUMENTACION.md). Resumen por módulo:

| Módulo | Prefijo | Qué cubre |
|---|---|---|
| Usuarios y auth | `/api/users`, `/api/user`, `/api/auth/google` | Registro, login (email o Google), logout, verificación de email, recuperación y cambio de contraseña, perfil |
| Tareas | `/api/todos` | CRUD, completar, filtros y paginación |
| Metas | `/api/goals` | CRUD, submetas, pausar y reanudar, progreso |
| Logros | `/api/achievements`, `/api/user/achievements` | Catálogo, progreso del usuario y estadísticas |
| Métricas | `/api/metrics` | Racha actual y dashboard |
| Moodboard | `/api/moodboard` | Imágenes del tablero |
| Notificaciones | `/api/notifications`, `/api/push` | Notificaciones in-app y suscripciones push |
| Suscripción | `/api/subscription`, `/api/webhooks` | Alta y baja Premium, webhook de Mercado Pago |
| Administración | `/api/admin` | Gestión de usuarios, logros y suscripciones |
| Cron | `/api/cron` | Dispatcher horario de notificaciones (protegido con `CRON_SECRET`) |

---

## 🔐 Autenticación

### Sistema JWT

**Flujo:**

1. El usuario envía credenciales a `POST /api/users/login` (o su token de Google a `POST /api/auth/google`)
2. La API valida y genera un JWT
3. El JWT viaja en la cookie HttpOnly `nuri_auth`; como alternativa se acepta el header `Authorization: Bearer <token>`

### Recuperación de Contraseña

1. Usuario solicita: `POST /api/users/forgot-password`
2. Sistema envía email con token
3. Usuario resetea: `POST /api/users/reset-password`

---

## 🛠️ Scripts

```bash
# Desarrollo
npm start              # Iniciar servidor
npm run dev            # Modo desarrollo (con nodemon)

# Documentación
npm run swagger        # Generar Swagger

# Code Quality
npm run format         # Formatear con Prettier
npm run format:check   # Verificar formato
```

---

## 🌐 Despliegue

### Vercel (Recomendado)

```bash
# 1. Instalar CLI
npm install -g vercel

# 2. Login
vercel login

# 3. Desplegar
vercel

# 4. Configurar variables de entorno (todas las de .env.example que uses en prod)
vercel env add MONGO_URI
vercel env add JWT_SECRET
vercel env add FRONTEND_URL
vercel env add API_URL
vercel env add EMAIL_USER
vercel env add EMAIL_PASSWORD
vercel env add EMAIL_SERVICE
vercel env add EMAIL_FROM_NAME
vercel env add GOOGLE_CLIENT_ID
vercel env add GOOGLE_CLIENT_SECRET
vercel env add MP_ACCESS_TOKEN
vercel env add MP_WEBHOOK_SECRET
vercel env add MP_SUBSCRIPTION_AMOUNT
vercel env add CRON_SECRET
vercel env add VAPID_PUBLIC_KEY
vercel env add VAPID_PRIVATE_KEY
vercel env add VAPID_EMAIL
vercel env add CLOUDINARY_CLOUD_NAME
vercel env add CLOUDINARY_API_KEY
vercel env add CLOUDINARY_API_SECRET
```

---

## 📧 Sistema de Correos

### Templates Incluidos

- `resources/mail-template.html` - Recuperación de contraseña
- `resources/mail-template-confirmation.html` - Confirmación de cambios

### Variables Dinámicas

```html
${userName}
<!-- Nombre del usuario -->
${resetUrl}
<!-- URL de reseteo -->
${resetToken}
<!-- Token de recuperación -->
```

**Características:**

- ✅ Diseño responsive
- ✅ Branding Nuri Task
- ✅ HTML5 semántico
- ✅ Protección Prettier

---

## 📊 Datos de Prueba

Seed para **desarrollo local** en `resources/moongo-scripts/`. Nunca lo importes en producción.

Importá en este orden (los documentos se referencian por `_id`):

```bash
mongoimport --db nuri-task-db --collection users \
  --file resources/moongo-scripts/users-data.json --jsonArray

mongoimport --db nuri-task-db --collection goals \
  --file resources/moongo-scripts/goals-data.json --jsonArray

mongoimport --db nuri-task-db --collection todos \
  --file resources/moongo-scripts/todos-data.json --jsonArray

mongoimport --db nuri-task-db --collection metrics \
  --file resources/moongo-scripts/metrics-data.json --jsonArray

mongoimport --db nuri-task-db --collection moodboards \
  --file resources/moongo-scripts/moodboards-data.json --jsonArray

mongoimport --db nuri-task-db --collection achievements \
  --file resources/moongo-scripts/achievements-data.json --jsonArray
```

- Contraseña de todos los usuarios: `NuriSeed2026!`
- Admins: `leonardo@example.com` y `david@example.com`
- Premium: `david@example.com` y `maria@example.com`
- Las metas y tareas son de `juan@example.com`.
- Las fechas de las métricas son de fines de noviembre de 2026; la racha efectiva se reinicia si pasa más de un día sin actividad.

---

## 📄 Licencia

ISC License - Copyright (c) 2024 Leonardo Orellana

## 📚 Referencias y Documentación

Este proyecto se desarrolló basándose en documentación oficial y recursos de la comunidad:

### **Tecnologías Core**

- [Express.js](https://expressjs.com/) - Framework web para Node.js
- [MongoDB](https://www.mongodb.com/) - Base de datos NoSQL
- [Mongoose](https://mongoosejs.com/) - ODM para MongoDB
- [Zod](https://zod.dev/) - Schemas de validación de DTOs
- [JWT](https://jwt.io/) - Autenticación basada en tokens
- [Nodemailer](https://nodemailer.com/) - Servicio de envío de emails

### **Documentación API**

- [Swagger UI](https://swagger.io/) - Framework de documentación OpenAPI
- [swagger-ui-dist](https://github.com/swagger-api/swagger-ui/tree/master/dist) - Distribución de archivos estáticos de Swagger UI
- [swagger-autogen](https://github.com/davibaltar/swagger-autogen) - Generación automática de documentación Swagger

### **Despliegue en Vercel**

- [Vercel Documentation](https://vercel.com/docs) - Documentación oficial de Vercel
- [Vercel Environment Variables](https://vercel.com/docs/projects/environment-variables/system-environment-variables) - Variables de entorno del sistema
- [Vercel Build Step](https://vercel.com/docs/build-step) - Proceso de build en Vercel

### **Solución de Problemas**

- [Solving SwaggerUIBundle Error in Express](https://www.linkedin.com/pulse/solving-swaggeruibundle-defined-error-express-swagger-kumar-singh-p71xc/) - Artículo de Vishal Kumar Singh sobre cómo servir Swagger UI en entornos serverless

### **Mejores Prácticas**

- [Express Best Practices](https://expressjs.com/en/advanced/best-practice-security.html) - Seguridad en Express
- [MongoDB Schema Design](https://www.mongodb.com/docs/manual/core/data-modeling-introduction/) - Diseño de esquemas en MongoDB
- [Mongoose Middleware (Query Middleware)](https://mongoosejs.com/docs/middleware.html#types-of-middleware) - Pre-hooks de query utilizados para implementar borrado lógico (soft delete) con filtrado automático de registros eliminados

---

## 🌐 Enlaces del Proyecto

### Proyecto Desplegado en Vercel

- **Frontend:** https://nuri-task-app.vercel.app/login
- **Backend API:** https://nuri-task-api.vercel.app
- **Documentación API:** https://nuri-task-api.vercel.app/api-docs

### Repositorios en GitHub

- **Frontend:** https://github.com/leo2143/nuri-task-app
- **Backend:** https://github.com/leo2143/nuri-task-api

---

<div align="center">

**[⬆ Volver arriba](#-nuri-task-api)**

Hecho por Leonardo Orellana y Figueredo Sofia

</div>
