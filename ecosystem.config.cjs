function resolveInstances(value) {
  const normalized = value?.trim().toLowerCase();

  if (normalized === 'max') {
    return 'max';
  }

  if (normalized && /^\d+$/.test(normalized)) {
    const instances = Number(normalized);

    if (Number.isSafeInteger(instances) && instances > 0) {
      return instances;
    }
  }

  return 2;
}

module.exports = {
  apps: [
    {
      // APP_NAME do docker-compose.pm2.yml truyền vào; không đọc project.config.json vì Dockerfile
      // chỉ COPY file này vào image, require JSON sẽ làm container crash.
      name: process.env.APP_NAME || 'landing-page',
      script: './server.js',
      exec_mode: 'cluster',
      instances: resolveInstances(process.env.APP_WORKERS),
      instance_var: 'NODE_APP_INSTANCE',
      autorestart: true,
      watch: false,
      min_uptime: '10s',
      max_restarts: 10,
      restart_delay: 1000,
      listen_timeout: 10000,
      kill_timeout: 10000,
      merge_logs: true,
      time: true,
      env: {
        NODE_ENV: 'production',
        HOSTNAME: '0.0.0.0',
        PORT: 8087,
      },
    },
  ],
};
