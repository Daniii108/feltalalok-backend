const { SESSION_MAX_AGE } = require('../config/session');
const { clearSessionCookie, sessionOperation } = require('../utils/session');
const { logError } = require('../utils/logError');

function requireAdmin(req, res, next) {
  if (req.user?.admim !== true) {
    return res.status(403).json({ success: false, message: 'Only administrators can change records.' });
  }
  return next();
}

function createAuthMiddleware(getModels, sessionConfig, logger = console) {
  function unauthorized(res) {
    return res.status(401)
      .json({ success: false, message: 'Authentication required. Please log in.' });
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
        logError(logger, 'Authentication', 'session-destroy', error);
        return res.status(503).json({ success: false, message: 'Session service is temporarily unavailable.' });
      }
      return unauthorized(res);
    }
    try {
      const { felhasznalok: users } = await getModels();
      const user = await users.findOne({ username: req.session.user.username }).lean();
      if (!user || user._id.toString() !== req.session.user.id) return unauthorized(res);
      req.user = { id: user._id.toString(), username: user.username, admim: user.admim === true };
      req.session.user = req.user;
      return next();
    } catch (error) {
      logError(logger, 'Authentication', 'users-read', error);
      return res.status(503).json({ success: false, message: 'Authentication is temporarily unavailable.' });
    }
  }

  return requireAuth;
}

module.exports = { createAuthMiddleware, requireAdmin };
