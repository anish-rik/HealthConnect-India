require('dotenv').config();

// --- Startup guards ---
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('✗ JWT_SECRET must be set and at least 32 characters long. Exiting.');
  process.exit(1);
}

if (
  process.env.NODE_ENV === 'production' &&
  process.env.FRONTEND_URL &&
  process.env.FRONTEND_URL.includes('localhost')
) {
  console.warn(
    '⚠ FRONTEND_URL contains "localhost" in production. CORS will likely fail. ' +
    'Set FRONTEND_URL to your deployed Vercel URL in the Render dashboard.'
  );
}

const connectDB = require('./config/database');
const { app } = require('./app');

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  const db = await connectDB();
  if (!db) {
    console.error('✗ Database connection unavailable. Exiting.');
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.info(`\n✓ Server running on http://localhost:${PORT}`);
    console.info(`✓ Health check: http://localhost:${PORT}/health`);
    console.info('✓ Press Ctrl+C to stop\n');
  });
};

startServer();

module.exports = { app };
