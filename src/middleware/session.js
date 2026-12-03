const { createHash } = require('node:crypto');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const { SESSION_MAX_AGE } = require('../config/session');
const { DATABASE_NAME } = require('../config/environment');

function unavailable(res) {
  res.set('Cache-Control', 'no-store');
  return res.status(503).json({ success: false, message: 'Session service is temporarily unavailable.' });
}

function createSessionMiddleware(config, store) {
  const middleware = session({
    name: config.cookieName,
    secret: config.secret,
    store,
    resave: false,
    saveUninitialized: false,
    rolling: false,
    cookie: config.cookie,
  });
  return (req, res, next) => middleware(req, res, (error) => {
    if (error) return unavailable(res);
    return next();
  });
}

function createMongoSessionMiddleware(getMongoClient, config, logger = console) {
  let middlewarePromise;

  async function initialize() {
    const client = await getMongoClient();
    // Await index setup explicitly so failures are caught and can be retried.
    await client.db(DATABASE_NAME).collection('sessions').createIndex(
      { expires: 1 }, { expireAfterSeconds: 0 },
    );
    const store = MongoStore.create({
      client,
      dbName: DATABASE_NAME,
      collectionName: 'sessions',
      ttl: SESSION_MAX_AGE / 1000,
      autoRemove: 'disabled', // The TTL index above handles cleanup.
      transformId: (id) => createHash('sha256').update(id).digest('hex'),
    });
    store.on('error', () => logger.error('MongoDB session store failed.'));
    return createSessionMiddleware(config, store);
  }

  return async (req, res, next) => {
    try {
      middlewarePromise ||= initialize().catch((error) => {
        middlewarePromise = undefined;
        throw error;
      });
      const middleware = await middlewarePromise;
      return middleware(req, res, next);
    } catch {
      logger.error('Unable to initialize MongoDB sessions. Check connectivity and sessions collection permissions.');
      return unavailable(res);
    }
  };
}

module.exports = { createSessionMiddleware, createMongoSessionMiddleware };
