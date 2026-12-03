require('./environment');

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

module.exports = { SESSION_MAX_AGE, getSessionConfig };
