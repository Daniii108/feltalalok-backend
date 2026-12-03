const recordTypes = {
  kutato: { key: 'fkod', label: 'nev', link: 'tkod', related: 'talalmany' },
  talalmany: { key: 'tkod', label: 'talnev', link: 'fkod', related: 'kutato' },
};

function parseRecord(type, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { key, label } = recordTypes[type];
  const text = typeof body[label] === 'string' ? body[label].trim() : '';
  if (!Number.isSafeInteger(body[key]) || body[key] < 1 || !text || text.length > 300) return null;
  const record = { [key]: body[key], [label]: text };
  if (type === 'kutato') {
    const year = new Date().getFullYear();
    const validBirthYear = Number.isInteger(body.szul) && body.szul >= 1 && body.szul <= year;
    const validDeathYear = body.meghal === null || (
      Number.isInteger(body.meghal) && body.meghal >= body.szul && body.meghal <= year
    );
    if (!validBirthYear || !validDeathYear) return null;
    record.szul = body.szul;
    record.meghal = body.meghal;
  }
  if (!Array.isArray(body.connections) || body.connections.some(code => !Number.isSafeInteger(code) || code < 1)) return null;
  return { record, connections: [...new Set(body.connections)] };
}

module.exports = { recordTypes, parseRecord };
