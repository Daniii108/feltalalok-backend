function clearSessionCookie(res, config) {
  const { maxAge, ...options } = config.cookie;
  res.clearCookie(config.cookieName, options);
}

function sessionOperation(req, operation) {
  return new Promise((resolve, reject) => {
    req.session[operation](error => error ? reject(error) : resolve());
  });
}

module.exports = { clearSessionCookie, sessionOperation };
