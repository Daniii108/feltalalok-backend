function parseMessage(body) {
  const fields = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const message = typeof fields.message === 'string' ? fields.message.trim() : '';
  const errors = {};
  if (!message) errors.message = 'Message is required.';
  else if (message.length > 2000) errors.message = 'Message must not exceed 2000 characters.';
  return { message, errors };
}

module.exports = { parseMessage };
