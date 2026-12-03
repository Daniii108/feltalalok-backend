function normalizeUsername(username) {
  return typeof username === 'string' ? username.trim().toLowerCase() : '';
}

function parseRegistration(body) {
  const fields = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const username = normalizeUsername(fields.username);
  const password = fields.password;
  const errors = {};
  if (!username) errors.username = 'Username is required.';
  else if (!/^[a-z0-9_-]{3,32}$/.test(username)) errors.username = 'Username must contain 3 to 32 letters, numbers, underscores or hyphens.';
  if (typeof password !== 'string' || !password) errors.password = 'Password is required.';
  else if (password.length < 8 || password.length > 128 || !password.trim()) errors.password = 'Password must contain 8 to 128 characters and not only whitespace.';
  if (typeof fields.passwordConfirmation !== 'string' || !fields.passwordConfirmation) errors.passwordConfirmation = 'Password confirmation is required.';
  else if (fields.passwordConfirmation !== password) errors.passwordConfirmation = 'Passwords do not match.';
  return { username, password, errors };
}

module.exports = { normalizeUsername, parseRegistration };
