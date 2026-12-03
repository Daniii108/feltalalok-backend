const express = require('express');
const { DATABASE_NAME } = require('../config/environment');

function isBrowsableCollection(name) {
  return ['kutato', 'talalmany', 'kapcsol'].includes(name);
}

function createDatabaseRouter(getMongoClient, getModels) {
  const router = express.Router();

  router.get('/db', async (req, res) => {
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

  router.get('/collections', async (req, res) => {
    try {
      const client = await getMongoClient();
      const collections = await client.db(DATABASE_NAME)
        .listCollections({}, { nameOnly: true, maxTimeMS: 10000 })
        .toArray();

      res.json({
        success: true,
        database: DATABASE_NAME,
        collections: collections.map((collection) => collection.name).filter(isBrowsableCollection),
      });
    } catch {
      res.status(503).json({
        success: false,
        message: 'Unable to list MongoDB collections. Check credentials, network access, and database permissions.',
      });
    }
  });

  router.get('/collections/:collectionName', async (req, res) => {
    const { collectionName } = req.params;
    if (!isBrowsableCollection(collectionName)) {
      return res.status(404).json({ success: false, message: 'Collection not found.' });
    }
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
      const db = client.db(DATABASE_NAME);
      const collections = await db.listCollections(
        { name: collectionName },
        { nameOnly: true, maxTimeMS: 10000 },
      ).toArray();

      if (collections.length === 0) {
        return res.status(404).json({ success: false, message: 'Collection not found.' });
      }

      const models = await getModels();
      if (!models[collectionName] || collectionName === 'felhasznalok') {
        return res.status(404).json({ success: false, message: 'Collection not found.' });
      }
      const documents = await models[collectionName].find({})
        .sort({ _id: 1 })
        .skip(skip)
        .limit(limit)
        .maxTimeMS(10000)
        .lean();

      res.json({ success: true, database: DATABASE_NAME, collection: collectionName, documents, limit, skip });
    } catch {
      res.status(503).json({
        success: false,
        message: 'Unable to read MongoDB collection. Check credentials, network access, and database permissions.',
      });
    }
  });

  return router;
}

module.exports = { createDatabaseRouter };
