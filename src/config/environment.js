const path = require('node:path');
const dotenv = require('dotenv');

const projectRoot = path.resolve(__dirname, '../..');
const DATABASE_NAME = 'feltalalok';

// Keep .env in the project root, shared with the frontend's Vite configuration.
dotenv.config({ path: path.join(projectRoot, '.env'), quiet: true });

module.exports = { projectRoot, DATABASE_NAME };
