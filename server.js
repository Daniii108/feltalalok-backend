const express = require('express');
const { getMongoClient: defaultGetMongoClient } = require('./mongodb');
const { rateLimit } = require('express-rate-limit');
const { createAuth } = require('./auth');
const cors = require('cors');
const { getSessionConfig, createSessionMiddleware, createMongoSessionMiddleware } = require('./sessions');

function isBrowsableCollection(name) {
  return !['felhasznalok', 'sessions'].includes(name) && !name.startsWith('system.');
}

function createApp({ getMongoClient = defaultGetMongoClient, config = getSessionConfig(), sessionStore, logger = console } = {}) {
  const app = express();
  const { login, logout, csrfToken, requireAuth, requireCsrf } = createAuth(getMongoClient, logger, config);

  const csrfLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Too many session requests. Try again later.' },
  });
  const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Too many authentication attempts. Try again later.' },
  });

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);
  app.use(cors({
    origin: config.frontendOrigin || false,
    credentials: true,
    methods: ['GET', 'POST', 'HEAD', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  }));
  app.use(express.json({ limit: '16kb' }));

  app.get('/test', (req, res) => {
    res.json({
      success: true,
      message: 'Express backend is running!',
    });
  });

  app.get('/health', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const client = await getMongoClient();
      await client.db('feltalalok').command({ ping: 1 }, { maxTimeMS: 5000 });
      return res.json({ success: true, database: 'up' });
    } catch {
      return res.status(503).json({ success: false, database: 'unavailable' });
    }
  });

  // Registration is disabled. Only accounts already in feltalalok.felhasznalok can authenticate.
  // app.post('/register', register);

  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(sessionStore
    ? createSessionMiddleware(config, sessionStore)
    : createMongoSessionMiddleware(getMongoClient, config, logger));

  app.get('/csrf-token', csrfLimit, csrfToken);
  app.post('/login', loginLimit, requireCsrf, login);

  // Every route defined below this point requires authentication.
  app.use(requireAuth, requireCsrf);

  app.get('/me', (req, res) => {
    res.json({ success: true, user: req.user, csrfToken: req.session.csrfToken });
  });
  app.post('/logout', logout);

  app.get('/db', async (req, res) => {
    try {
      const client = await getMongoClient();
      const { databases } = await client.db('admin').admin().listDatabases({
        nameOnly: true,
        maxTimeMS: 10000,
      });

      res.json({ success: true, databases: databases.map((database) => database.name) });
    } catch {
      res.status(503).json({
        success: false,
        message: 'Unable to list MongoDB databases. Check credentials, network access, and database permissions.',
      });
    }
  });

  app.get('/collections', async (req, res) => {
    try {
      const client = await getMongoClient();
      const collections = await client.db('feltalalok')
        .listCollections({}, { nameOnly: true, maxTimeMS: 10000 })
        .toArray();

      res.json({
        success: true,
        database: 'feltalalok',
        collections: collections.map((collection) => collection.name).filter(isBrowsableCollection),
      });
    } catch {
      res.status(503).json({
        success: false,
        message: 'Unable to list MongoDB collections. Check credentials, network access, and database permissions.',
      });
    }
  });

  app.get('/collections/:collectionName', async (req, res) => {
    const { collectionName } = req.params;
    if (!isBrowsableCollection(collectionName)) {
      return res.status(404).json({ success: false, message: 'Collection not found.' });
    }
    const limit = req.query.limit === undefined ? 100 : Number(req.query.limit);
    const skip = req.query.skip === undefined ? 0 : Number(req.query.skip);

    if (
      (req.query.limit !== undefined && (typeof req.query.limit !== 'string' || !/^\d+$/.test(req.query.limit))) ||
      (req.query.skip !== undefined && (typeof req.query.skip !== 'string' || !/^\d+$/.test(req.query.skip))) ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
      !Number.isSafeInteger(skip) || skip < 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'limit must be an integer from 1 to 100, and skip must be a non-negative integer.',
      });
    }

    try {
      const client = await getMongoClient();
      const db = client.db('feltalalok');
      const collections = await db.listCollections(
        { name: collectionName },
        { nameOnly: true, maxTimeMS: 10000 },
      ).toArray();

      if (collections.length === 0) {
        return res.status(404).json({ success: false, message: 'Collection not found.' });
      }

      const documents = await db.collection(collectionName)
        .find({})
        .sort({ _id: 1 })
        .skip(skip)
        .limit(limit)
        .maxTimeMS(10000)
        .toArray();

      res.json({ success: true, database: 'feltalalok', collection: collectionName, documents, limit, skip });
    } catch {
      res.status(503).json({
        success: false,
        message: 'Unable to read MongoDB collection. Check credentials, network access, and database permissions.',
      });
    }
  });

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ success: false, message: 'Request body is too large.' });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ success: false, message: 'Invalid JSON body.' });
    }
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  });

  return app;
}

if (require.main === module) {
  const app = createApp();
  const port = process.env.PORT || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on port ${port}`);
  });
}

module.exports = { createApp };
