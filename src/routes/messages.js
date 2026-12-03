const express = require('express');
const { ObjectId } = require('mongodb');
const { DATABASE_NAME } = require('../config/environment');
const { requireCsrf } = require('../middleware/csrf');
const { parseMessage } = require('../validators/messages');

function createMessagesRouter(getMongoClient, requireAuth) {
  const router = express.Router();
  async function collection() {
    return (await getMongoClient()).db(DATABASE_NAME).collection('uzenetek');
  }

  router.post('/messages', requireCsrf, async (req, res) => {
    const { message, errors } = parseMessage(req.body);
    if (Object.keys(errors).length) {
      return res.status(400).json({ success: false, message: 'Invalid message fields.', errors });
    }
    try {
      // Persist only the validated message.
      // The MongoDB driver supplies the document's _id.
      await (await collection()).insertOne({ message });
      return res.status(201).json({ success: true });
    } catch {
      return res.status(503).json({ success: false, message: 'Unable to send message. Please try again.' });
    }
  });

  router.get('/messages', requireAuth, async (req, res) => {
    try {
      const messages = await (await collection()).find({}, { projection: { message: 1 } }).sort({ _id: -1 }).maxTimeMS(10000).toArray();
      return res.json({ success: true, messages });
    } catch {
      return res.status(503).json({ success: false, message: 'Unable to load messages. Please try again.' });
    }
  });

  router.get('/messages/:id', requireAuth, async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }
    try {
      const message = await (await collection()).findOne({ _id: new ObjectId(req.params.id) }, { projection: { message: 1 }, maxTimeMS: 10000 });
      if (!message) return res.status(404).json({ success: false, message: 'Message not found.' });
      return res.json({ success: true, message });
    } catch {
      return res.status(503).json({ success: false, message: 'Unable to load messages. Please try again.' });
    }
  });

  return router;
}

module.exports = { createMessagesRouter };
