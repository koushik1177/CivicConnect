const express = require('express');
const router = express.Router();
const confirmationController = require('../controllers/confirmationController');
const { protect } = require('../middlewares/auth');
const { z, validateRequest, idParamSchema } = require('../middlewares/validateRequest');

const confirmBody = z.object({
  confidence: z.coerce.number().int().min(1).max(5).optional().default(5),
});

router.get('/user/confirmations', protect, confirmationController.getUserConfirmations);
router.post('/:id/confirm', protect, validateRequest({ params: idParamSchema, body: confirmBody }), confirmationController.addConfirmation);
router.get('/:id/confirmations', protect, validateRequest({ params: idParamSchema }), confirmationController.getIssueConfirmations);

module.exports = router;
