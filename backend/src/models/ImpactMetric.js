const { BaseModel, sequelize, DataTypes, ID, FK, text, num, bool, date, oneOf } = require('./base');

// Planned values are targets/estimates; actual values are measured results.
// `verified` marks an actual value confirmed by an admin — only verified actuals count as realized impact.
class ImpactMetric extends BaseModel {}

ImpactMetric.init(
  {
    id: ID,
    implementationId: FK(false),
    ideaId: FK(false),
    key: oneOf(['cost_savings', 'hours_saved', 'productivity', 'error_reduction', 'efficiency', 'roi', 'custom']),
    label: text('label', { allowNull: false }),
    unit: text('unit', { allowNull: false, defaultValue: '' }), // USD, hours/yr, %
    planned: num({ defaultValue: null }),
    actual: num({ defaultValue: null }),
    verified: bool(false),
    notes: { type: DataTypes.TEXT },
    recordedById: FK(),
    measuredAt: date(),
  },
  { sequelize, modelName: 'ImpactMetric', tableName: 'impact_metrics' }
);

module.exports = ImpactMetric;
