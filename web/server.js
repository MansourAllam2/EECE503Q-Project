const express = require('express');
const path = require('path');
const config = require('../shared/config');

const app = express();
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (req, res) => {
  res.json({ success: true, service: 'web', status: 'healthy', timestamp: new Date().toISOString() });
});

app.listen(config.port, '0.0.0.0', () => {
  console.log(`[web] listening on port ${config.port}`);
});
