/**
 * CLI: npm run seed — wipes and re-seeds the database configured in MONGODB_URI.
 * (With the in-memory database, seeding happens automatically on server start.)
 */
const config = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { seed } = require('./seedData');

(async () => {
  if (!config.mongoUri) {
    console.warn('⚠ MONGODB_URI is empty: this seeds an in-memory database that disappears when the script exits.');
    console.warn('  The API server seeds its own in-memory database automatically on start.');
  }
  await connectDB();
  await seed();
  await disconnectDB();
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
