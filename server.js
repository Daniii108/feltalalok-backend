const express = require('express');
const { getMongoClient } = require('./mongodb');

const app = express();
const port = process.env.PORT || 3000;

app.disable('x-powered-by');
app.use(express.json());

app.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Express backend is running!',
  });
});

app.get('/db', async (req, res) => {
  try {
    const client = await getMongoClient();
    const { databases } = await client.db('admin').admin().listDatabases({
      nameOnly: true,
      maxTimeMS: 10000,
    });

    res.json({ success: true, databases: databases.map((database) => database.name) });
  } catch {
    res.status(503).json({
      success: false,
      message: 'Unable to list MongoDB databases. Check credentials, network access, and database permissions.',
    });
  }
});

app.get('/collections', async (req, res) => {
  try {
    const client = await getMongoClient();
    const collections = await client.db('sample_mflix')
      .listCollections({}, { nameOnly: true, maxTimeMS: 10000 })
      .toArray();

    res.json({
      success: true,
      database: 'sample_mflix',
      collections: collections.map((collection) => collection.name),
    });
  } catch {
    res.status(503).json({
      success: false,
      message: 'Unable to list MongoDB collections. Check credentials, network access, and database permissions.',
    });
  }
});

app.get('/collections/:collectionName', async (req, res) => {
  const { collectionName } = req.params;
  const limit = req.query.limit === undefined ? 100 : Number(req.query.limit);
  const skip = req.query.skip === undefined ? 0 : Number(req.query.skip);

  if (
    (req.query.limit !== undefined && (typeof req.query.limit !== 'string' || !/^\d+$/.test(req.query.limit))) ||
    (req.query.skip !== undefined && (typeof req.query.skip !== 'string' || !/^\d+$/.test(req.query.skip))) ||
    !Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
    !Number.isSafeInteger(skip) || skip < 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'limit must be an integer from 1 to 100, and skip must be a non-negative integer.',
    });
  }

  try {
    const client = await getMongoClient();
    const db = client.db('sample_mflix');
    const collections = await db.listCollections(
      { name: collectionName },
      { nameOnly: true, maxTimeMS: 10000 },
    ).toArray();

    if (collections.length === 0) {
      return res.status(404).json({ success: false, message: 'Collection not found.' });
    }

    const documents = await db.collection(collectionName)
      .find({})
      .sort({ _id: 1 })
      .skip(skip)
      .limit(limit)
      .maxTimeMS(10000)
      .toArray();

    res.json({ success: true, database: 'sample_mflix', collection: collectionName, documents, limit, skip });
  } catch {
    res.status(503).json({
      success: false,
      message: 'Unable to read MongoDB collection. Check credentials, network access, and database permissions.',
    });
  }
});

if (require.main === module) {
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on port ${port}`);
  });
}

module.exports = app;
