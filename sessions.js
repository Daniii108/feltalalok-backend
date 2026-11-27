const path = require('node:path');
const { createHash } = require('node:crypto');
const dotenv = require('dotenv');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');

dotenv.config({ path: path.join(__dirname, '.env'), quiet: true });

const SESSION_MAX_AGE = 8 * 60 * 60 * 1000;

function getSessionConfig(env = process.env) {
  const secret = env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('Set SESSION_SECRET to at least 32 random characters in .env or the environment.');
  }
  const secure = env.NODE_ENV === 'production';
  const sameSite = env.SESSION_SAME_SITE || 'lax';
  if (!['lax', 'strict', 'none'].includes(sameSite) || (sameSite === 'none' && !secure)) {
    throw new Error('SESSION_SAME_SITE must be lax or strict, or none with NODE_ENV=production and HTTPS.');
  }
  let frontendOrigin;
  if (env.FRONTEND_ORIGIN) {
    const url = new URL(env.FRONTEND_ORIGIN);
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== env.FRONTEND_ORIGIN) {
      throw new Error('FRONTEND_ORIGIN must be a single HTTP(S) origin without a trailing slash.');
    }
    frontendOrigin = url.origin;
  }
  const trustProxyHops = env.TRUST_PROXY_HOPS === undefined ? 0 : Number(env.TRUST_PROXY_HOPS);
  if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 10) {
    throw new Error('TRUST_PROXY_HOPS must be an integer from 0 to 10.');
  }
  return {
    secret, frontendOrigin, trustProxyHops,
    cookieName: secure ? '__Host-session' : 'session',
    cookie: { httpOnly: true, secure, sameSite, path: '/', maxAge: SESSION_MAX_AGE },
  };
}

function clearSessionCookie(res, config) {
  const { maxAge, ...options } = config.cookie;
  res.clearCookie(config.cookieName, options);
}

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
    await client.db('feltalalok').collection('sessions').createIndex(
      { expires: 1 }, { expireAfterSeconds: 0 },
    );
    const store = MongoStore.create({
      client,
      dbName: 'feltalalok',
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

module.exports = {
  SESSION_MAX_AGE, getSessionConfig, clearSessionCookie,
  createSessionMiddleware, createMongoSessionMiddleware,
};
