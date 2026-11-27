const { getMongoClient, closeMongoConnection } = require('../mongodb');
const { hashPassword } = require('../passwords');

async function seedUsers() {
  const users = await Promise.all([
    { username: 'admin', password: 'adminvagyok1234', admim: true },
    { username: 'user', password: 'uservagyok1234', admim: false },
  ].map(async ({ username, password, admim }) => ({
    username,
    passwordHash: await hashPassword(password),
    admim,
  })));

  try {
    const client = await getMongoClient();
    const collection = client.db('feltalalok').collection('felhasznalok');
    await collection.createIndex({ username: 1 }, { unique: true });
    // MongoDB generates ObjectId values; reruns preserve existing users.
    const result = await collection.bulkWrite(users.map((user) => ({
      updateOne: {
        filter: { username: user.username },
        update: { $setOnInsert: user },
        upsert: true,
      },
    })));
    console.log(`feltalalok.felhasznalok: ${result.upsertedCount} inserted, ${result.matchedCount} already present.`);
  } finally {
    await closeMongoConnection();
  }
}

if (require.main === module) {
  seedUsers().catch(() => {
    console.error('Unable to seed feltalalok.felhasznalok. Check MongoDB configuration, connectivity, and write permissions.');
    process.exitCode = 1;
  });
}

module.exports = { seedUsers };
