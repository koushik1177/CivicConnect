const express = require('express');
const router = express.Router();
const departmentController = require('../controllers/departmentController');
const { protect, authorize } = require('../middlewares/auth');
const upload = require('../middlewares/upload');
const { z, validateRequest, idParamSchema } = require('../middlewares/validateRequest');

const deptStatusBody = z.object({
  status: z.enum(['in_progress', 'resolved', 'rejected']),
  adminNote: z.string().trim().max(1000).optional(),
});

router.get('/issues', protect, authorize('department'), departmentController.getDepartmentIssues);

router.patch(
  '/issues/:id/status',
  protect,
  authorize('department'),
  validateRequest({ params: idParamSchema, body: deptStatusBody }),
  departmentController.updateIssueStatus
);

router.post(
  '/issues/:id/proof',
  protect,
  authorize('department'),
  validateRequest({ params: idParamSchema }),
  upload.array('proof', 5),
  upload.validateImageContent,
  departmentController.uploadProof
);

router.get('/stats', protect, authorize('department'), departmentController.getDepartmentStats);
router.get('/activity', protect, authorize('department'), departmentController.getDepartmentActivity);

module.exports = router;
