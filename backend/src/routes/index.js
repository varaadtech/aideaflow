const express = require('express');
const { Op } = require('sequelize');
const { protect, authorize } = require('../middleware/auth');
const auth = require('../controllers/authController');
const users = require('../controllers/userController');
const projects = require('../controllers/projectController');
const ideas = require('../controllers/ideaController');
const reviews = require('../controllers/reviewController');
const comments = require('../controllers/commentController');
const impl = require('../controllers/implementationController');
const analytics = require('../controllers/analyticsController');
const notifications = require('../controllers/notificationController');
const { AuditLog } = require('../models');
const { asyncHandler, escapeLike } = require('../utils/errors');
const aiProvider = require('../services/ai/provider');
const { getDbMode } = require('../config/db');

const r = express.Router();
const ADMIN = authorize('admin');
const REVIEWER = authorize('reviewer', 'admin');

// System
r.get('/health', (req, res) => res.json({ success: true, status: 'ok', db: getDbMode(), ai: aiProvider.status() }));
r.get('/system/ai-status', protect, (req, res) => res.json({ success: true, ai: aiProvider.status() }));
r.get('/audit', protect, ADMIN, asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.action) where.action = { [Op.like]: `${escapeLike(String(req.query.action).replace(/[^\w.]/g, ''))}%` };
  const logs = await AuditLog.findAll({ where, order: [['createdAt', 'DESC']], limit: Math.min(Number(req.query.limit) || 200, 1000) });
  res.json({ success: true, logs });
}));

// Auth
r.post('/auth/login', auth.login);
r.post('/auth/logout', protect, auth.logout);
r.get('/auth/me', protect, auth.me);
r.post('/auth/register', protect, ADMIN, auth.register);
r.post('/auth/forgot-password', auth.forgotPassword);
r.post('/auth/change-password', protect, auth.changePassword);

// Users (admin)
r.get('/users', protect, ADMIN, users.list);
r.post('/users', protect, ADMIN, users.create);
r.put('/users/:id', protect, ADMIN, users.update);
r.patch('/users/:id/status', protect, ADMIN, users.setStatus);
r.patch('/users/:id/role', protect, ADMIN, users.assignRole);
r.put('/users/:id/projects', protect, ADMIN, users.assignProjects);

// Projects
r.get('/projects', protect, projects.list);
r.get('/projects/:id', protect, projects.get);
r.post('/projects', protect, ADMIN, projects.create);
r.put('/projects/:id', protect, ADMIN, projects.update);
r.patch('/projects/:id/archive', protect, ADMIN, projects.archive);
r.put('/projects/:id/employees', protect, ADMIN, projects.assignEmployees);
r.put('/projects/:id/reviewers', protect, ADMIN, projects.assignReviewers);

// Ideas + AI
r.post('/ideas/ai/duplicates', protect, ideas.aiDuplicates);
r.post('/ideas/ai/suggestions', protect, ideas.aiSuggestions);
r.post('/ideas/ai/quality', protect, ideas.aiQuality);
r.post('/ideas/ai/evaluate', protect, ideas.aiEvaluateDraft);
r.get('/ideas/search', protect, ideas.search);
r.get('/ideas', protect, ideas.list);
r.post('/ideas', protect, ideas.create);
r.get('/ideas/:id', protect, ideas.get);
r.put('/ideas/:id', protect, ideas.update);
r.delete('/ideas/:id', protect, ideas.remove);
r.post('/ideas/:id/evaluate', protect, ideas.evaluate);
r.get('/ideas/:id/duplicates', protect, ideas.duplicates);
r.post('/ideas/:id/review-assist', protect, REVIEWER, ideas.reviewAssist);
r.post('/ideas/:id/link', protect, ideas.link);
r.post('/ideas/:id/merge-proposal', protect, ideas.proposeMerge);
r.patch('/ideas/:id/merge-proposals/:pid', protect, REVIEWER, ideas.decideMerge);
r.delete('/ideas/:id/related/:relatedId', protect, REVIEWER, ideas.dismissRelation);

// Reviews (decisions + audit trail)
r.get('/reviews/mine', protect, REVIEWER, reviews.mine);
r.get('/reviews/:ideaId/history', protect, reviews.history);
r.post('/reviews/:ideaId', protect, REVIEWER, reviews.create);
r.post('/reviews/:ideaId/approve', protect, REVIEWER, reviews.approve);
r.post('/reviews/:ideaId/reject', protect, REVIEWER, reviews.reject);
r.post('/reviews/:ideaId/request-revision', protect, REVIEWER, reviews.requestRevision);
r.post('/reviews/:ideaId/park', protect, REVIEWER, reviews.park);
r.post('/reviews/:ideaId/under-review', protect, REVIEWER, reviews.underReview);

// Comments / discussion
r.get('/comments/:ideaId', protect, comments.list);
r.post('/comments/:ideaId', protect, comments.create);

// Implementation tracking
r.get('/implementations', protect, impl.list);
r.get('/implementations/idea/:ideaId', protect, impl.getByIdea);
r.post('/implementations/idea/:ideaId', protect, ADMIN, impl.create);
r.put('/implementations/:id', protect, impl.update);
r.post('/implementations/:id/milestones', protect, impl.addMilestone);
r.put('/implementations/milestones/:mid', protect, impl.updateMilestone);
r.delete('/implementations/milestones/:mid', protect, impl.deleteMilestone);
r.post('/implementations/:id/updates', protect, impl.addUpdate);
r.post('/implementations/:id/blockers', protect, impl.addBlocker);
r.patch('/implementations/:id/blockers/:bid', protect, impl.updateBlocker);
r.post('/implementations/:id/metrics', protect, impl.addMetric);
r.put('/implementations/metrics/:mid', protect, impl.updateMetric);
r.delete('/implementations/metrics/:mid', protect, ADMIN, impl.deleteMetric);
r.post('/implementations/:id/impact-analysis', protect, impl.impactAnalysis);

// Analytics
r.get('/analytics/employee', protect, analytics.employee);
r.get('/analytics/reviewer', protect, REVIEWER, analytics.reviewer);
r.get('/analytics/organization', protect, ADMIN, analytics.organization);
r.get('/analytics/impact', protect, ADMIN, analytics.impact);
r.get('/analytics/reports', protect, ADMIN, analytics.reports);

// Notifications
r.get('/notifications', protect, notifications.list);
r.patch('/notifications/read-all', protect, notifications.markAllRead);
r.patch('/notifications/:id/read', protect, notifications.markRead);

module.exports = r;
