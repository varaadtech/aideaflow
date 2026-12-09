const mongoose = require('mongoose');
const config = require('./env');

let memoryServer = null;
let dbMode = 'unknown';

async function connectDB() {
  mongoose.set('strictQuery', true);
  if (config.mongoUri) {
    try {
      await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
      dbMode = 'mongodb';
      console.log(`✓ MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
      return dbMode;
    } catch (err) {
      console.warn(`✗ Could not connect to MONGODB_URI (${err.message})`);
      if (!config.inMemoryFallback) throw err;
    }
  }
  if (!config.inMemoryFallback) throw new Error('MONGODB_URI is not set and in-memory fallback is disabled');
  console.log('… Starting embedded in-memory MongoDB (demo mode — data resets on restart)');
  // Windows cannot spawn executables from very long paths (e.g. deep node_modules/.cache),
  // so keep the mongod binary in a short, shared user-level cache folder.
  if (!process.env.MONGOMS_DOWNLOAD_DIR) {
    process.env.MONGOMS_DOWNLOAD_DIR = require('path').join(require('os').homedir(), '.cache', 'mongodb-binaries');
  }
  const { MongoMemoryServer } = require('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri(), { dbName: 'idea_log' });
  dbMode = 'in-memory';
  console.log('✓ In-memory MongoDB ready');
  return dbMode;
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}

module.exports = { connectDB, disconnectDB, getDbMode: () => dbMode };
