const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  generateShareToken,
  listMyTokens,
  revokeShareToken,
  getPublicTimeline,
} = require('../controllers/shareController');
const { authenticateToken } = require('../middleware/auth');
const { validateShareGenerate } = require('../middleware/validators');

const router = express.Router();

// Per-IP rate limit for public share endpoint (30 requests/min)
const publicShareLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many requests, please slow down' },
});

// --- Public route (no auth) ---
router.get('/public/:token', publicShareLimiter, getPublicTimeline);

// --- Authenticated routes ---
router.post('/generate', authenticateToken, validateShareGenerate, generateShareToken);
router.get('/my-tokens', authenticateToken, listMyTokens);
router.delete('/:tokenId', authenticateToken, revokeShareToken);

module.exports = router;
