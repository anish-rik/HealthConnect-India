const { body, param, validationResult } = require('express-validator');

/**
 * Middleware that checks for validation errors from express-validator
 * and returns a 400 response with details if any are found.
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: errors.array().map((e) => ({
        field: e.path,
        message: e.msg,
      })),
    });
  }
  next();
};

// --- Auth Validators ---

const validateRegister = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be 2-100 characters'),
  body('email')
    .trim()
    .isEmail()
    .withMessage('Valid email is required'),
  body('phone')
    .trim()
    .notEmpty()
    .withMessage('Phone number is required')
    .matches(/^\d{10}$/)
    .withMessage('Phone must be a 10-digit Indian number'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/(?=.*[a-zA-Z])(?=.*[0-9])/)
    .withMessage('Password must contain at least one letter and one number'),
  body('confirmPassword')
    .custom((value, { req }) => value === req.body.password)
    .withMessage('Passwords do not match'),
  handleValidationErrors,
];

const validateLogin = [
  body('phone')
    .trim()
    .notEmpty()
    .withMessage('Phone number is required')
    .matches(/^\d{10}$/)
    .withMessage('Phone must be a 10-digit Indian number'),
  body('password').notEmpty().withMessage('Password is required'),
  handleValidationErrors,
];

const validateAbhaLogin = [
  body('abhaId')
    .trim()
    .notEmpty()
    .withMessage('ABHA ID is required'),
  body('password').notEmpty().withMessage('Password is required'),
  handleValidationErrors,
];

// --- Profile Validator ---
// phone change requires OTP re-verification — see docs/TODO-later.md
const validateProfileUpdate = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be 2-100 characters'),
  body('dateOfBirth')
    .optional()
    .isISO8601()
    .withMessage('dateOfBirth must be a valid ISO date'),
  body('gender')
    .optional()
    .isIn(['male', 'female', 'other'])
    .withMessage('gender must be male, female, or other'),
  body('address')
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage('address must be under 300 characters'),
  body('language')
    .optional()
    .isIn(['en', 'hi', 'kn', 'bn', 'ta', 'te', 'ml'])
    .withMessage('Invalid language code'),
  handleValidationErrors,
];

// --- Records Validators ---

const validateCreateRecord = [
  body('recordType')
    .notEmpty()
    .withMessage('Record type is required')
    .isIn([
      'prescription',
      'lab_report',
      'visit_summary',
      'discharge_summary',
      'diagnostic_report',
    ])
    .withMessage('Invalid record type'),
  body('title')
    .trim()
    .notEmpty()
    .withMessage('Title is required')
    .isLength({ max: 200 })
    .withMessage('Title must be under 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description must be under 2000 characters'),
  handleValidationErrors,
];

// recordType cannot be changed after creation; all other fields are optional
const validateUpdateRecord = [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Title must be 1-200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description must be under 2000 characters'),
  body('doctor')
    .optional()
    .isObject()
    .withMessage('doctor must be an object'),
  body('date')
    .optional()
    .isISO8601()
    .withMessage('date must be a valid ISO date'),
  body('diagnosis')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('diagnosis must be under 500 characters'),
  body('treatmentPlan')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('treatmentPlan must be under 2000 characters'),
  body('medicines')
    .optional()
    .isArray()
    .withMessage('medicines must be an array'),
  body('labTests')
    .optional()
    .isArray()
    .withMessage('labTests must be an array'),
  handleValidationErrors,
];

// --- Appointment Validators ---

const validateCreateAppointment = [
  body('doctorId')
    .notEmpty()
    .withMessage('Doctor ID is required')
    .isMongoId()
    .withMessage('Invalid doctor ID format'),
  body('appointmentDate')
    .notEmpty()
    .withMessage('Appointment date is required')
    .isISO8601()
    .withMessage('Appointment date must be a valid ISO date'),
  body('timeSlot.startTime')
    .notEmpty()
    .withMessage('Start time is required')
    .matches(/^\d{2}:\d{2}$/)
    .withMessage('Start time must be HH:MM format'),
  body('timeSlot.endTime')
    .notEmpty()
    .withMessage('End time is required')
    .matches(/^\d{2}:\d{2}$/)
    .withMessage('End time must be HH:MM format'),
  body('consultationType')
    .optional()
    .isIn(['in-person', 'video', 'phone'])
    .withMessage('Invalid consultation type'),
  handleValidationErrors,
];

const validateUpdateAppointment = [
  body('appointmentDate')
    .optional()
    .isISO8601()
    .withMessage('appointmentDate must be a valid ISO date')
    .custom((value) => {
      const grace = new Date(Date.now() - 15 * 60 * 1000);
      if (new Date(value) < grace) {
        throw new Error('appointmentDate must be in the future');
      }
      return true;
    }),
  body('timeSlot')
    .optional()
    .isObject()
    .withMessage('timeSlot must be an object'),
  body('timeSlot.startTime')
    .optional()
    .matches(/^\d{2}:\d{2}$/)
    .withMessage('startTime must be HH:MM format'),
  body('timeSlot.endTime')
    .optional()
    .matches(/^\d{2}:\d{2}$/)
    .withMessage('endTime must be HH:MM format'),
  body('consultationType')
    .optional()
    .isIn(['in-person', 'video', 'phone'])
    .withMessage('Invalid consultation type'),
  body('consultationLink')
    .optional()
    .isURL()
    .withMessage('consultationLink must be a valid URL'),
  handleValidationErrors,
];

// --- Share Validators ---

const validateShareGenerate = [
  body('expiryHours')
    .optional()
    .isInt({ min: 1, max: 168 })
    .withMessage('expiryHours must be an integer between 1 and 168'),
  body('recordId')
    .optional()
    .isMongoId()
    .withMessage('recordId must be a valid Mongo ID'),
  body('label')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('label must be under 100 characters'),
  handleValidationErrors,
];

// --- ABHA Validators ---

const validateAbhaNumber = [
  body('abhaNumber')
    .notEmpty()
    .withMessage('ABHA number is required')
    .matches(/^\d{14}$/)
    .withMessage('ABHA number must be exactly 14 digits'),
  handleValidationErrors,
];

// --- OTP Validators ---

const validateSendOtp = [
  body('identifier')
    .trim()
    .notEmpty()
    .withMessage('Phone number or ABHA ID is required')
    .matches(/^\d{10}$|^\d{12,14}$/)
    .withMessage('Enter a valid 10-digit phone number or 12-14 digit ABHA ID'),
  handleValidationErrors,
];

const validateVerifyOtp = [
  body('identifier')
    .trim()
    .notEmpty()
    .withMessage('Identifier is required')
    .matches(/^\d{10}$|^\d{12,14}$/)
    .withMessage('Enter a valid 10-digit phone number or 12-14 digit ABHA ID'),
  body('otp')
    .trim()
    .notEmpty()
    .withMessage('OTP is required')
    .matches(/^\d{6}$/)
    .withMessage('OTP must be exactly 6 digits'),
  handleValidationErrors,
];

// --- Param Validators ---

const validateMongoId = [
  param('id').isMongoId().withMessage('Invalid ID format'),
  handleValidationErrors,
];

module.exports = {
  handleValidationErrors,
  validateRegister,
  validateLogin,
  validateAbhaLogin,
  validateProfileUpdate,
  validateSendOtp,
  validateVerifyOtp,
  validateCreateRecord,
  validateUpdateRecord,
  validateCreateAppointment,
  validateUpdateAppointment,
  validateShareGenerate,
  validateAbhaNumber,
  validateMongoId,
};
