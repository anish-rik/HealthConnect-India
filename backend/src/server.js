require('dotenv').config();

// ── Startup guards ────────────────────────────────────────────────────────────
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

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const mongoose = require('mongoose');

const connectDB = require('./config/database');
const authRoutes = require('./routes/authRoutes');
const recordsRoutes = require('./routes/recordsRoutes');
const appointmentsRoutes = require('./routes/appointmentsRoutes');
const abhaRoutes = require('./routes/abhaRoutes');
const shareRoutes = require('./routes/shareRoutes');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const app = express();

// Trust the first proxy (required on Render so rate-limiter sees real client IPs)
app.set('trust proxy', 1);

// ── Security & Middleware ────────────────────────────────────────────────────

app.use(helmet());
app.use(compression());

// Redact share tokens from morgan logs (tokens appear as /share/public/<token>)
morgan.token('url-safe', (req) => {
  return req.originalUrl.replace(/(\/share\/public\/)([^/?]+)/, '$1[token]');
});
app.use(morgan(':method :url-safe :status :response-time ms'));

// Allow comma-separated origins in FRONTEND_URL for multi-environment deployments
const rawFrontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
const allowedOrigins = rawFrontendUrl.split(',').map((u) => u.trim());

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: false,
}));

// Global rate limiter — 200 requests per minute per IP
app.use(rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
}));

// 100 KB JSON limit — multer handles file uploads separately
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Prevent NoSQL injection attacks
app.use(mongoSanitize());

// ── Create uploads directory (even if served via authenticated route) ─────────
const uploadsPath = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}
// NOTE: /uploads is NOT served as a public static directory (P0-7).
// Files are streamed via GET /api/records/:id/attachments/:filename with auth checks.

// ── Health check ─────────────────────────────────────────────────────────────

app.get('/health', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbStatus = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

  const abdmService = require('./services/abdmService');
  const abdmMode = abdmService.useMock ? 'mock' : 'live';

  res.status(dbState === 1 ? 200 : 503).json({
    status: dbState === 1 ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    services: {
      database: dbStatus[dbState] || 'unknown',
      abdm: abdmMode,
    },
    version: process.env.npm_package_version || '1.0.0',
  });
});

app.get('/', (req, res) => {
  res.json({ message: 'HealthConnect India API', status: 'Running', docs: '/health' });
});

// ── API Routes ───────────────────────────────────────────────────────────────

app.use('/api/auth', authRoutes);
app.use('/api/records', recordsRoutes);
app.use('/api/appointments', appointmentsRoutes);
app.use('/api/abha', abhaRoutes);
app.use('/api/share', shareRoutes);

// ── Error handling ───────────────────────────────────────────────────────────

app.use(notFoundHandler);
app.use(errorHandler);

// ── Unhandled rejection guard ─────────────────────────────────────────────────
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
  process.exit(1);
});

// ── Start server ─────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  const db = await connectDB();
  if (!db) {
    console.error('✗ Database connection unavailable. Exiting.');
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`\n✓ Server running on http://localhost:${PORT}`);
    console.log(`✓ Health check: http://localhost:${PORT}/health`);
    console.log('✓ Press Ctrl+C to stop\n');
  });
};

startServer();

module.exports = { app };
