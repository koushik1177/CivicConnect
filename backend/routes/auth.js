const express = require('express');
const router = express.Router();

const authController = require('../controllers/authController');
const { protect } = require('../middlewares/auth');
const { authLimiter } = require('../middlewares/rateLimit');
const { z, validateRequest, strongPasswordSchema, categoryEnum } = require('../middlewares/validateRequest');

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(120),
  email: z.string().trim().email('Valid email is required.').transform((v) => v.toLowerCase()),
  password: strongPasswordSchema,
  role: z.enum(['citizen', 'department', 'admin']).optional().default('citizen'),
  department: categoryEnum.optional().nullable(),
  phone: z.string().trim().max(30).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required.').transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required.'),
});

const profileSchema = z.object({
  name: z.string().trim().min(1, 'Name cannot be empty.').max(120).optional(),
  phone: z.string().trim().max(30).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: strongPasswordSchema,
});

router.post('/register', authLimiter, validateRequest({ body: registerSchema }), authController.register);
router.post('/login', authLimiter, validateRequest({ body: loginSchema }), authController.login);
router.post('/refresh', authLimiter, authController.refresh);
router.post('/logout', authController.logout);
router.get('/csrf', authController.getCsrfToken);
router.get('/me', protect, authController.getMe);
router.patch('/profile', protect, validateRequest({ body: profileSchema }), authController.updateProfile);
router.post('/change-password', protect, validateRequest({ body: changePasswordSchema }), authController.changePassword);

module.exports = router;
