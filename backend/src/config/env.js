require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const num = (v, d) => (v === undefined || v === '' || isNaN(Number(v)) ? d : Number(v));
const bool = (v, d) => (v === undefined || v === '' ? d : String(v).toLowerCase() === 'true');

const config = {
  port: num(process.env.PORT, 5000),
  // Interface to bind. Use 127.0.0.1 behind Nginx so the API is reachable only through the proxy.
  host: process.env.HOST || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
  // PostgreSQL, e.g. postgres://idealoop:secret@127.0.0.1:5432/idealoop
  databaseUrl: process.env.DATABASE_URL || '',
  dbSsl: bool(process.env.DB_SSL, false),
  dbAutoMigrate: bool(process.env.DB_AUTO_MIGRATE, true),
  autoSeed: bool(process.env.AUTO_SEED, true),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  ai: {
    mode: (process.env.AI_MODE || 'auto').toLowerCase(),
    apiKey: process.env.OPENAI_API_KEY || '',
    baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    reasoningModel: process.env.AI_REASONING_MODEL || 'gpt-5',
    embeddingModel: process.env.AI_EMBEDDING_MODEL || 'text-embedding-3-small',
    timeoutMs: num(process.env.AI_TIMEOUT_MS, 60000),
    seedUseLive: bool(process.env.SEED_USE_LIVE_AI, false),
    thresholds: {
      embedding: {
        exact: num(process.env.SIM_EXACT, 0.9),
        strong: num(process.env.SIM_STRONG, 0.75),
        partial: num(process.env.SIM_PARTIAL, 0.6),
        complementary: num(process.env.SIM_COMPLEMENTARY, 0.45),
      },
      demo: {
        exact: num(process.env.DEMO_SIM_EXACT, 0.85),
        strong: num(process.env.DEMO_SIM_STRONG, 0.6),
        partial: num(process.env.DEMO_SIM_PARTIAL, 0.45),
        complementary: num(process.env.DEMO_SIM_COMPLEMENTARY, 0.4),
      },
    },
  },
};

if (config.nodeEnv === 'production' && config.jwtSecret === 'dev-only-insecure-secret') {
  throw new Error('JWT_SECRET must be set in production');
}

module.exports = config;
