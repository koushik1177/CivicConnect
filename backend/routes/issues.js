const express = require('express');
const router = express.Router();
const issueController = require('../controllers/issueController');

const { protect, authorize } = require('../middlewares/auth');
const upload = require('../middlewares/upload');
const { aiLimiter } = require('../middlewares/rateLimit');
const {
  z,
  validateRequest,
  idParamSchema,
  paginationQuerySchema,
  categoryEnum,
  priorityEnum,
  statusEnum,
} = require('../middlewares/validateRequest');

const listIssuesQuery = paginationQuerySchema.extend({
  status: statusEnum.optional(),
  category: categoryEnum.optional(),
  priority: priorityEnum.optional(),
});

const checkDuplicatesBody = z.object({
  title: z.string().max(200).optional().default(''),
  description: z.string().max(4000).optional().default(''),
  category: categoryEnum.optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.2).max(25).optional(),
  objects_detected: z.array(z.string().max(80)).max(20).optional(),
  imageHashes: z.array(z.string().max(128)).max(5).optional(),
});

const commentBody = z.object({
  text: z.string().trim().min(1, 'Comment text is required.').max(2000),
});

const statusBody = z.object({
  status: statusEnum,
  adminNote: z.string().trim().max(1000).optional(),
});

router.post(
  '/',
  protect,
  upload.array('media', 5),
  upload.validateImageContent,
  issueController.createIssue
);

router.get('/', protect, validateRequest({ query: listIssuesQuery }), issueController.getIssues);
router.get('/stats', protect, issueController.getStats);

router.get('/nearby', protect, issueController.getNearbyIssues);
router.post('/nearby', protect, issueController.getNearbyIssues);
router.post('/check-duplicates', protect, validateRequest({ body: checkDuplicatesBody }), issueController.checkDuplicates);

router.get('/filter/status', protect, validateRequest({ query: listIssuesQuery }), issueController.getIssuesByStatus);

router.post(
  '/validate',
  protect,
  aiLimiter,
  upload.single('image'),
  upload.validateImageContent,
  issueController.validateImage
);

router.get('/:id', protect, validateRequest({ params: idParamSchema }), issueController.getIssueById);
router.put('/:id', protect, validateRequest({ params: idParamSchema }), issueController.updateIssue);
router.delete('/:id', protect, validateRequest({ params: idParamSchema }), issueController.deleteIssue);

router.get(
  '/:id/media/:filename',
  protect,
  validateRequest({ params: idParamSchema.extend({ filename: z.string().min(1) }) }),
  issueController.getIssueMedia
);
router.post('/:id/vote', protect, validateRequest({ params: idParamSchema }), issueController.voteIssue);
router.post('/:id/comments', protect, validateRequest({ params: idParamSchema, body: commentBody }), issueController.addComment);

router.patch('/:id/approve', protect, authorize('admin'), validateRequest({ params: idParamSchema }), issueController.approveIssue);
router.patch('/:id/reject', protect, authorize('admin'), validateRequest({ params: idParamSchema }), issueController.rejectIssue);
router.patch('/:id/assign', protect, authorize('admin'), validateRequest({ params: idParamSchema }), issueController.assignDepartment);

router.patch(
  '/:id/status',
  protect,
  authorize('admin', 'department'),
  validateRequest({ params: idParamSchema, body: statusBody }),
  issueController.updateDepartmentStatus
);
router.put(
  '/:id/status',
  protect,
  authorize('admin', 'department'),
  validateRequest({ params: idParamSchema, body: statusBody }),
  issueController.updateDepartmentStatus
);

router.get('/:id/logs', protect, validateRequest({ params: idParamSchema }), issueController.getIssueActivityLogs);

module.exports = router;
