const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, required: true }, // idea_submitted, review_comment, revision_requested, ...
    title: { type: String, required: true },
    message: { type: String, default: '' },
    link: String, // frontend route
    idea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea' },
    project: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);
notificationSchema.index({ user: 1, read: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
