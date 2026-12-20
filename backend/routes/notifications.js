const express = require("express");
const router = express.Router();
const notificationController = require("../controllers/notificationController");
const { protect } = require("../middlewares/auth");
const { validateRequest, idParamSchema } = require("../middlewares/validateRequest");

router.get("/", protect, notificationController.getMyNotifications);
router.patch("/read-all", protect, notificationController.markAllAsRead);
router.patch("/:id/read", protect, validateRequest({ params: idParamSchema }), notificationController.markAsRead);

module.exports = router;
