const { timingSafeEqual } = require('node:crypto');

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

module.exports = { requireCsrf };
