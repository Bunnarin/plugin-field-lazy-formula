/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { BaseFieldOptions, DataTypes, Field } from '@nocobase/database';
import { evaluators } from '@nocobase/evaluators';
import { toDbType } from '../utils';

export interface LazyFormulaFieldOptions extends BaseFieldOptions {
  type: 'lazyFormula';
  engine?: string;
  expression: string;
  dataType?: string;
}

/**
 * Maps our `dataType` option to the SQL column type string for each dialect.
 */
function toSqlType(dataType: string, dialect: string): string {
  switch (dataType) {
    case 'integer': return 'INTEGER';
    case 'bigInt': return 'BIGINT';
    case 'decimal': return 'DECIMAL';
    case 'boolean': return dialect === 'postgres' ? 'BOOLEAN' : 'TINYINT(1)';
    case 'date': return dialect === 'postgres' ? 'TIMESTAMPTZ' : 'DATETIME';
    case 'string': return dialect === 'postgres' ? 'TEXT' : 'VARCHAR(255)';
    case 'double':
    default:
      return 'DOUBLE PRECISION';
  }
}

export class LazyFormulaField extends Field {
  /**
   * For 'sql' mode: return a real DataType so Sequelize SELECTs the generated column.
   * For 'computed' mode: return VIRTUAL (value is evaluated client-side, never stored).
   */
  get dataType() {
    const { mode = 'computed', dataType = 'double' } = this.options;
    if (mode !== 'sql') {
      return DataTypes.VIRTUAL;
    }
    switch (dataType) {
      case 'integer':  return DataTypes.INTEGER;
      case 'bigInt':   return DataTypes.BIGINT;
      case 'decimal':  return DataTypes.DECIMAL;
      case 'boolean':  return DataTypes.BOOLEAN;
      case 'date':     return DataTypes.DATE;
      case 'string':   return DataTypes.STRING;
      case 'double':
      default:
        return DataTypes.DOUBLE;
    }
  }

  /**
   * Runs after the table is synced. Drops any existing plain column with this
   * name and adds a proper "GENERATED ALWAYS AS (...) VIRTUAL" column.
   */
  syncGeneratedColumn = async (options?: any) => {
    const { expression, dataType = 'double', name } = this.options;
    const tableName = this.collection.model.tableName;
    const colName = this.columnName();
    const sequelize = this.database.sequelize;
    const dialect = sequelize.getDialect();
    const sqlType = toSqlType(dataType, dialect);
    const qi = sequelize.getQueryInterface() as any;
    const transaction = options?.transaction;

    // Check if column already exists
    const colsRaw = await sequelize.query(
      qi.queryGenerator.describeTableQuery(tableName),
      { type: 'SELECT', transaction },
    );
    const existingCols: string[] = (colsRaw as any[]).map((r: any) => (r.Field ?? r.column_name ?? r.name ?? '').toLowerCase());
    const exists = existingCols.includes(colName.toLowerCase());

    if (dialect === 'sqlite') {
      // SQLite does not support ALTER TABLE ADD GENERATED columns;
      // we must rebuild the table. Skip if column already present.
      if (!exists) {
        await sequelize.query(
          `ALTER TABLE \`${tableName}\` ADD COLUMN \`${colName}\` ${sqlType} GENERATED ALWAYS AS (${expression}) VIRTUAL`,
          { transaction },
        );
      }
    } else if (dialect === 'mysql' || dialect === 'mariadb') {
      if (exists) {
        await sequelize.query(`ALTER TABLE \`${tableName}\` DROP COLUMN \`${colName}\``, { transaction });
      }
      await sequelize.query(
        `ALTER TABLE \`${tableName}\` ADD COLUMN \`${colName}\` ${sqlType} GENERATED ALWAYS AS (${expression}) VIRTUAL`,
        { transaction },
      );
    } else if (dialect === 'postgres') {
      if (exists) {
        await sequelize.query(`ALTER TABLE "${tableName}" DROP COLUMN "${colName}"`, { transaction });
      }
      
      let generationType = 'STORED';
      try {
        const versionRows: any = await sequelize.query(`SELECT current_setting('server_version_num') as version`, { 
          type: 'SELECT', 
          transaction 
        });
        const versionNum = parseInt(versionRows?.[0]?.version || '0', 10);
        if (versionNum >= 180000) {
           generationType = 'VIRTUAL';
        }
      } catch (e) {
        // Fallback to STORED on error
        this.database.logger?.warn('[lazyFormula] Failed to check Postgres version, falling back to STORED');
      }

      await sequelize.query(
        `ALTER TABLE "${tableName}" ADD COLUMN "${colName}" ${sqlType} GENERATED ALWAYS AS (${expression}) ${generationType}`,
        { transaction },
      );
    } else {
      this.database.logger?.warn(
        `[lazyFormula] Dialect "${dialect}" is not explicitly supported for generated columns. Skipping.`,
      );
    }
  };

  calculate(scope: Record<string, any>) {
    const { expression, engine = 'math.js', dataType = 'double' } = this.options;
    const evaluate = evaluators.get(engine);
    if (!evaluate) return null;
    try {
      const result = evaluate(expression, scope);
      return toDbType(result, dataType);
    } catch (e) {
      console.error(e);
    }
    return null;
  }

  /**
   * Called by Sequelize after every find/findOne/findAll.
   * Populates the virtual field value on each instance so the API
   * response includes it exactly like a real persisted field.
   */
  afterFindField = (instances: any) => {
    if (!instances) return;
    const records = Array.isArray(instances) ? instances : [instances];
    const { name } = this.options;
    for (const instance of records) {
      if (!instance || typeof instance.toJSON !== 'function') continue;
      try {
        const scope = instance.toJSON();
        const result = this.calculate(scope);
        // Use { raw: true } to bypass Sequelize's virtual field setter guard
        instance.set(name, result, { raw: true });
      } catch (e) {
        // Silently skip if the instance has no data yet (e.g. during association loading)
      }
    }
  };

  bind() {
    super.bind();
    if (this.options.mode === 'sql') {
      this.on('afterSync', this.syncGeneratedColumn);
    } else {
      this.collection.model.addHook('afterFind', `lazyFormula_${this.name}`, this.afterFindField as any);
    }
  }

  unbind() {
    if (this.options.mode === 'sql') {
      this.off('afterSync', this.syncGeneratedColumn);
    } else {
      this.collection.model.removeHook('afterFind', `lazyFormula_${this.name}`);
    }
    super.unbind();
  }
}


