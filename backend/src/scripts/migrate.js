/**
 * CLI: npm run db:migrate — applies db/schema.sql to DATABASE_URL.
 * Idempotent (CREATE ... IF NOT EXISTS). The API also runs it on start unless DB_AUTO_MIGRATE=false.
 */
const config = require('../config/env');
const { sequelize, migrate } = require('../config/db');

(async () => {
  if (!config.databaseUrl) throw new Error('DATABASE_URL is not set');
  await sequelize.authenticate();
  await migrate();
  console.log('✓ Schema applied (db/schema.sql)');
  await sequelize.close();
})().catch((e) => {
  console.error('✗ Migration failed:', e.message);
  process.exit(1);
});
