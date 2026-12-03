const express = require('express');
const { requireAdmin } = require('../middleware/auth');
const { createCatalogService } = require('../services/catalog');
const { recordTypes, parseRecord } = require('../validators/catalog');

function createCatalogReadRouter(getModels) {
  const router = express.Router();
  const catalog = createCatalogService(getModels);

  router.get('/feltalalok', async (req, res) => {
    try {
      const data = await catalog.getCatalog();
      res.json({ success: true, ...data });
    } catch {
      res.status(503).json({ success: false, message: 'Unable to load researchers and inventions.' });
    }
  });

  return router;
}

function createCatalogRouter(getModels) {
  const router = express.Router();
  const catalog = createCatalogService(getModels);

  // Only inventions may be changed through the application.
  function changeRecord(type, action) {
    return async (req, res) => {
      const { key } = recordTypes[type];
      const parsed = action === 'delete' ? null : parseRecord(type, req.body);
      const code = action === 'create' ? parsed?.record[key] : Number(req.params.code);
      const invalidCode = !Number.isSafeInteger(code) || code < 1;
      const invalidFields = action !== 'delete' && (!parsed || parsed.record[key] !== code);
      if (invalidCode || invalidFields) {
        return res.status(400).json({
          success: false,
          message: 'Provide a positive numeric code, valid fields, and an array of connection codes. Codes cannot be changed.',
        });
      }

      try {
        await catalog.saveRecord({
          type, action, code,
          record: parsed?.record,
          connections: parsed?.connections,
        });
        return res.status(action === 'create' ? 201 : 200).json({ success: true });
      } catch (error) {
        if (error.code === 11000) {
          return res.status(409).json({ success: false, message: 'This numeric code already exists.' });
        }
        if (error.status === 400 || error.status === 404) {
          return res.status(error.status).json({ success: false, message: error.message });
        }
        if (['ValidationError', 'CastError', 'StrictModeError'].includes(error.name)) {
          return res.status(400).json({ success: false, message: 'Invalid record fields.' });
        }
        return res.status(503).json({ success: false, message: 'Unable to save changes. Please try again.' });
      }
    };
  }

  function rejectResearcherWrite(req, res) {
    return res.status(403).json({ success: false, message: 'Researchers are read-only.' });
  }

  router.post('/kutato', rejectResearcherWrite);
  router.put('/kutato/:code', rejectResearcherWrite);
  router.delete('/kutato/:code', rejectResearcherWrite);
  router.post('/talalmany', requireAdmin, changeRecord('talalmany', 'create'));
  router.put('/talalmany/:code', requireAdmin, changeRecord('talalmany', 'update'));
  router.delete('/talalmany/:code', requireAdmin, changeRecord('talalmany', 'delete'));

  return router;
}

module.exports = { createCatalogRouter, createCatalogReadRouter };
