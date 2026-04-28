const Redis = require('ioredis');
const config = require('./config');

const redis = new Redis(config.redisUrl, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true
});

redis.on('error', (error) => {
  console.error('[redis] error:', error.message);
});

module.exports = redis;
