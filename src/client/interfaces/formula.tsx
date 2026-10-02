/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { CollectionFieldInterface, interfacesProperties } from '@nocobase/client';
import { Evaluator, evaluators } from '@nocobase/evaluators/client';
import { lodash, Registry } from '@nocobase/utils/client';
import { NAMESPACE } from '../locale';

const numberReactions = [
  {
    dependencies: ['dataType'],
    fulfill: {
      state: {
        display: '{{"double, decimal".includes($deps[0]) ? "visible" : "none"}}',
      },
    },
  },
];

const datetimeReactions = [
  {
    dependencies: ['dataType'],
    fulfill: {
      state: {
        display: '{{$deps[0] === "date" ? "visible" : "none"}}',
      },
    },
  },
];

const { defaultProps, dateTimeProps, operators } = interfacesProperties;
const datetimeProperties = {
  'uiSchema.x-component-props.dateFormat': {
    ...lodash.cloneDeep(dateTimeProps['uiSchema.x-component-props.dateFormat']),
    'x-reactions': datetimeReactions,
  },
  'uiSchema.x-component-props.showTime': {
    ...lodash.cloneDeep(dateTimeProps['uiSchema.x-component-props.showTime']),
    'x-reactions': [
      ...(dateTimeProps['uiSchema.x-component-props.showTime']['x-reactions'] as string[]),
      ...datetimeReactions,
    ],
  },
  'uiSchema.x-component-props.timeFormat': {
    ...lodash.cloneDeep(dateTimeProps['uiSchema.x-component-props.timeFormat']),
  },
};

const resolveFormulaDataType = (meta?: any) => {
  return meta?.options?.dataType || meta?.dataType || meta?.type || meta?.uiSchema?.type || 'double';
};

// IMPORTANT: string operators MUST come first.
// RemoteSelect.tsx picks `filterable.operators[0]` as the default search operator.
// If boolean operators were first, searching an association by a lazyFormula title field
// would send `{ field: { $isTruly: 'search text' } }` instead of `{ field: { $includes: 'search text' } }`.
const formulaOperatorGroups = [
  { types: ['string'], operators: operators.string },
  { types: ['integer', 'double', 'bigInt', 'number'], operators: operators.number },
  { types: ['date'], operators: operators.datetime },
  { types: ['boolean'], operators: operators.boolean },
];

const formulaFilterOperators = formulaOperatorGroups.flatMap(({ types, operators: operatorList }) =>
  operatorList.map((operator) => ({
    ...operator,
    visible: (meta: any) => {
      const matches = types.includes(resolveFormulaDataType(meta));
      if (typeof operator.visible === 'function') {
        return operator.visible(meta) && matches;
      }
      return matches;
    },
  })),
);

export class LazyFormulaFieldInterface extends CollectionFieldInterface {
  name = 'lazyFormula';
  type = 'object';
  group = 'advanced';
  order = 1;
  title = `{{t("Lazy Formula", { ns: "${NAMESPACE}" })}}`;
  description = `{{t("Compute formula values using either in-memory evaluation (easy, not filterable) or a SQL generated database column (filterable/sortable).", { ns: "${NAMESPACE}" })}}`;
  sortable = true;
  default = {
    type: 'lazyFormula',
    uiSchema: {
      type: 'string',
      'x-component': 'Formula.Result',
      'x-component-props': {
        stringMode: true,
        step: '1',
      },
      'x-read-pretty': true,
    },
  };
  properties = {
    ...defaultProps,
    mode: {
      type: 'string',
      title: `{{t("Storage mode", { ns: "${NAMESPACE}" })}}`,
      'x-decorator': 'FormItem',
      'x-component': 'Radio.Group',
      'x-disabled': '{{ !createOnly }}',
      required: true,
      default: 'computed',
      enum: [
        {
          value: 'computed',
          label: `{{t("No SQL column (easy formula, not filterable)", { ns: "${NAMESPACE}" })}}`,
        },
        {
          value: 'sql',
          label: `{{t("SQL virtual column (hard formula, but filterable/sortable)", { ns: "${NAMESPACE}" })}}`,
        },
      ],
    },
    dataType: {
      type: 'string',
      title: '{{t("Result type")}}',
      'x-decorator': 'FormItem',
      'x-component': 'Select',
      'x-disabled': '{{ !createOnly }}',
      enum: [
        { value: 'boolean', label: 'Boolean' },
        { value: 'integer', label: 'Integer' },
        { value: 'bigInt', label: 'Big integer' },
        { value: 'double', label: 'Double' },
        { value: 'string', label: 'String' },
        { value: 'date', label: 'Datetime' },
      ],
      required: true,
      default: 'double',
    },
    'uiSchema.x-component-props.step': {
      type: 'string',
      title: '{{t("Precision")}}',
      'x-component': 'Select',
      'x-decorator': 'FormItem',
      required: true,
      default: '0',
      enum: [
        { value: '0', label: '1' },
        { value: '0.1', label: '1.0' },
        { value: '0.01', label: '1.00' },
        { value: '0.001', label: '1.000' },
        { value: '0.0001', label: '1.0000' },
        { value: '0.00001', label: '1.00000' },
      ],
      'x-reactions': numberReactions,
    },
    ...datetimeProperties,
    engine: {
      type: 'string',
      title: `{{t("Calculation engine", { ns: "${NAMESPACE}" })}}`,
      'x-decorator': 'FormItem',
      'x-component': 'Radio.Group',
      enum: Array.from((evaluators as Registry<Evaluator>).getEntities()).reduce(
        (result: any[], [value, options]) => result.concat({ value, ...options }),
        [],
      ),
      required: true,
      default: 'formula.js',
      'x-reactions': [
        {
          dependencies: ['mode'],
          fulfill: {
            state: {
              display: '{{$deps[0] === "computed" ? "visible" : "none"}}',
            },
          },
        },
      ],
    },
    expression: {
      type: 'string',
      required: true,
      'x-component': 'Formula.Expression',
      'x-decorator': 'FormItem',
      'x-component-props': {
        useCurrentFields: '{{ useCurrentFields }}',
      },
      'x-reactions': [
        {
          dependencies: ['mode', 'engine'],
          fulfill: {
            schema: {
              title: `{{$deps[0] === "sql" ? t("SQL Expression", { ns: "${NAMESPACE}" }) : t("Expression")}}`,
              'x-decorator-props': {
                tooltip: `{{$deps[0] === "sql" ? t("Write a SQL expression for your database dialect. e.g. first_name || ' ' last_name", { ns: "${NAMESPACE}" }) : null}}`,
              },
              description: '{{$deps[0] === "computed" ? renderExpressionDescription($deps[1]) : null}}',
            },
          },
        },
      ],
    },
  };
  filterable = {
    operators: formulaFilterOperators,
  };
  titleUsable = true;
}

