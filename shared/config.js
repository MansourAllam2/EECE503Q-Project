require('dotenv').config();

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret',
  databaseUrl: process.env.DATABASE_URL || 'postgres://shopcloud:shopcloud@localhost:5432/shopcloud',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  catalogServiceUrl: process.env.CATALOG_SERVICE_URL || 'http://localhost:3001',
  cartServiceUrl: process.env.CART_SERVICE_URL || 'http://localhost:3002',
  checkoutServiceUrl: process.env.CHECKOUT_SERVICE_URL || 'http://localhost:3003',
  authServiceUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:3004',
  adminServiceUrl: process.env.ADMIN_SERVICE_URL || 'http://localhost:3005',
  invoiceOutputDir: process.env.INVOICE_OUTPUT_DIR || './invoices',
  invoiceQueueStream: process.env.INVOICE_QUEUE_STREAM || 'invoice-events',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@shopcloud.local',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin123!',
  adminName: process.env.ADMIN_NAME || 'ShopCloud Admin'
};

module.exports = config;
