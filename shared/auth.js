const jwt = require('jsonwebtoken');
const config = require('./config');
const { createError } = require('./http');

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role
    },
    config.jwtSecret,
    { expiresIn: '8h', issuer: 'shopcloud-local-auth' }
  );
}

function verifyToken(rawToken) {
  try {
    return jwt.verify(rawToken, config.jwtSecret, { issuer: 'shopcloud-local-auth' });
  } catch (error) {
    throw createError(401, 'INVALID_TOKEN', 'Invalid or expired token');
  }
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [, token] = header.split(' ');
  if (!token) {
    return next(createError(401, 'MISSING_TOKEN', 'Authorization token is required'));
  }
  req.user = verifyToken(token);
  next();
}

function requireRole(role) {
  return function roleMiddleware(req, res, next) {
    if (!req.user) {
      return next(createError(401, 'MISSING_TOKEN', 'Authorization token is required'));
    }
    if (req.user.role !== role) {
      return next(createError(403, 'FORBIDDEN', `Required role: ${role}`));
    }
    next();
  };
}

module.exports = { signToken, verifyToken, requireAuth, requireRole };
