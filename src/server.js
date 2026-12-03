const { createApp } = require('./app');
const { closeMongoConnection } = require('./config/database');

function startServer() {
  const app = createApp();
  const port = process.env.PORT || 3000;
  const server = app.listen(port, '0.0.0.0');
  server.on('listening', () => {
    console.log(`Server listening on port ${server.address().port}`);
  });
  server.on('error', error => {
    console.error('Unable to start the server.', { code: error.code });
    process.exitCode = 1;
  });

  function shutdown() {
    server.close(async () => {
      try {
        await closeMongoConnection();
      } catch {
        console.error('Unable to close the database connection.');
        process.exitCode = 1;
      }
    });
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
