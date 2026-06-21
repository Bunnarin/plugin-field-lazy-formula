/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { Plugin } from '@nocobase/client';
import { Formula } from './components';
import { FormulaComponentFieldSettings } from './FormulaComponentFieldSettings';
import { LazyFormulaFieldInterface } from './interfaces/formula';
import { renderExpressionDescription } from './scopes';
import { FormulaFieldModel } from './FormulaFieldModel';
import { FlowModel } from '@nocobase/flow-engine';
import { evaluators } from '@nocobase/evaluators/client';

export class PluginFieldFormulaClient extends Plugin {
  expressionFields = [
    'checkbox',
    'number',
    'percent',
    'integer',
    'number',
    'percent',
    'input',
    'textarea',
    'email',
    'phone',
    'date',
    'datetime',
    'datetimeNoTz',
    'unixTimestamp',
    'createdAt',
    'updatedAt',
    'radioGroup',
    'checkboxGroup',
    'select',
    'multipleSelect',
  ];
  registerExpressionFieldInterface(data: string | string[]) {
    if (Array.isArray(data)) {
      const result = this.expressionFields.concat(data);
      this.expressionFields = result;
    } else {
      this.expressionFields.push(data);
    }
  }
  async load() {
    if (!evaluators.get('javascript')) {
      evaluators.register('javascript', {
        label: 'JavaScript',
        tooltip: 'Evaluate raw JavaScript code.',
        evaluate: (expression: string, scope: Record<string, any> = {}) => {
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
        }
      });
    }

    this.app.addComponents({
      Formula,
    });
    this.app.addScopes({
      renderExpressionDescription,
    });
    this.app.dataSourceManager.addFieldInterfaces([LazyFormulaFieldInterface]);
    this.app.schemaSettingsManager.add(FormulaComponentFieldSettings);
    this.flowEngine.registerModels({
      FormulaFieldModel,
    });
  }
}

export default PluginFieldFormulaClient;
