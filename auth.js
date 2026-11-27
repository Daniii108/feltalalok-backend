const { hashPassword, verifyPassword } = require('./passwords');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { SESSION_MAX_AGE, clearSessionCookie } = require('./sessions');

function normalizeUsername(username) {
  return typeof username === 'string' ? username.trim().toLowerCase() : '';
}

function validCredentials(username, password) {
  return /^[a-z0-9_-]{3,32}$/.test(username) &&
    typeof password === 'string' && password.length >= 15 && password.length <= 128;
}

function createAuth(getMongoClient, logger = console, sessionConfig) {
  let indexPromise;

  function logFailure(operation, stage, error) {
    // Log only diagnostic fields, never raw errors, credentials, or request bodies.
    const diagnostic = { stage };
    if (/^[A-Za-z]{1,80}$/.test(error?.name)) diagnostic.name = error.name;
    if (Number.isSafeInteger(error?.code) || /^[A-Z_]{1,40}$/.test(error?.code)) {
      diagnostic.code = error.code;
    }
    if (/^[A-Za-z]{1,40}$/.test(error?.syscall)) diagnostic.syscall = error.syscall;
    logger.error(`${operation} failed`, diagnostic);
  }

  async function getUsers(onStage, ensureIndex = false) {
    onStage('mongodb-connection');
    const client = await getMongoClient();
    const users = client.db('feltalalok').collection('felhasznalok');
    if (!ensureIndex) return users;
    onStage('users-index');
    if (!indexPromise) {
      // The database enforces uniqueness, including concurrent registrations.
      indexPromise = users.createIndex({ username: 1 }, { unique: true, name: 'unique_username' })
        .catch((error) => {
          indexPromise = undefined;
          throw error;
        });
    }
    await indexPromise;
    return users;
  }

  async function register(req, res) {
    res.set('Cache-Control', 'no-store');
    const username = normalizeUsername(req.body?.username);
    const password = req.body?.password;

    if (!validCredentials(username, password)) {
      return res.status(400).json({
        success: false,
        message: 'Username must be 3–32 letters, numbers, underscores, or hyphens. Password must be 15–128 characters.',
      });
    }

    let stage;
    try {
      const users = await getUsers((value) => { stage = value; }, true);
      stage = 'password-hashing';
      const passwordHash = await hashPassword(password);
      stage = 'users-insert';
      const { insertedId } = await users.insertOne({ username, passwordHash, admim: false, createdAt: new Date() });
      return res.status(201).json({ success: true, user: { id: insertedId.toString(), username } });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ success: false, message: 'Username is already registered.' });
      }
      logFailure('Registration', stage, error);
      return res.status(503).json({ success: false, message: 'Unable to register user. Please try again later.' });
    }
  }

  function unauthorized(res) {
    return res.status(401)
      .json({ success: false, message: 'Authentication required. Please log in.' });
  }

  function sessionOperation(req, operation) {
    return new Promise((resolve, reject) => {
      req.session[operation]((error) => error ? reject(error) : resolve());
    });
  }

  async function csrfToken(req, res) {
    res.set('Cache-Control', 'no-store');
    try {
      req.session.csrfToken ||= randomBytes(32).toString('hex');
      await sessionOperation(req, 'save');
      return res.json({ success: true, csrfToken: req.session.csrfToken });
    } catch (error) {
      logFailure('CSRF session', 'session-save', error);
      req.session = null;
      return res.status(503).json({ success: false, message: 'Session service is temporarily unavailable.' });
    }
  }

  function requireCsrf(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const token = req.get('X-CSRF-Token');
    const expected = req.session?.csrfToken;
    if (typeof token !== 'string' || typeof expected !== 'string' ||
        !/^[a-f0-9]{64}$/.test(token) || !/^[a-f0-9]{64}$/.test(expected) ||
        !timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(expected, 'hex'))) {
      return res.status(403).json({ success: false, message: 'Invalid or missing CSRF token.' });
    }
    return next();
  }

  async function login(req, res) {
    res.set('Cache-Control', 'no-store');
    const username = normalizeUsername(req.body?.username);
    const password = req.body?.password;
    if (!/^[a-z0-9_-]{3,32}$/.test(username) ||
        typeof password !== 'string' || password.length < 1 || password.length > 128) {
      return res.status(401).json({ success: false, message: 'Invalid username or password.' });
    }
    let stage;
    try {
      const users = await getUsers((value) => { stage = value; });
      stage = 'users-read';
      const user = await users.findOne({ username });
      stage = 'password-verification';
      const matches = await verifyPassword(password, user?.passwordHash);
      if (!user || !matches) {
        return res.status(401).json({ success: false, message: 'Invalid username or password.' });
      }
      stage = 'session-regenerate';
      await sessionOperation(req, 'regenerate');
      req.session.user = { id: user._id.toString(), username: user.username };
      req.session.authenticatedAt = Date.now();
      req.session.csrfToken = randomBytes(32).toString('hex');
      stage = 'session-save';
      await sessionOperation(req, 'save');
      return res.json({ success: true, user: req.session.user, csrfToken: req.session.csrfToken });
    } catch (error) {
      logFailure('Login', stage, error);
      // Do not let express-session auto-save a partially completed login.
      req.session = null;
      return res.status(503).json({ success: false, message: 'Login is temporarily unavailable.' });
    }
  }

  async function requireAuth(req, res, next) {
    res.set('Cache-Control', 'no-store');
    if (!req.session?.user) return unauthorized(res);
    const authenticatedAt = req.session.authenticatedAt;
    const age = Date.now() - authenticatedAt;
    if (!Number.isSafeInteger(authenticatedAt) || age < 0 || age >= SESSION_MAX_AGE) {
      try {
        await sessionOperation(req, 'destroy');
        clearSessionCookie(res, sessionConfig);
      } catch (error) {
        logFailure('Authentication', 'session-destroy', error);
        return res.status(503).json({ success: false, message: 'Session service is temporarily unavailable.' });
      }
      return unauthorized(res);
    }
    req.user = req.session.user;
    return next();
  }

  async function logout(req, res) {
    res.set('Cache-Control', 'no-store');
    try {
      await sessionOperation(req, 'destroy');
      clearSessionCookie(res, sessionConfig);
      return res.json({ success: true, message: 'Logged out.' });
    } catch (error) {
      logFailure('Logout', 'session-destroy', error);
      return res.status(503).json({ success: false, message: 'Unable to log out. Please try again.' });
    }
  }

  return { register, login, logout, csrfToken, requireAuth, requireCsrf };
}

module.exports = { createAuth };
