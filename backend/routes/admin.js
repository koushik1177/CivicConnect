const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { protect, authorize } = require('../middlewares/auth');
const {
  z,
  validateRequest,
  idParamSchema,
  objectIdSchema,
  paginationQuerySchema,
  categoryEnum,
  priorityEnum,
  statusEnum,
  strongPasswordSchema,
} = require('../middlewares/validateRequest');

const adminIssuesQuery = paginationQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(100).default(100),
  status: statusEnum.optional(),
  priority: priorityEnum.optional(),
  category: categoryEnum.optional(),
  verificationStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
});

const approveBody = z.object({
  issueId: objectIdSchema,
  category: categoryEnum.optional(),
  priority: priorityEnum.optional(),
  department: categoryEnum.optional(),
  reviewNote: z.string().trim().max(500).optional(),
  remarks: z.string().trim().max(500).optional(),
});

const rejectBody = z.object({
  issueId: objectIdSchema,
  reason: z.string().trim().max(500).optional(),
  rejectionReason: z.string().trim().max(500).optional(),
});

const assignBody = z.object({
  issueId: objectIdSchema,
  assignedTo: objectIdSchema.optional().nullable(),
  department: categoryEnum.optional(),
  priority: priorityEnum.optional(),
});

const aiReviewBody = z.object({
  category: categoryEnum.optional(),
  priority: priorityEnum.optional(),
  reviewNote: z.string().trim().max(500).optional(),
  approve: z.boolean().optional(),
});

const createDeptUserBody = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  password: strongPasswordSchema,
  department: categoryEnum,
  phone: z.string().trim().max(30).optional(),
});

const approvalBody = z.object({
  approvalStatus: z.enum(['approved', 'rejected', 'pending']).optional(),
  isActive: z.boolean().optional(),
});

router.get('/issues', protect, authorize('admin'), validateRequest({ query: adminIssuesQuery }), adminController.getIssuesForAdmin);
router.get('/issues/:id', protect, authorize('admin'), validateRequest({ params: idParamSchema }), adminController.getIssueDetail);
router.patch('/issues/:id/ai-review', protect, authorize('admin'), validateRequest({ params: idParamSchema, body: aiReviewBody }), adminController.reviewAISuggestion);

router.post('/approve', protect, authorize('admin'), validateRequest({ body: approveBody }), adminController.approveIssue);
router.post('/reject', protect, authorize('admin'), validateRequest({ body: rejectBody }), adminController.rejectIssue);
router.post('/assign', protect, authorize('admin'), validateRequest({ body: assignBody }), adminController.assignDepartment);

router.get('/stats', protect, authorize('admin'), adminController.getAdminStats);
router.get('/analytics', protect, authorize('admin'), adminController.getCivicAnalytics);

router.get('/department-users', protect, authorize('admin'), adminController.getDepartmentUsers);
router.post('/department-users', protect, authorize('admin'), validateRequest({ body: createDeptUserBody }), adminController.createDepartmentUser);
router.patch('/department-users/:id/approval', protect, authorize('admin'), validateRequest({ params: idParamSchema, body: approvalBody }), adminController.updateDepartmentApproval);

module.exports = router;
