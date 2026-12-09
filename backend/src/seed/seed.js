/**
 * CLI: npm run seed — wipes and re-seeds the PostgreSQL database in DATABASE_URL.
 * (The API also seeds an empty database on start when AUTO_SEED=true.)
 */
const config = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { seed } = require('./seedData');

(async () => {
  await connectDB();
  await seed();
  await disconnectDB();
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
