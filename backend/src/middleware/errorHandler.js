const isProduction = process.env.NODE_ENV === 'production';

/**
 * Global error handler.
 * Always responds with { success: false, error: string, details?: array }.
 * Never leaks internal error messages in production.
 */
const errorHandler = (err, req, res, _next) => {
  // Log the full error server-side
  console.error('Unhandled error:', err);

  let statusCode = err.statusCode || err.status || 500;
  let message    = isProduction && statusCode >= 500
    ? 'An internal error occurred'
    : err.message || 'Internal server error';

  // Mongoose duplicate-key error
  if (err.code === 11000) {
    statusCode = 409;
    message    = 'A resource with these details already exists';
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    const details = Object.values(err.errors).map((e) => ({
      field:   e.path,
      message: e.message,
    }));
    return res.status(statusCode).json({ success: false, error: 'Validation failed', details });
  }

  // Multer file filter error
  if (err.message && err.message.includes('Only PDF')) {
    statusCode = 400;
    message    = err.message;
  }

  res.status(statusCode).json({ success: false, error: message });
};

const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found',
  });
};

module.exports = { errorHandler, notFoundHandler };
