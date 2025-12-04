const express = require('express');
const router = express.Router();
const { auth, checkRole } = require('../middlewares/auth');
const { logger } = require('../utils/logger');
const { cacheUtils } = require('../config/redis');
const webSocketService = require('../services/websocketService');

// Get user notifications
router.get('/', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 50, offset = 0 } = req.query;
    const cacheKey = `notifications:${userId}`;

    // Try to get notifications from cache
    let notifications = await cacheUtils.get(cacheKey);

    // Log for debugging (can be removed later)
    logger.info(`Fetching notifications for user ${userId} (${req.user.email}):`, {
      cacheKey: cacheKey,
      cachedType: typeof notifications,
      isArray: Array.isArray(notifications),
      notificationCount: Array.isArray(notifications) ? notifications.length : 0
    });

    // Ensure we always work with an array and never inject mock/static data
    if (!Array.isArray(notifications)) {
      notifications = [];
    }

    // Apply pagination
    const paginatedNotifications = notifications.slice(offset, offset + limit);
    const unreadCount = notifications.filter(n => !n.isRead).length;

    res.json({
      success: true,
      notifications: paginatedNotifications,
      unreadCount,
      total: notifications.length
    });
  } catch (error) {
    logger.error('Error fetching notifications:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch notifications',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
});

// Mark notification as read
router.patch('/:id/read', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    const notificationId = req.params.id;
    
    // Get notifications from cache
    let notifications = await cacheUtils.get(`notifications:${userId}`) || [];
    
    // Update notification
    notifications = notifications.map(notif => 
      notif.id == notificationId 
        ? { ...notif, isRead: true }
        : notif
    );
    
    // Save back to cache
    await cacheUtils.set(`notifications:${userId}`, notifications, 3600);
    
    res.json({
      success: true,
      message: 'Notification marked as read'
    });
  } catch (error) {
    logger.error('Error marking notification as read:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to mark notification as read'
    });
  }
});

// Mark all notifications as read
router.patch('/mark-all-read', auth, async (req, res) => {
  try {
    const userId = req.user.id;
    
    // Get notifications from cache
    let notifications = await cacheUtils.get(`notifications:${userId}`) || [];
    
    // Mark all as read
    notifications = notifications.map(notif => ({ ...notif, isRead: true }));
    
    // Save back to cache
    await cacheUtils.set(`notifications:${userId}`, notifications, 3600);
    
    res.json({
      success: true,
      message: 'All notifications marked as read'
    });
  } catch (error) {
    logger.error('Error marking all notifications as read:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to mark all notifications as read'
    });
  }
});

// Create notification (admin only)
router.post('/create', auth, checkRole(['admin']), async (req, res) => {
  try {
    const { userId, type, title, message, priority = 'medium' } = req.body;
    
    const notification = {
      id: Date.now(),
      type,
      title,
      message,
      timestamp: new Date().toISOString(),
      isRead: false,
      priority
    };
    
    // Store notification in cache
    const notifications = await cacheUtils.get(`notifications:${userId}`) || [];
    notifications.unshift(notification);
    await cacheUtils.set(`notifications:${userId}`, notifications, 3600);
    
    // Send real-time notification via WebSocket
    await webSocketService.sendNotification(userId, notification);
    
    res.json({
      success: true,
      message: 'Notification created and sent',
      notification
    });
  } catch (error) {
    logger.error('Error creating notification:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create notification'
    });
  }
});

// Send system-wide notification (admin only)
router.post('/broadcast', auth, checkRole(['admin']), async (req, res) => {
  try {
    const { type, title, message, priority = 'medium', targetRole } = req.body;
    
    const notification = {
      id: Date.now(),
      type,
      title,
      message,
      timestamp: new Date().toISOString(),
      isRead: false,
      priority
    };
    
    // Send to all users or specific role
    if (targetRole) {
      webSocketService.broadcastToRoom(`role:${targetRole}`, 'notification', notification);
    } else {
      webSocketService.broadcastToAll('notification', notification);
    }
    
    res.json({
      success: true,
      message: 'Notification broadcasted',
      notification
    });
  } catch (error) {
    logger.error('Error broadcasting notification:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to broadcast notification'
    });
  }
});

module.exports = router;
