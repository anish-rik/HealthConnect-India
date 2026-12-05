const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// ── OTP Store ─────────────────────────────────────────────────────────────────
// In-memory TTL map: { phone -> { otpHash, expiresAt, attempts } }
// Fine for single-instance servers; swap to Redis for multi-instance deployments.

const OTP_TTL_MS = 10 * 60 * 1000;    // 10 minutes
const OTP_MAX_ATTEMPTS = 6;            // lockout after 6 wrong guesses (P0-4)
const OTP_RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour window for send-rate
const OTP_MAX_SENDS_PER_HOUR = 5;      // max 5 OTP sends per phone per hour

const _otpStore = new Map();
// { phone -> { otpHash, expiresAt, attempts, sendCount, windowStart } }

/**
 * Returns true if this phone has hit the per-hour send limit.
 */
function isOtpRateLimited(phone) {
  const entry = _otpStore.get(phone);
  if (!entry) return false;
  const now = Date.now();
  if (now - entry.windowStart > OTP_RATE_WINDOW_MS) return false; // window expired
  return entry.sendCount >= OTP_MAX_SENDS_PER_HOUR;
}

/**
 * Save an OTP for a phone number, replacing any existing entry.
 * @param {string} phone  10-digit Indian number
 * @param {string} otp    6-digit OTP (plain text)
 */
function storeOtp(phone, otp) {
  const existing = _otpStore.get(phone);
  const now = Date.now();

  // Preserve rolling send-count within the same window
  let sendCount = 1;
  let windowStart = now;
  if (existing && now - existing.windowStart <= OTP_RATE_WINDOW_MS) {
    sendCount = (existing.sendCount || 0) + 1;
    windowStart = existing.windowStart;
  }

  // Store a SHA-256 hash — never the raw OTP
  const otpHash = crypto.createHash('sha256').update(otp).digest('hex');

  _otpStore.set(phone, {
    otpHash,
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
    sendCount,
    windowStart,
  });
}

/**
 * Verify an OTP for a phone number using timing-safe comparison.
 * @returns {{ valid: boolean, reason?: string }}
 */
function verifyOtp(phone, inputOtp) {
  const entry = _otpStore.get(phone);

  if (!entry) {
    return { valid: false, reason: 'OTP not found. Please request a new OTP.' };
  }

  if (Date.now() > entry.expiresAt) {
    _otpStore.delete(phone);
    return { valid: false, reason: 'OTP has expired. Please request a new OTP.' };
  }

  if (entry.attempts >= OTP_MAX_ATTEMPTS) {
    _otpStore.delete(phone);
    return { valid: false, reason: 'Too many incorrect attempts. Please request a new OTP.' };
  }

  // Timing-safe comparison against stored hash
  const inputHash = crypto.createHash('sha256').update(String(inputOtp)).digest('hex');
  const storedBuf = Buffer.from(entry.otpHash, 'hex');
  const inputBuf  = Buffer.from(inputHash,    'hex');

  let match = false;
  if (storedBuf.length === inputBuf.length) {
    match = crypto.timingSafeEqual(storedBuf, inputBuf);
  }

  if (!match) {
    entry.attempts += 1;
    return { valid: false, reason: 'Incorrect OTP. Please try again.' };
  }

  // Correct — consume OTP (one-time use)
  _otpStore.delete(phone);
  return { valid: true };
}

/**
 * Purge expired OTP entries.
 */
function purgeExpiredOtps() {
  const now = Date.now();
  for (const [phone, entry] of _otpStore.entries()) {
    if (now > entry.expiresAt) _otpStore.delete(phone);
  }
}

// Auto-purge every 15 minutes
setInterval(purgeExpiredOtps, 15 * 60 * 1000).unref();

// ─────────────────────────────────────────────────────────────────────────────

const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRY || '1d', algorithm: 'HS256' }
  );
};

const sendErrorResponse = (res, statusCode, message) => {
  res.status(statusCode).json({
    success: false,
    error: message,
  });
};

const sendSuccessResponse = (res, statusCode, message, data = null) => {
  res.status(statusCode).json({
    success: true,
    message,
    ...(data && { data }),
  });
};

const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

const validatePhoneNumber = (phone) => {
  const phoneRegex = /^[0-9]{10}$/;
  return phoneRegex.test(phone.replace(/\D/g, ''));
};

module.exports = {
  generateToken,
  sendErrorResponse,
  sendSuccessResponse,
  validateEmail,
  validatePhoneNumber,
  storeOtp,
  verifyOtp,
  isOtpRateLimited,
  purgeExpiredOtps,
};
