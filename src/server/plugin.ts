/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { Plugin } from '@nocobase/server';
import { LazyFormulaField } from './formula-field';
import { evaluators } from '@nocobase/evaluators';

export class PluginFieldLazyFormulaServer extends Plugin {
  afterAdd() {}

  beforeLoad() {
    // Register as 'lazyFormula' to avoid conflicting with the core 'formula' field type.
    // No DB column is created; the value is computed on every read.
    this.db.registerFieldTypes({
      lazyFormula: LazyFormulaField,
    });

    if (!evaluators.get('javascript')) {
      evaluators.register('javascript', (expression: string, scope: Record<string, any> = {}) => {
        try {
          const keys = [];
          const values = [];
          let index = 0;
          
          for (const [k, v] of Object.entries(scope)) {
            if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k)) {
              keys.push(k);
              values.push(v);
            }
          }

          const body = expression.replace(/{{\s*([\w$.-]+)\s*}}/g, (_, path) => {
            const key = `$$${index++}`;
            keys.push(key);
            const val = path.split('.').reduce((acc, part) => acc && acc[part], scope);
            values.push(val);
            return key;
          });

          const finalBody = body.includes('return') ? body : `return (${body});`;
          const fn = new Function(...keys, finalBody);
          return fn(...values);
        } catch (error) {
          console.error('Error evaluating javascript expression:', error);
          return null;
        }
      });
    }
  }

  async load() {}

  async install() {}

  async afterEnable() {}

  async afterDisable() {}

  async remove() {}
}

export default PluginFieldLazyFormulaServer;
