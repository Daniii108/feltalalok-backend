const { closeMongoConnection } = require('../src/config/database');
const { getModels } = require('../src/models');
const { hashPassword } = require('../src/utils/passwords');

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
    const { felhasznalok: usersModel } = await getModels();
    await Promise.all(users.map(user => new usersModel(user).validate()));
    await usersModel.createIndexes();
    // MongoDB generates ObjectId values; reruns preserve existing users.
    const result = await usersModel.bulkWrite(users.map((user) => ({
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
