const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const HealthRecord = require('../models/HealthRecord');
const { sendErrorResponse, sendSuccessResponse } = require('../utils/helpers');

// Fields a user is allowed to update on their own record
const UPDATABLE_FIELDS = [
  'title', 'description', 'doctor', 'date',
  'medicines', 'labTests', 'diagnosis', 'treatmentPlan',
];

const listRecords = async (req, res) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page, 10)  || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip  = (page - 1) * limit;

    const [records, total] = await Promise.all([
      HealthRecord.find({ userId: req.user.id })
        .sort({ date: -1 })
        .skip(skip)
        .limit(limit),
      HealthRecord.countDocuments({ userId: req.user.id }),
    ]);

    return sendSuccessResponse(res, 200, 'Records retrieved', {
      records,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('List records error:', error);
    return sendErrorResponse(res, 500, 'Failed to retrieve records');
  }
};

const createRecord = async (req, res) => {
  try {
    const { recordType, title, description, diagnosis, treatmentPlan, date } = req.body;

    if (!recordType || !title) {
      return sendErrorResponse(res, 400, 'Record type and title are required');
    }

    // Parse JSON-encoded fields sent from multipart/form-data
    let medicines, labTests, doctor;
    try {
      medicines = req.body.medicines
        ? (typeof req.body.medicines === 'string' ? JSON.parse(req.body.medicines) : req.body.medicines)
        : undefined;
      labTests  = req.body.labTests
        ? (typeof req.body.labTests  === 'string' ? JSON.parse(req.body.labTests)  : req.body.labTests)
        : undefined;
      doctor    = req.body.doctor
        ? (typeof req.body.doctor    === 'string' ? JSON.parse(req.body.doctor)    : req.body.doctor)
        : undefined;
    } catch (_) {
      return sendErrorResponse(res, 400, 'Invalid JSON in medicines, labTests, or doctor field');
    }

    const attachments = (req.files || []).map((file) => ({
      filename: file.filename,
      originalName: file.originalname,
      uploadedAt: new Date(),
    }));

    const record = new HealthRecord({
      userId: req.user.id,
      recordType,
      title,
      description,
      medicines,
      labTests,
      doctor,
      diagnosis,
      treatmentPlan,
      date: date || new Date(),
      attachments,
    });

    await record.save();

    return sendSuccessResponse(res, 201, 'Record created successfully', record);
  } catch (error) {
    console.error('Create record error:', error);
    return sendErrorResponse(res, 500, 'Failed to create record');
  }
};

const getRecord = async (req, res) => {
  try {
    const { id } = req.params;

    const record = await HealthRecord.findById(id);
    if (!record) {
      return sendErrorResponse(res, 404, 'Record not found');
    }

    // Owner check
    if (record.userId.toString() !== req.user.id) {
      // Check if explicitly shared with this user
      const hasAccess = record.sharedWith?.some(
        (s) => s.userId.toString() === req.user.id
      );
      if (!hasAccess) {
        return sendErrorResponse(res, 403, 'Access denied');
      }
    }

    return sendSuccessResponse(res, 200, 'Record retrieved', record);
  } catch (error) {
    console.error('Get record error:', error);
    return sendErrorResponse(res, 500, 'Failed to retrieve record');
  }
};

const updateRecord = async (req, res) => {
  try {
    const { id } = req.params;

    const record = await HealthRecord.findById(id);
    if (!record) {
      return sendErrorResponse(res, 404, 'Record not found');
    }

    if (record.userId.toString() !== req.user.id) {
      return sendErrorResponse(res, 403, 'Access denied');
    }

    // Whitelist — only allow safe fields; silently drop anything else
    const updateData = {};
    for (const field of UPDATABLE_FIELDS) {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    }

    const updated = await HealthRecord.findByIdAndUpdate(id, updateData, { new: true });

    return sendSuccessResponse(res, 200, 'Record updated', updated);
  } catch (error) {
    console.error('Update record error:', error);
    return sendErrorResponse(res, 500, 'Failed to update record');
  }
};

const deleteRecord = async (req, res) => {
  try {
    const { id } = req.params;

    const record = await HealthRecord.findById(id);
    if (!record) {
      return sendErrorResponse(res, 404, 'Record not found');
    }

    if (record.userId.toString() !== req.user.id) {
      return sendErrorResponse(res, 403, 'Access denied');
    }

    await HealthRecord.findByIdAndDelete(id);

    return sendSuccessResponse(res, 200, 'Record deleted');
  } catch (error) {
    console.error('Delete record error:', error);
    return sendErrorResponse(res, 500, 'Failed to delete record');
  }
};

/**
 * POST /api/records/:id/share
 * Share a record with another registered user (view-only).
 */
const shareRecord = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;

    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return sendErrorResponse(res, 400, 'A valid user ID is required');
    }

    // Only 'view' access level is supported
    const accessLevel = 'view';

    const record = await HealthRecord.findById(id);
    if (!record) {
      return sendErrorResponse(res, 404, 'Record not found');
    }

    if (record.userId.toString() !== req.user.id) {
      return sendErrorResponse(res, 403, 'Access denied');
    }

    // Verify the target user exists
    const User = require('../models/User');
    const targetUser = await User.findById(userId).select('_id');
    if (!targetUser) {
      return sendErrorResponse(res, 404, 'Target user not found');
    }

    const existingIdx = record.sharedWith?.findIndex(
      (s) => s.userId.toString() === userId
    );

    if (existingIdx !== -1 && existingIdx !== undefined) {
      record.sharedWith[existingIdx].accessLevel = accessLevel;
    } else {
      record.sharedWith.push({ userId, accessLevel, grantedAt: new Date() });
    }

    await record.save();

    return sendSuccessResponse(res, 200, 'Record shared successfully', record);
  } catch (error) {
    console.error('Share record error:', error);
    return sendErrorResponse(res, 500, 'Failed to share record');
  }
};

/**
 * GET /api/records/:id/attachments/:filename
 * Authenticated — streams a file. Caller must own or have a share on the record.
 */
const downloadAttachment = async (req, res) => {
  try {
    const { id, filename } = req.params;

    const record = await HealthRecord.findById(id);
    if (!record) {
      return sendErrorResponse(res, 404, 'Record not found');
    }

    // Check ownership or share
    if (record.userId.toString() !== req.user.id) {
      const hasAccess = record.sharedWith?.some(
        (s) => s.userId.toString() === req.user.id
      );
      if (!hasAccess) {
        return sendErrorResponse(res, 403, 'Access denied');
      }
    }

    // Confirm this filename is registered on the record
    const attachment = record.attachments?.find((a) => a.filename === filename);
    if (!attachment) {
      return sendErrorResponse(res, 404, 'Attachment not found');
    }

    const filePath = path.join(__dirname, '..', '..', 'uploads', filename);
    if (!fs.existsSync(filePath)) {
      return sendErrorResponse(res, 404, 'File not found on disk');
    }

    res.setHeader('Content-Disposition', `attachment; filename="${attachment.originalName || filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  } catch (error) {
    console.error('Download attachment error:', error);
    return sendErrorResponse(res, 500, 'Failed to download attachment');
  }
};

module.exports = {
  listRecords,
  createRecord,
  getRecord,
  updateRecord,
  deleteRecord,
  shareRecord,
  downloadAttachment,
};
