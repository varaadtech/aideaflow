const config = require('./config/env');
const app = require('./app');
const { connectDB } = require('./config/db');
const { User } = require('./models');
const aiProvider = require('./services/ai/provider');
const { startReminders } = require('./services/reminderService');
const { runStartupChecks } = require('./services/organizationService');

(async () => {
  try {
    const mode = await connectDB();
    if (config.autoSeed && (await User.countDocuments()) === 0) {
      console.log('… Database is empty — seeding sample data');
      await require('./seed/seedData').seed();
    }
    await runStartupChecks();
    startReminders();
    const ai = aiProvider.status();
    app.listen(config.port, () => {
      console.log(`\n  IdeaLoop AI API  →  http://localhost:${config.port}/api`);
      console.log(`  Database: ${mode}`);
      console.log(`  AI: ${ai.mode === 'live' ? `LIVE (${ai.reasoningModel} + ${ai.embeddingModel})` : `DEMO MODE — deterministic mock AI (${ai.reason})`}\n`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
})();
