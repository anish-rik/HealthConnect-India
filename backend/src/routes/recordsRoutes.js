const express = require('express');
const {
  listRecords,
  createRecord,
  getRecord,
  updateRecord,
  deleteRecord,
  shareRecord,
  downloadAttachment,
} = require('../controllers/recordsController');
const { authenticateToken } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { validateCreateRecord, validateUpdateRecord, validateMongoId } = require('../middleware/validators');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// List and create
router.get('/', listRecords);
router.post('/', upload.array('attachments', 5), validateCreateRecord, createRecord);

// Get, update, delete
router.get('/:id', validateMongoId, getRecord);
router.put('/:id', validateMongoId, validateUpdateRecord, updateRecord);
router.delete('/:id', validateMongoId, deleteRecord);

// Share record
router.post('/:id/share', validateMongoId, shareRecord);

// Authenticated file download (replaces public /uploads static route)
router.get('/:id/attachments/:filename', validateMongoId, downloadAttachment);

module.exports = router;
