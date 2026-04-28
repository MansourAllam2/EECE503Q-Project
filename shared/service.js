const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');
const { errorMiddleware } = require('./http');

function createService(name) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  app.use(morgan('dev'));

  app.get('/health', (req, res) => {
    res.json({ success: true, service: name, status: 'healthy', timestamp: new Date().toISOString() });
  });

  return app;
}

function startService(app, name, port = config.port) {
  app.use(errorMiddleware);
  app.listen(port, '0.0.0.0', () => {
    console.log(`[${name}] listening on port ${port}`);
  });
}

module.exports = { createService, startService };
