// server.js
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '.env') });
require('express-async-errors');

const { apiLimiter } = require('./middlewares/rateLimit');
const { csrfProtection } = require('./middlewares/csrf');
const { logger, requestLogger } = require('./utils/logger');
const AppError = require('./utils/AppError');
const openApiSpec = require('./docs/openapi');

const app = express();

const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  process.env.FRONTEND_URL,
  process.env.VERCEL_FRONTEND_URL,
].filter(Boolean);

// CORS
const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new AppError(403, `CORS blocked origin: ${origin}`, 'CORS_BLOCKED'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id'],
  credentials: true,
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Structured request logging + request IDs
app.use(requestLogger);

// Security headers via helmet with sensible CSP
app.disable('x-powered-by');
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        connectSrc: ["'self'", ...allowedOrigins],
        frameAncestors: ["'none'"],
      },
    },
  })
);

// Body parsers
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// OpenAPI / Swagger UI documentation
app.get('/api/docs.json', (req, res) => res.json(openApiSpec));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

// Global API rate limiter & CSRF protection
app.use('/api', apiLimiter);
app.use('/api', csrfProtection(allowedOrigins));

// Routes (uploads are served exclusively via authenticated /api/issues/:id/media/:filename)
app.use('/api/auth', require('./routes/auth'));
app.use('/api/issues', require('./routes/issues'));
app.use('/api/confirmations', require('./routes/confirmations'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/department', require('./routes/department'));
app.use('/api/notifications', require('./routes/notifications'));

// Health check with DB connectivity status
app.get('/api/health', async (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  const payload = {
    status: dbReady ? 'OK' : 'DEGRADED',
    db: dbReady ? 'connected' : 'disconnected',
    message: 'Civic Issue System API is running',
    requestId: req.id,
  };
  res.status(dbReady ? 200 : 503).json(payload);
});

// Centralized error handler
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  let status = err.statusCode || err.status || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'Internal server error';

  if (err.code === 11000) {
    status = 409;
    code = 'DUPLICATE_RECORD';
    message = 'Record already exists';
  } else if (
    err.name === 'ValidationError' ||
    err.name === 'CastError' ||
    err.name === 'MulterError'
  ) {
    status = 400;
    code = 'BAD_REQUEST';
  } else if (String(err.message || '').startsWith('CORS blocked')) {
    status = 403;
    code = 'CORS_BLOCKED';
  }

  if (status >= 500) {
    logger.error({ err, requestId: req.id }, 'unhandled_server_error');
    message = 'Internal server error';
  }

  res.status(status).json({
    success: false,
    code,
    message,
    requestId: req.id,
    ...(err.details ? { details: err.details } : {}),
  });
});

const getSafeMongoInfo = (uri) => {
  try {
    const parsed = new URL(uri);
    return {
      host: parsed.host,
      database: parsed.pathname.replace('/', '') || '(default)',
    };
  } catch {
    return { host: 'unknown', database: 'unknown' };
  }
};

async function startServer() {
  const PORT = process.env.PORT || 5000;
  const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;

  const missing = [];
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    missing.push('JWT_SECRET (32+ characters)');
  }
  if (!MONGO_URI) {
    missing.push('MONGO_URI (or MONGODB_URI)');
  }
  if (missing.length > 0) {
    logger.error({ missing }, 'startup_missing_required_env');
    process.exit(1);
  }
  if (!process.env.GEMINI_API_KEY) {
    logger.warn('GEMINI_API_KEY is not set; AI classification will fall back to manual review');
  }

  await mongoose.connect(MONGO_URI);
  const mongoInfo = getSafeMongoInfo(MONGO_URI);
  logger.info({ host: mongoInfo.host, database: mongoose.connection.name || mongoInfo.database }, 'mongodb_connected');

  return app.listen(PORT, () => {
    logger.info({ port: PORT }, 'server_started');
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    logger.error({ err }, 'mongodb_connection_error');
    process.exit(1);
  });
}

module.exports = { app, startServer };
