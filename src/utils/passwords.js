const { randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const deriveKey = promisify(scrypt);
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const prefix = 'scrypt$32768$8$3';
const dummyHash = `${prefix}$${'00'.repeat(16)}$${'00'.repeat(64)}`;

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, 64, options);
  return `${prefix}$${salt.toString('hex')}$${key.toString('hex')}`;
}

async function verifyPassword(password, passwordHash) {
  const validHash = typeof passwordHash === 'string' &&
    /^scrypt\$32768\$8\$3\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(passwordHash);
  // Unknown users still perform the same expensive password verification.
  const parts = (validHash ? passwordHash : dummyHash).split('$');
  const key = await deriveKey(password, Buffer.from(parts[4], 'hex'), 64, options);
  const matches = timingSafeEqual(key, Buffer.from(parts[5], 'hex'));
  return validHash && matches;
}

module.exports = { hashPassword, verifyPassword };
