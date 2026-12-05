const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ success: false, error: 'No token provided' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    // Return 401 for all token errors (expired, invalid, malformed)
    return res.status(401).json({ success: false, error: 'Invalid or expired token' });
  }

  // Verify user still exists and is active (one DB read per request)
  try {
    const user = await User.findById(payload.id).select('_id role isActive');
    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, error: 'Account not found or inactive' });
    }
    // Attach fresh data from DB (not just the stale JWT payload)
    req.user = { id: String(user._id), role: user.role };
    next();
  } catch (err) {
    return res.status(500).json({ success: false, error: 'Authentication check failed' });
  }
};

const authorizeRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'User not authenticated' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'Insufficient permissions' });
    }

    next();
  };
};

module.exports = { authenticateToken, authorizeRole };
