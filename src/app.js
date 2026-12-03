const express = require('express');
const cors = require('cors');
const { getMongoClient: defaultGetMongoClient } = require('./config/database');
const { getModels: defaultGetModels } = require('./models');
const { getSessionConfig } = require('./config/session');
const { createSessionMiddleware, createMongoSessionMiddleware } = require('./middleware/session');
const { createAuthMiddleware } = require('./middleware/auth');
const { requireCsrf } = require('./middleware/csrf');
const { errorHandler } = require('./middleware/errorHandler');
const { createHealthRouter } = require('./routes/health');
const { createAuthRouter } = require('./routes/auth');
const { createCatalogRouter, createCatalogReadRouter } = require('./routes/catalog');
const { createDatabaseRouter } = require('./routes/database');
const { createMessagesRouter } = require('./routes/messages');

function createApp({
  getMongoClient = defaultGetMongoClient,
  getModels = defaultGetModels,
  config = getSessionConfig(),
  sessionStore,
  logger = console,
} = {}) {
  const app = express();
  const requireAuth = createAuthMiddleware(getModels, config, logger);

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);
  app.use(cors({
    origin: config.frontendOrigin || false,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'HEAD', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  }));
  app.use(express.json({ limit: '16kb' }));
  app.use(createHealthRouter(getMongoClient));

  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  // Public catalog reads do not depend on a session or its backing store.
  app.use(createCatalogReadRouter(getModels));
  app.use(sessionStore
    ? createSessionMiddleware(config, sessionStore)
    : createMongoSessionMiddleware(getMongoClient, config, logger));
  app.use(createAuthRouter({ getModels, sessionConfig: config, requireAuth, logger }));
  app.use(createMessagesRouter(getMongoClient, requireAuth));

  // Everything below this point requires a login, and writes also require CSRF.
  app.use(requireAuth, requireCsrf);
  app.use(createCatalogRouter(getModels));
  app.use(createDatabaseRouter(getMongoClient, getModels));
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
