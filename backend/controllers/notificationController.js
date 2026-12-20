const Notification = require("../models/Notification");

const getMyNotifications = async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ recipient: req.user._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean(),
    Notification.countDocuments({ recipient: req.user._id, read: false }),
  ]);

  res.status(200).json({
    success: true,
    unreadCount,
    notifications,
  });
};

const markAsRead = async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id },
    { read: true },
    { new: true }
  );

  if (!notification) {
    return res
      .status(404)
      .json({ success: false, message: "Notification not found." });
  }

  res.status(200).json({ success: true, notification });
};

const markAllAsRead = async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user._id, read: false },
    { $set: { read: true } }
  );
  res.status(200).json({ success: true, message: "All notifications marked as read." });
};

module.exports = { getMyNotifications, markAsRead, markAllAsRead };
