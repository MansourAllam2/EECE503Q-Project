function ok(res, data = {}, status = 200) {
  return res.status(status).json({ success: true, ...data });
}

function fail(res, status, code, message, details) {
  return res.status(status).json({ success: false, error: { code, message, details } });
}

function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function errorMiddleware(error, req, res, next) {
  console.error(`[${req.method}] ${req.originalUrl}`, error);
  const status = error.status || 500;
  const code = error.code || 'INTERNAL_ERROR';
  const message = status === 500 ? 'Internal server error' : error.message;
  return fail(res, status, code, message, error.details);
}

function createError(status, code, message, details) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.details = details;
  return error;
}

module.exports = { ok, fail, asyncHandler, errorMiddleware, createError };
