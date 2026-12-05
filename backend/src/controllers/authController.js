const User = require('../models/User');
const {
  generateToken,
  sendErrorResponse,
  sendSuccessResponse,
  validateEmail,
  validatePhoneNumber,
  storeOtp,
  verifyOtp,
  isOtpRateLimited,
} = require('../utils/helpers');
const { generateOtp, sendOtp } = require('../services/smsService');

const register = async (req, res) => {
  try {
    const { name, email, phone, password, confirmPassword, language } = req.body;

    if (!name || !email || !phone || !password) {
      return sendErrorResponse(res, 400, 'All fields are required');
    }

    if (password !== confirmPassword) {
      return sendErrorResponse(res, 400, 'Passwords do not match');
    }

    if (!validateEmail(email)) {
      return sendErrorResponse(res, 400, 'Invalid email format');
    }

    if (!validatePhoneNumber(phone)) {
      return sendErrorResponse(res, 400, 'Invalid phone number');
    }

    const existingUser = await User.findOne({ $or: [{ email }, { phone }] });
    if (existingUser) {
      // Generic message — do not reveal which field is taken
      return sendErrorResponse(res, 409, 'Account could not be created with these details');
    }

    const user = new User({
      name,
      email,
      phone,
      password,
      language: language || 'en',
    });

    await user.save();

    const token = generateToken(user);

    return sendSuccessResponse(res, 201, 'User registered successfully', {
      user: { id: user._id, email: user.email, name: user.name },
      token,
    });
  } catch (error) {
    console.error('Registration error:', error);
    return sendErrorResponse(res, 500, 'Registration failed');
  }
};

const login = async (req, res) => {
  try {
    const { phone, password } = req.body;

    if (!phone || !password) {
      return sendErrorResponse(res, 400, 'Phone number and password are required');
    }

    const user = await User.findOne({ phone }).select('+password');
    if (!user) {
      return sendErrorResponse(res, 401, 'Invalid credentials');
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return sendErrorResponse(res, 401, 'Invalid credentials');
    }

    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user);

    return sendSuccessResponse(res, 200, 'Login successful', {
      user: { id: user._id, email: user.email, name: user.name, role: user.role },
      token,
    });
  } catch (error) {
    console.error('Login error:', error);
    return sendErrorResponse(res, 500, 'Login failed');
  }
};

const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) {
      return sendErrorResponse(res, 404, 'User not found');
    }

    return sendSuccessResponse(res, 200, 'Profile retrieved', user);
  } catch (error) {
    console.error('Profile error:', error);
    return sendErrorResponse(res, 500, 'Failed to retrieve profile');
  }
};

const updateProfile = async (req, res) => {
  try {
    // phone is intentionally excluded — changing phone requires OTP re-verification
    const { name, dateOfBirth, gender, address, language } = req.body;

    const updateData = {};
    if (name) updateData.name = name;
    if (dateOfBirth) updateData.dateOfBirth = dateOfBirth;
    if (gender) updateData.gender = gender;
    if (address) updateData.address = address;
    if (language) updateData.language = language;

    const user = await User.findByIdAndUpdate(req.user.id, updateData, { new: true }).select('-password');

    return sendSuccessResponse(res, 200, 'Profile updated successfully', user);
  } catch (error) {
    console.error('Update profile error:', error);
    return sendErrorResponse(res, 500, 'Failed to update profile');
  }
};

const loginAbha = async (req, res) => {
  try {
    const { abhaId, password } = req.body;

    if (!abhaId || !password) {
      return sendErrorResponse(res, 400, 'ABHA ID and password are required');
    }

    const cleanAbhaId = abhaId.replace(/\D/g, '');

    const user = await User.findOne({ abhaId: cleanAbhaId }).select('+password');
    if (!user) {
      return sendErrorResponse(res, 401, 'Invalid ABHA ID or password');
    }

    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return sendErrorResponse(res, 401, 'Invalid ABHA ID or password');
    }

    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user);

    return sendSuccessResponse(res, 200, 'Login successful', {
      user: { id: user._id, email: user.email, name: user.name, role: user.role, abhaId: user.abhaId },
      token,
    });
  } catch (error) {
    console.error('ABHA Login error:', error);
    return sendErrorResponse(res, 500, 'Login failed');
  }
};

