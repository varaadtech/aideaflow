const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');
const config = require('./env');

const SCHEMA_FILE = path.join(__dirname, '../../db/schema.sql');

// The instance is created up front (models register against it at require time);
// it only opens connections on first use.
const sequelize = new Sequelize(config.databaseUrl || 'postgres://localhost/unconfigured', {
  dialect: 'postgres',
  logging: process.env.DB_LOG === 'true' ? console.log : false,
  pool: { max: 10, min: 0, idle: 10000, acquire: 30000 },
  dialectOptions: config.dbSsl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
  define: { underscored: true, freezeTableName: true },
});

let dbMode = 'unknown';

/** Applies db/schema.sql. Every statement is idempotent (IF NOT EXISTS). */
async function migrate() {
  await sequelize.query(fs.readFileSync(SCHEMA_FILE, 'utf8'));
}

async function connectDB() {
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is not set. Example: postgres://idealoop:secret@127.0.0.1:5432/idealoop');
  }
  await sequelize.authenticate();
  if (config.dbAutoMigrate) await migrate();
  const [[info]] = await sequelize.query('SELECT current_database() AS db, current_user AS "user"');
  dbMode = 'postgres';
  console.log(`✓ PostgreSQL connected: ${info.user}@${info.db}${config.dbAutoMigrate ? ' (schema up to date)' : ''}`);
  return dbMode;
}

async function disconnectDB() {
  await sequelize.close();
}

module.exports = { sequelize, connectDB, disconnectDB, migrate, getDbMode: () => dbMode };
