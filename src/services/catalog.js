const { recordTypes } = require('../validators/catalog');

function createCatalogService(getModels) {
  let indexPromise;

  async function ensureIndexes(models) {
    if (!indexPromise) {
      indexPromise = Promise.all([
        models.kutato.createIndexes(),
        models.talalmany.createIndexes(),
        models.kapcsol.createIndexes(),
      ]).catch(error => {
        indexPromise = undefined;
        throw error;
      });
    }
    await indexPromise;
  }

  async function getCatalog() {
    const models = await getModels();
    const [kutato, talalmany, kapcsol] = await Promise.all([
      models.kutato.find({}).sort({ nev: 1 }).maxTimeMS(10000).lean(),
      models.talalmany.find({}).sort({ talnev: 1 }).maxTimeMS(10000).lean(),
      models.kapcsol.find({}).sort({ tkod: 1 }).maxTimeMS(10000).lean(),
    ]);
    return { kutato, talalmany, kapcsol };
  }

  async function saveRecord({ type, action, code, record, connections = [] }) {
    const models = await getModels();
    const model = models[type];
    const { key, link, related } = recordTypes[type];

    if (record) await new model(record).validate();
    await ensureIndexes(models);
    const session = await model.db.startSession();

    try {
      // Save the record and its links together, so a failed change leaves both intact.
      await session.withTransaction(async () => {
        const options = { session, runValidators: true };
        if (action !== 'create') {
          const existing = await model.findOne({ [key]: code }).session(session).lean();
          if (!existing) {
            throw Object.assign(new Error('Record not found.'), { status: 404 });
          }
        }

        if (connections.length > 0) {
          // Updating the linked records makes concurrent deletes conflict with this transaction.
          const result = await models[related].updateMany(
            { [link]: { $in: connections } },
            { $inc: { _linkVersion: 1 } },
            options,
          );
          if (result.matchedCount !== connections.length) {
            throw Object.assign(new Error('A linked researcher or invention no longer exists.'), { status: 400 });
          }
        }

        if (action === 'create') {
          await model.create([record], { session });
        } else if (action === 'update') {
          await model.updateOne(
            { [key]: code },
            { $set: record, $inc: { _linkVersion: 1 } },
            options,
          );
        } else if (action === 'delete') {
          await model.deleteOne({ [key]: code }, options);
        }

        await models.kapcsol.deleteMany({ [key]: code }, options);
        if (connections.length > 0) {
          const links = connections.map(value => ({ [key]: code, [link]: value }));
          await models.kapcsol.insertMany(links, options);
        }
      });
    } finally {
      await session.endSession();
    }
  }

  return { getCatalog, saveRecord };
}

module.exports = { createCatalogService };