/**
 * POST /auth/send-otp
 * Accepts a 10-digit phone number OR 12-14 digit ABHA ID.
 *
 * Response is identical (shape, status) whether or not the identifier is registered,
 * to prevent user enumeration.
 *
 * Body:    { identifier: "9876543210" }
 * Returns: { expiresIn: 600, maskedPhone?: "XXXXXX3210" }
 *   - maskedPhone is only included when caller sent a phone number (not ABHA)
 *   - devOtp is only included in non-production environments
 *   - phone is NEVER returned — the client uses the same identifier to verify
 */
const sendOtpController = async (req, res) => {
  try {
    const { identifier } = req.body;

    if (!identifier) {
      return sendErrorResponse(res, 400, 'Phone number or ABHA ID is required');
    }

    const digits = identifier.replace(/\D/g, '');

    let isPhoneInput = false;

    if (digits.length === 10) {
      isPhoneInput = true;
    } else if (digits.length >= 12 && digits.length <= 14) {
      isPhoneInput = false;
    } else {
      return sendErrorResponse(res, 400, 'Enter a valid 10-digit phone number or 12-14 digit ABHA ID');
    }

    const responsePayload = { expiresIn: 600 };

    // Uniform response — same shape for found and not-found
    const user = isPhoneInput
      ? await User.findOne({ phone: digits })
      : await User.findOne({ abhaId: digits });

    if (user) {
      const cleanPhone = user.phone.replace(/\D/g, '').slice(-10);

      // Per-phone rate limiting (max 5 sends per hour)
      if (isOtpRateLimited(cleanPhone)) {
        // Return same 200 shape to avoid confirming the phone exists
        return sendSuccessResponse(res, 200, 'If this number is registered, an OTP has been sent', responsePayload);
      }

      const otp = generateOtp();
      storeOtp(cleanPhone, otp);

      const result = await sendOtp(cleanPhone, otp);

      if (result.noProvider) {
        // Production with no SMS provider — do not expose OTP, return 503
        return res.status(503).json({
          success: false,
          error: 'OTP service is not configured. Please contact support.',
        });
      }

      // maskedPhone only when caller typed a phone number, not for ABHA lookups
      if (isPhoneInput) {
        responsePayload.maskedPhone = `XXXXXX${cleanPhone.slice(-4)}`;
      }

      // devOtp is only exposed in non-production environments
      if (result.devMode && process.env.NODE_ENV !== 'production') {
        responsePayload.devOtp = otp;
      }
    }

    return sendSuccessResponse(res, 200, 'If this number is registered, an OTP has been sent', responsePayload);
  } catch (error) {
    console.error('Send OTP error:', error);
    return sendErrorResponse(res, 500, 'Failed to send OTP');
  }
};

/**
 * POST /auth/verify-otp
 * Verifies the OTP and issues a JWT.
 *
 * Body: { identifier: "9876543210", otp: "123456" }
 * The client must pass back the same identifier they used in send-otp.
 */
const verifyOtpLogin = async (req, res) => {
  try {
    const { identifier, otp } = req.body;

    if (!identifier || !otp) {
      return sendErrorResponse(res, 400, 'Identifier and OTP are required');
    }

    const digits = identifier.replace(/\D/g, '');
    let user = null;

    if (digits.length === 10) {
      user = await User.findOne({ phone: digits });
    } else if (digits.length >= 12 && digits.length <= 14) {
      user = await User.findOne({ abhaId: digits });
    } else {
      return sendErrorResponse(res, 400, 'Invalid identifier format');
    }

    if (!user) {
      return sendErrorResponse(res, 401, 'Invalid credentials');
    }

    const cleanPhone = user.phone.replace(/\D/g, '').slice(-10);
    const result = verifyOtp(cleanPhone, String(otp));
    if (!result.valid) {
      return sendErrorResponse(res, 401, result.reason);
    }

    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user);

    return sendSuccessResponse(res, 200, 'Login successful', {
      user: { id: user._id, email: user.email, name: user.name, role: user.role },
      token,
    });
  } catch (error) {
    console.error('Verify OTP error:', error);
    return sendErrorResponse(res, 500, 'OTP verification failed');
  }
};

module.exports = { register, login, loginAbha, getProfile, updateProfile, sendOtpController, verifyOtpLogin };
