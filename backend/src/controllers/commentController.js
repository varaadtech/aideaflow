const { Comment } = require('../models');
const { asyncHandler, ApiError } = require('../utils/errors');
const { accessibleProjectIds } = require('../middleware/auth');
const { findIdea } = require('../services/ideaService');
const { notify, notifyProjectReviewers } = require('../services/notificationService');

const AUTHOR = () => Comment.inc('author', 'name role department');

async function ideaFor(req) {
  const idea = await findIdea(req.params.ideaId);
  if (!idea) throw ApiError.notFound('Idea not found');
  if (req.user.role === 'admin') return idea;
  if (String(idea.submittedBy) === String(req.user._id)) return idea;
  const ids = await accessibleProjectIds(req.user);
  if (!ids.includes(String(idea.project))) throw ApiError.forbidden('You do not have access to this idea');
  return idea;
}

exports.list = asyncHandler(async (req, res) => {
  const idea = await ideaFor(req);
  const comments = await Comment.findAll({ where: { ideaId: idea._id }, include: [AUTHOR()], order: [['createdAt', 'ASC']] });
  res.json({ success: true, comments });
});

// POST /api/comments/:ideaId { body, parent?, kind? }
exports.create = asyncHandler(async (req, res) => {
  const idea = await ideaFor(req);
  const body = String(req.body.body || '').trim();
  if (body.length < 2) throw ApiError.badRequest('Comment cannot be empty');
  if (body.length > 4000) throw ApiError.badRequest('Comment is too long (max 4000 characters)');
  let kind = req.body.kind || 'discussion';
  if (req.user.role === 'employee' && kind === 'review_note') kind = 'discussion';
  if (req.body.parent) {
    const parent = await Comment.findOne({ where: { id: String(req.body.parent), ideaId: idea._id } });
    if (!parent) throw ApiError.badRequest('Parent comment not found on this idea');
  }
  const comment = await Comment.create({ idea: idea._id, author: req.user._id, body, parent: req.body.parent || null, kind });
  await comment.attach(AUTHOR());

  const isOwner = String(idea.submittedBy) === String(req.user._id);
  if (isOwner) {
    await notifyProjectReviewers(idea.project, {
      type: 'employee_responded',
      title: kind === 'revision_response' ? 'Employee responded to revision request' : 'New comment from submitter',
      message: `${req.user.name} on ${idea.ideaId}: “${body.slice(0, 100)}”`,
      link: `/reviewer/ideas/${idea._id}`,
      idea: idea._id,
      project: idea.project,
    }, req.user._id);
  } else {
    await notify(idea.submittedBy, {
      type: 'review_comment',
      title: `${req.user.role === 'reviewer' ? 'Reviewer' : 'New'} comment on your idea`,
      message: `${req.user.name} on ${idea.ideaId}: “${body.slice(0, 100)}”`,
      link: `/employee/ideas/${idea._id}`,
      idea: idea._id,
      project: idea.project,
    });
  }
  res.status(201).json({ success: true, comment });
});
