/**
 * The "Organization" project is company-wide and mandatory: every employee is a member,
 * so anyone can share ideas for new innovation even if they have no other project.
 */
const { Project, User, Idea } = require('../models');

const ORG_DEFAULTS = {
  name: 'Organization',
  code: 'ORG',
  department: 'Company-wide',
  description: 'Company-wide innovation channel. Every employee is a member and can share ideas for new innovation, better ways of working and a better workplace.',
  color: 'amber',
  strategicGoals: ['Encourage innovation from every employee', 'Improve employee experience and ways of working', 'Reduce manual effort across the company'],
  organizationWide: true,
};

const getOrgProject = () => Project.findOne({ organizationWide: true });

/** Adds the Organization project to an employee's project list (no-op for other roles). */
async function withOrgProject(role, projectIds = []) {
  if (role !== 'employee') return projectIds;
  const org = await getOrgProject();
  if (!org) return projectIds;
  const ids = projectIds.map(String);
  return ids.includes(String(org._id)) ? ids : [...ids, String(org._id)];
}

/** Keeps every employee in the Organization project, on both sides of the relationship. */
async function syncOrgMembership() {
  const org = await getOrgProject();
  if (!org) return;
  const employees = await User.find({ role: 'employee' }).select('_id');
  const ids = employees.map((u) => u._id);
  await Project.updateOne({ _id: org._id }, { $set: { employees: ids } });
  await User.updateMany({ _id: { $in: ids } }, { $addToSet: { assignedProjects: org._id } });
  await User.updateMany({ role: { $ne: 'employee' }, assignedProjects: org._id, _id: { $nin: org.reviewers } }, { $pull: { assignedProjects: org._id } });
}

/** Run at startup: creates the Organization project if missing and tidies data from older versions. */
async function runStartupChecks() {
  if (!(await getOrgProject())) {
    const admin = await User.findOne({ role: 'admin', isActive: true }).select('_id');
    const taken = await Project.exists({ code: ORG_DEFAULTS.code });
    await Project.create({ ...ORG_DEFAULTS, code: taken ? 'ORG-WIDE' : ORG_DEFAULTS.code, owner: admin?._id, startDate: new Date() });
    console.log('✓ Created the company-wide Organization project');
  }
  await syncOrgMembership();
  // The "Under Review" status was removed: ideas left in it go back to Submitted.
  const res = await Idea.collection.updateMany({ status: 'under_review' }, { $set: { status: 'submitted' } });
  if (res.modifiedCount) console.log(`✓ Moved ${res.modifiedCount} idea(s) from Under Review back to Submitted`);
}

module.exports = { ORG_DEFAULTS, getOrgProject, withOrgProject, syncOrgMembership, runStartupChecks };
