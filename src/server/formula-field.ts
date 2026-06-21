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
  engine: string;
  expression: string;
  dataType?: string;
}

export class LazyFormulaField extends Field {
  /**
   * Return VIRTUAL so Sequelize does NOT create a DB column for this field.
   * The value is computed on every read via the afterFind hook.
   */
  get dataType() {
    return DataTypes.VIRTUAL;
  }

  calculate(scope: Record<string, any>) {
    const { expression, engine = 'math.js', dataType = 'double' } = this.options;
    const evaluate = evaluators.get(engine);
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
    // Use a unique hook name per field so multiple lazyFormula fields on the
    // same collection don't clobber each other when unregistered.
    this.collection.model.addHook('afterFind', `lazyFormula_${this.name}`, this.afterFindField as any);
  }

  unbind() {
    this.collection.model.removeHook('afterFind', `lazyFormula_${this.name}`);
    super.unbind();
  }
}
