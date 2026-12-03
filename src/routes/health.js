const express = require('express');
const { DATABASE_NAME } = require('../config/environment');

function createHealthRouter(getMongoClient) {
  const router = express.Router();

  router.get('/test', (req, res) => {
    res.json({
      success: true,
      message: 'Express backend is running!',
    });
  });

  router.get('/health', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const client = await getMongoClient();
      await client.db(DATABASE_NAME).command({ ping: 1 }, { maxTimeMS: 5000 });
      return res.json({ success: true, database: 'up' });
    } catch {
      return res.status(503).json({ success: false, database: 'unavailable' });
    }
  });

  return router;
}

module.exports = { createHealthRouter };
