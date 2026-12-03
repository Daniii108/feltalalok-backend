const fs = require('node:fs/promises');
const path = require('node:path');
const { closeMongoConnection } = require('../src/config/database');
const { getModels } = require('../src/models');

const schemas = {
  kapcsol: { fields: ['tkod', 'fkod'], numbers: ['tkod', 'fkod'], keys: ['tkod', 'fkod'] },
  kutato: { fields: ['fkod', 'nev', 'szul', 'meghal'], numbers: ['fkod', 'szul', 'meghal'], keys: ['fkod'] },
  talalmany: { fields: ['tkod', 'talnev'], numbers: ['tkod'], keys: ['tkod'] },
};

async function readCollection(name, schema) {
  const bytes = await fs.readFile(path.join(__dirname, '..', 'data', `${name}.txt`));
  // The source files use Windows-1250, including Hungarian accented letters.
  const lines = new TextDecoder('windows-1250').decode(bytes).split(/\r?\n/);
  const header = lines.shift().replace(/^\uFEFF/, '').split('\t');
  if (header.join('\t') !== schema.fields.join('\t')) {
    throw new Error(`Unexpected header in ${name}.txt`);
  }

  return lines.flatMap((line, index) => {
    if (!line.trim()) return [];
    const values = line.split('\t');
    if (values.length !== header.length) {
      throw new Error(`Unexpected field count in ${name}.txt at line ${index + 2}`);
    }
    const document = Object.fromEntries(header.map((field, column) => {
      const value = values[column].trim();
      if (!schema.numbers.includes(field)) return [field, value];
      if (field === 'meghal' && value === '') return [field, null];
      if (!/^-?\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
        throw new Error(`Invalid ${field} in ${name}.txt at line ${index + 2}`);
      }
      return [field, Number(value)];
    }));
    return [document];
  });
}

async function uploadFeltalalok() {
  // Parse every file before connecting; validate all documents before any writes.
  const collections = await Promise.all(Object.entries(schemas).map(async ([name, schema]) => ({
    name,
    schema,
    documents: await readCollection(name, schema),
  })));

  try {
    const models = await getModels();
    for (const { name, documents } of collections) {
      await Promise.all(documents.map(document => new models[name](document).validate()));
    }
    for (const { name, schema, documents } of collections) {
      const model = models[name];
      await model.createIndexes();
      if (!documents.length) continue;
      // Upserts generate standard MongoDB ObjectIds and retain them on reruns.
      const result = await model.bulkWrite(documents.map((document) => ({
        updateOne: {
          filter: Object.fromEntries(schema.keys.map((key) => [key, document[key]])),
          update: { $set: document },
          upsert: true,
        },
      })));
      console.log(`feltalalok.${name}: ${result.upsertedCount} inserted, ${result.matchedCount} matched.`);
    }
  } finally {
    await closeMongoConnection();
  }
}

if (require.main === module) {
  uploadFeltalalok().catch(() => {
    console.error('Unable to import feltalalok. Check the data files, MongoDB configuration, connectivity, and write permissions.');
    process.exitCode = 1;
  });
}

module.exports = { readCollection, uploadFeltalalok, schemas };
