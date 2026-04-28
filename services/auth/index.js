const bcrypt = require('bcryptjs');
const { createService, startService } = require('../../shared/service');
const { ok, asyncHandler, createError } = require('../../shared/http');
const { query } = require('../../shared/db');
const { signToken, requireAuth } = require('../../shared/auth');
const config = require('../../shared/config');

const app = createService('auth');

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function validatePassword(password) {
  return typeof password === 'string' && password.length >= 8;
}

async function seedAdmin() {
  const existing = await query('SELECT id FROM users WHERE email = $1', [normalizeEmail(config.adminEmail)]);
  if (existing.rowCount > 0) return;

  const hash = await bcrypt.hash(config.adminPassword, 12);
  await query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
    [config.adminName, normalizeEmail(config.adminEmail), hash, 'admin']
  );
  console.log(`[auth] seeded admin user ${config.adminEmail}`);
}

app.post('/register', asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = normalizeEmail(req.body.email);
  const password = req.body.password;

  if (!name || !email || !validatePassword(password)) {
    throw createError(400, 'INVALID_INPUT', 'Name, valid email, and password of at least 8 characters are required');
  }

  const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rowCount > 0) {
    throw createError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const result = await query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'customer')
     RETURNING id, name, email, role`,
    [name, email, passwordHash]
  );

  const user = result.rows[0];
  const token = signToken(user);
  ok(res, { user, token }, 201);
}));

app.post('/login', asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = req.body.password;

  if (!email || !password) {
    throw createError(400, 'INVALID_INPUT', 'Email and password are required');
  }

  const result = await query('SELECT id, name, email, role, password_hash FROM users WHERE email = $1', [email]);
  if (result.rowCount === 0) {
    throw createError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const user = result.rows[0];
  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    throw createError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  delete user.password_hash;
  const token = signToken(user);
  ok(res, { user, token });
}));

app.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const result = await query('SELECT id, name, email, role, created_at FROM users WHERE id = $1', [req.user.sub]);
  if (result.rowCount === 0) {
    throw createError(404, 'USER_NOT_FOUND', 'User not found');
  }
  ok(res, { user: result.rows[0] });
}));

seedAdmin()
  .then(() => startService(app, 'auth'))
  .catch((error) => {
    console.error('[auth] failed to start:', error);
    process.exit(1);
  });
