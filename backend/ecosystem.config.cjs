// PM2 process file for the Express API.
//   pm2 start ecosystem.config.cjs      # first start
//   pm2 reload idealoop-api             # zero-downtime restart after a deploy
//   pm2 save && pm2 startup             # survive reboots
//
// Secrets and settings live in backend/.env (loaded by src/config/env.js); keep them out of this file.
// Keep a single instance: the reminder scheduler runs in-process and would fire once per instance.
module.exports = {
  apps: [
    {
      name: 'idealoop-api',
      cwd: __dirname,
      script: 'src/server.js',
      exec_mode: 'fork',
      instances: 1,
      env: { NODE_ENV: 'production' },
      max_memory_restart: '450M', // restart instead of thrashing a 1 GB free-tier instance
      restart_delay: 3000,
      exp_backoff_restart_delay: 200,
      time: true, // timestamp log lines
    },
  ],
};
