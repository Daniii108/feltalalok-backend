const path = require('node:path');
const dotenv = require('dotenv');
const { MongoClient } = require('mongodb');

dotenv.config({ path: path.join(__dirname, '.env'), quiet: true });

let connectionPromise;

function getMongoClient() {
  if (!connectionPromise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error('MONGODB_URI is required in .env or the environment');
    }

    const options = { serverSelectionTimeoutMS: 10000 };
    const username = process.env.MONGODB_USERNAME;
    const password = process.env.MONGODB_PASSWORD;
    if (username && password) {
      options.auth = { username, password };
    }

    const client = new MongoClient(uri, options);
    connectionPromise = client.connect().catch(async (error) => {
      await client.close().catch(() => {});
      connectionPromise = undefined;
      throw error;
    });
  }

  return connectionPromise;
}

async function closeMongoConnection() {
  if (connectionPromise) {
    const client = await connectionPromise;
    await client.close();
    connectionPromise = undefined;
  }
}

module.exports = { getMongoClient, closeMongoConnection };
