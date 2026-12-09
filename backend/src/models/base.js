/**
 * BaseModel: Sequelize models that keep the API's JSON contract from the MongoDB era.
 *
 * - `_id`       getter alias for the UUID primary key (the frontend and services use `_id`).
 * - refs        each belongsTo association `alias` with foreign key `fk` behaves like a
 *               Mongoose ref: `doc.alias` is the loaded object when included, otherwise the
 *               bare id; assigning an id (`impl.owner = userId`) sets the foreign key.
 * - toJSON()    `{ _id, ...attributes }` with refs rendered as object-or-id (never `xxxId`),
 *               so API responses keep the same shape as before.
 * - inc()/fields()/order() small helpers that translate Mongo-style projections and sorts.
 */
const { Model, DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const isModel = (v) => v instanceof Model;
const serialize = (v) => (isModel(v) ? v.toJSON() : Array.isArray(v) ? v.map(serialize) : v);

class BaseModel extends Model {
  get _id() {
    return this.dataValues.id;
  }

  static get refs() {
    return this._refs || new Map();
  }

  /** Registers belongsTo aliases (alias -> fk) as Mongoose-style ref accessors. */
  static defineRefs(map) {
    this._refs = new Map([...this.refs, ...Object.entries(map)]);
    for (const [alias, fk] of Object.entries(map)) {
      Object.defineProperty(this.prototype, alias, {
        configurable: true,
        enumerable: false,
        get() {
          // Loaded (object, or null when the include matched nothing) -> that; otherwise the bare id.
          const v = this.dataValues[alias];
          return v !== undefined ? v : this.dataValues[fk] ?? null;
        },
        set(v) {
          if (isModel(v)) {
            this.dataValues[alias] = v;
            if (v.dataValues.id !== undefined && this.dataValues[fk] !== v.dataValues.id) this.set(fk, v.dataValues.id);
            return;
          }
          if (v === null && this.dataValues[alias] === null) return; // Sequelize: include matched nothing
          if (v && typeof v === 'object' && v._id) v = v._id;
          delete this.dataValues[alias];
          this.set(fk, v === undefined || v === '' ? null : String(v));
        },
      });
    }
  }

  /** Allows `Model.create({ project: id })` / `doc.set({ owner: id })` with ref aliases. */
  set(key, value, options) {
    const refs = this.constructor.refs;
    if (refs.size && key && typeof key === 'object' && !isModel(key)) {
      const included = (this._options && this._options.includeNames) || [];
      let copy = null;
      for (const [alias, fk] of refs) {
        if (!Object.prototype.hasOwnProperty.call(key, alias) || included.includes(alias)) continue;
        const v = key[alias];
        if (v !== null && v !== undefined && typeof v === 'object' && !v._id) continue;
        copy = copy || { ...key };
        copy[fk] = v === undefined || v === '' ? null : v && typeof v === 'object' ? String(v._id) : v === null ? null : String(v);
        delete copy[alias];
      }
      if (copy) key = copy;
    }
    return super.set(key, value, options);
  }

  toJSON() {
    const C = this.constructor;
    const out = {};
    if (this.dataValues.id !== undefined) out._id = this.dataValues.id;
    for (const [k, v] of Object.entries(this.dataValues)) {
      if (k === 'id' || (C.hidden && C.hidden.includes(k))) continue;
      out[k] = serialize(v);
    }
    for (const [alias, fk] of C.refs) {
      const loaded = this.dataValues[alias];
      if (loaded !== undefined) out[alias] = serialize(loaded);
      else if (fk in this.dataValues) out[alias] = this.dataValues[fk];
      if (fk !== alias) delete out[fk];
    }
    return C.shapeJSON ? C.shapeJSON(out, this) : out;
  }

  toObject() {
    return this.toJSON();
  }

  /** Mongo-style projection "name code project" -> ['id', 'name', 'code', 'projectId']. */
  static fields(spec) {
    const names = String(spec).split(/\s+/).filter(Boolean).map((f) => this.refs.get(f) || f);
    return ['id', ...new Set(names.filter((f) => f !== '_id' && f !== 'id'))];
  }

  /** Include spec ≈ Mongoose populate(alias, select, nested populate). */
  static inc(as, select, nested) {
    const assoc = this.associations[as];
    if (!assoc) throw new Error(`${this.name} has no association "${as}"`);
    const spec = { association: as, required: false };
    if (select) spec.attributes = assoc.target.fields(select);
    if (nested && nested.length) spec.include = nested;
    if (assoc.associationType === 'BelongsToMany') spec.through = { attributes: [] };
    return spec;
  }

  /**
   * Writes columns directly, bypassing automatic timestamps (≈ Model.collection.updateOne).
   * Used by the seed to backdate records. `values` uses attribute names.
   */
  static async rawUpdate(where, values) {
    const sets = [];
    const replacements = {};
    Object.entries(values).forEach(([attr, v], i) => {
      const field = (this.rawAttributes[attr] && this.rawAttributes[attr].field) || attr;
      sets.push(`"${field}" = :v${i}`);
      replacements[`v${i}`] = v === undefined ? null : v;
    });
    const conds = Object.entries(where).map(([attr, v], i) => {
      const field = (this.rawAttributes[attr] && this.rawAttributes[attr].field) || attr;
      replacements[`w${i}`] = String(v);
      return `"${field}" = :w${i}`;
    });
    await this.sequelize.query(`UPDATE "${this.getTableName()}" SET ${sets.join(', ')} WHERE ${conds.join(' AND ')}`, { replacements });
  }

  static backdate(id, createdAt, updatedAt = createdAt) {
    return this.rawUpdate({ id }, { createdAt, updatedAt });
  }

  /** Loads associations onto this instance in place (≈ doc.populate()). */
  async attach(include) {
    const list = Array.isArray(include) ? include : [include];
    const fresh = await this.constructor.unscoped().findByPk(this.dataValues.id, { attributes: ['id'], include: list });
    if (!fresh) return this;
    for (const i of list) {
      const as = typeof i === 'string' ? i : i.as || i.association;
      this.dataValues[as] = fresh.dataValues[as];
    }
    return this;
  }
}

/**
 * Mongo sort semantics: { submittedAt: -1, createdAt: -1 } -> ORDER BY ... DESC NULLS LAST.
 * Mongo treats null as the smallest value, so ascending puts nulls first.
 */
function order(spec) {
  return Object.entries(spec).map(([k, dir]) => [k, dir === -1 || dir === 'desc' ? 'DESC NULLS LAST' : 'ASC NULLS FIRST']);
}

// ── Attribute helpers ──
const ID = { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true };
const FK = (allowNull = true) => ({ type: DataTypes.UUID, allowNull });

/** Text attribute with Mongoose-like trim/lowercase/uppercase setters. */
function text(name, { allowNull = true, defaultValue, trim = false, lower = false, upper = false, ...rest } = {}) {
  const def = { type: DataTypes.TEXT, allowNull, ...rest };
  if (defaultValue !== undefined) def.defaultValue = defaultValue;
  if (trim || lower || upper) {
    def.set = function setText(v) {
      let s = v;
      if (typeof s === 'string') {
        if (trim) s = s.trim();
        if (lower) s = s.toLowerCase();
        if (upper) s = s.toUpperCase();
      }
      this.setDataValue(name, s);
    };
  }
  return def;
}

const textArray = () => ({ type: DataTypes.ARRAY(DataTypes.TEXT), allowNull: false, defaultValue: [] });
const num = (extra = {}) => ({ type: DataTypes.DOUBLE, allowNull: true, ...extra });
const int = (defaultValue = 0) => ({ type: DataTypes.INTEGER, allowNull: false, defaultValue });
const bool = (defaultValue = false) => ({ type: DataTypes.BOOLEAN, allowNull: false, defaultValue });
const date = () => ({ type: DataTypes.DATE, allowNull: true });
const json = (allowNull = true, defaultValue) => ({ type: DataTypes.JSONB, allowNull, ...(defaultValue !== undefined ? { defaultValue } : {}) });
const oneOf = (values, { allowNull = false, defaultValue } = {}) => ({
  type: DataTypes.TEXT,
  allowNull,
  ...(defaultValue !== undefined ? { defaultValue } : {}),
  validate: { isIn: { args: [values], msg: `must be one of: ${values.join(', ')}` } },
});

module.exports = { BaseModel, sequelize, DataTypes, order, ID, FK, text, textArray, num, int, bool, date, json, oneOf };
