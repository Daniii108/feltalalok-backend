const express = require('express');
const { randomBytes } = require('node:crypto');
const { rateLimit } = require('express-rate-limit');
const { hashPassword, verifyPassword } = require('../utils/passwords');
const { clearSessionCookie, sessionOperation } = require('../utils/session');
const { logError } = require('../utils/logError');
const { requireCsrf } = require('../middleware/csrf');
const { normalizeUsername, parseRegistration } = require('../validators/registration');

function createAuthRouter({ getModels, sessionConfig, requireAuth, logger = console }) {
  const router = express.Router();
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
  const registrationLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Too many registration attempts. Try again later.' },
  });
  let userIndexPromise;

  async function register(req, res) {
    if (req.session?.user) {
      return res.status(409).json({ success: false, message: 'Already signed in.' });
    }
    const { username, password, errors } = parseRegistration(req.body);
    if (Object.keys(errors).length) {
      return res.status(400).json({ success: false, message: 'Invalid registration fields.', errors });
    }
    let stage = 'mongodb-connection';
    try {
      const { felhasznalok: users } = await getModels();
      stage = 'users-index';
      userIndexPromise ||= users.createIndexes().catch(error => {
        userIndexPromise = undefined;
        throw error;
      });
      await userIndexPromise;
      stage = 'users-read';
      if (await users.findOne({ username }).lean()) {
        return res.status(409).json({ success: false, message: 'Username is already taken.', errors: { username: 'Username is already taken.' } });
      }
      stage = 'password-hash';
      const passwordHash = await hashPassword(password);
      stage = 'users-create';
      // Public registration always creates a regular account, regardless of submitted roles.
      await users.create({ username, passwordHash, admim: false, createdAt: new Date() });
      return res.status(201).json({ success: true, username });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ success: false, message: 'Username is already taken.', errors: { username: 'Username is already taken.' } });
      }
      logError(logger, 'Registration', stage, error);
      return res.status(503).json({ success: false, message: 'Registration is temporarily unavailable.' });
    }
  }

  async function csrfToken(req, res) {
    res.set('Cache-Control', 'no-store');
    try {
      req.session.csrfToken ||= randomBytes(32).toString('hex');
      await sessionOperation(req, 'save');
      return res.json({ success: true, csrfToken: req.session.csrfToken });
    } catch (error) {
      logError(logger, 'CSRF session', 'session-save', error);
      req.session = null;
      return res.status(503).json({ success: false, message: 'Session service is temporarily unavailable.' });
    }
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
      stage = 'mongodb-connection';
      const { felhasznalok: users } = await getModels();
      stage = 'users-read';
      const user = await users.findOne({ username }).select('+passwordHash').lean();
      stage = 'password-verification';
      const matches = await verifyPassword(password, user?.passwordHash);
      if (!user || !matches) {
        return res.status(401).json({ success: false, message: 'Invalid username or password.' });
      }
      stage = 'session-regenerate';
      await sessionOperation(req, 'regenerate');
      req.session.user = { id: user._id.toString(), username: user.username, admim: user.admim === true };
      req.session.authenticatedAt = Date.now();
      req.session.csrfToken = randomBytes(32).toString('hex');
      stage = 'session-save';
      await sessionOperation(req, 'save');
      return res.json({ success: true, user: req.session.user, csrfToken: req.session.csrfToken });
    } catch (error) {
      logError(logger, 'Login', stage, error);
      // Do not let express-session auto-save a partially completed login.
      req.session = null;
      return res.status(503).json({ success: false, message: 'Login is temporarily unavailable.' });
    }
  }

  async function logout(req, res) {
    res.set('Cache-Control', 'no-store');
    try {
      await sessionOperation(req, 'destroy');
      clearSessionCookie(res, sessionConfig);
      return res.json({ success: true, message: 'Logged out.' });
    } catch (error) {
      logError(logger, 'Logout', 'session-destroy', error);
      return res.status(503).json({ success: false, message: 'Unable to log out. Please try again.' });
    }
  }

  router.get('/csrf-token', csrfLimit, csrfToken);
  router.post('/login', loginLimit, requireCsrf, login);
  router.post('/register', registrationLimit, requireCsrf, register);
  router.get('/me', requireAuth, (req, res) => {
    res.json({ success: true, user: req.user, csrfToken: req.session.csrfToken });
  });
  router.post('/logout', requireAuth, requireCsrf, logout);

  return router;
}

module.exports = { createAuthRouter };
