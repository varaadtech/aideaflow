const mongoose = require('mongoose');

const statusHistorySchema = new mongoose.Schema(
  {
    idea: { type: mongoose.Schema.Types.ObjectId, ref: 'Idea', required: true, index: true },
    from: String,
    to: { type: String, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    changedByName: String,
    role: String, // employee | reviewer | admin | system
    note: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model('StatusHistory', statusHistorySchema);
