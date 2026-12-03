const mongoose = require('mongoose');

const { DATABASE_NAME } = require('./environment');

let connectionPromise;

function getMongoConnection() {
  if (!connectionPromise) {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new Error('MONGODB_URI is required in .env or the environment');
    }

    const options = {
      dbName: DATABASE_NAME,
      serverSelectionTimeoutMS: 10000,
      autoIndex: false,
      autoCreate: false,
      bufferCommands: false,
    };
    const username = process.env.MONGODB_USERNAME;
    const password = process.env.MONGODB_PASSWORD;
    if (username && password) {
      options.auth = { username, password };
    }

    const connection = mongoose.createConnection(uri, options);
    connectionPromise = connection.asPromise().catch(async (error) => {
      await connection.close().catch(() => {});
      connectionPromise = undefined;
      throw error;
    });
  }

  return connectionPromise;
}

// connect-mongo and database metadata commands share Mongoose's underlying pool.
async function getMongoClient() {
  return (await getMongoConnection()).getClient();
}

async function closeMongoConnection() {
  if (connectionPromise) {
    const connection = await connectionPromise;
    await connection.close();
    connectionPromise = undefined;
  }
}

module.exports = { getMongoConnection, getMongoClient, closeMongoConnection };
