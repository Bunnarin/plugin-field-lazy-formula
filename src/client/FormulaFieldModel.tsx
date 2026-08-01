/**
 * This file is part of the NocoBase (R) project.
 * Copyright (c) 2020-2024 NocoBase Co., Ltd.
 * Authors: NocoBase Team.
 *
 * This project is dual-licensed under AGPL-3.0 and NocoBase Commercial License.
 * For more information, please refer to: https://www.nocobase.com/agreement.
 */

import { EditableItemModel, DisplayItemModel, FilterableItemModel, tExpr } from '@nocobase/flow-engine';
import { Form } from 'antd';
import {
  Checkbox,
  DatePicker,
  FieldModel,
  InputNumber,
  Input as InputString,
} from '@nocobase/client';
import { toFixedByStep } from '@nocobase/utils/client';
import React, { useEffect, useState } from 'react';

const TypedComponents = {
  boolean: Checkbox.ReadPretty,
  integer: InputNumber.ReadPretty,
  bigInt: InputNumber.ReadPretty,
  double: InputNumber.ReadPretty,
  decimal: InputNumber.ReadPretty,
  number: InputNumber.ReadPretty,
  date: DatePicker.ReadPretty,
  string: InputString.ReadPretty,
};

const EditableComponents = {
  boolean: Checkbox,
  integer: InputNumber,
  bigInt: InputNumber,
  double: InputNumber,
  decimal: InputNumber,
  number: InputNumber,
  date: DatePicker,
  string: InputString,
};



const resolveFormulaUsageFlags = (form: any, ctx?: any) => {
  const flags = form?.props?.['x-flag'] || ctx?.flags || {};
  const hasFlags = !!flags && Object.keys(flags).length > 0;
  const isFilterContext = !!(flags?.isInFilterFormBlock || flags?.isInFilterAction);
  const isDefaultValueDialog = !!flags?.isInSetDefaultValueDialog;
  return { flags, hasFlags, isFilterContext, isDefaultValueDialog };
};

export function FormulaResult(props) {
  const { value, collectionField, form, id, context, ...others } = props;
  const { dataType } = collectionField?.options || {};
  const [editingValue, setEditingValue] = useState(value);
  const { flags, isFilterContext, isDefaultValueDialog } = resolveFormulaUsageFlags(form, context);

  useEffect(() => {
    setEditingValue(value);
  }, [value]);

  // 筛选/默认值等场景下需要可编辑组件
  if (isFilterContext || isDefaultValueDialog) {
    const EditableComp = EditableComponents[dataType] ?? InputString;
    return <EditableComp {...others} value={value} onChange={(...args) => others?.onChange?.(...args)} />;
  }

  const Component = TypedComponents[dataType] ?? InputString;
  if (!collectionField) {
    return;
  }
  return (
    <Component {...others} value={dataType === 'double' ? toFixedByStep(editingValue, props.step) : editingValue} />
  );
}

export class FormulaFieldModel extends FieldModel {
  render() {
    return (
      <FormulaResult
        {...this.props}
        collectionField={this.context.collectionField}
        form={this.context.form}
        context={this.context}
      />
    );
  }
}

FormulaFieldModel.registerFlow({
  key: 'formulaNumberSettings',
  sort: 500,
  title: tExpr('Number settings'),
  steps: {
    format: {
      title: tExpr('Number format'),
      use: 'numberFormat',
      hideInSettings(ctx) {
        const dataType = ctx?.collectionField?.dataType;
        return !['double', 'bigInt', 'integer', 'number', 'decimal'].includes(dataType);
      },
    },
    dateFormat: {
      use: 'dateDisplayFormat',
      title: tExpr('Date display format'),
      hideInSettings(ctx) {
        const dataType = ctx?.collectionField?.dataType;
        return dataType !== 'date';
      },
    },
  },
});

EditableItemModel.bindModelToInterface('FormulaFieldModel', ['lazyFormula'], { isDefault: true });

DisplayItemModel.bindModelToInterface('DisplayCheckboxFieldModel', ['lazyFormula'], {
  isDefault: true,
  when(ctx, fieldInstance) {
    if (fieldInstance.type === 'lazyFormula') {
      return fieldInstance.dataType === 'boolean';
    }
    return true;
  },
});

DisplayItemModel.bindModelToInterface('DisplayDateTimeFieldModel', ['lazyFormula'], {
  isDefault: true,
  when(ctx, fieldInstance) {
    if (fieldInstance.type === 'lazyFormula') {
      return fieldInstance.dataType === 'date';
    }
    return true;
  },
});

DisplayItemModel.bindModelToInterface('DisplayTextFieldModel', ['lazyFormula'], {
  isDefault: true,
  when(ctx, fieldInstance) {
    if (fieldInstance.type === 'lazyFormula') {
      return fieldInstance.dataType === 'string';
    }
    return true;
  },
});

DisplayItemModel.bindModelToInterface('DisplayNumberFieldModel', ['lazyFormula'], {
  isDefault: true,
  when(ctx, fieldInstance) {
    if (fieldInstance.type === 'lazyFormula') {
      return ['double', 'bigInt', 'integer'].includes(fieldInstance.dataType);
    }
    return true;
  },
});

FilterableItemModel.bindModelToInterface('FormulaFieldModel', ['lazyFormula'], {
  isDefault: true,
  when(ctx) {
    const { hasFlags, isFilterContext } = resolveFormulaUsageFlags(ctx?.form, ctx);
    return hasFlags && !isFilterContext;
  },
});

// 在筛选场景下使用可编辑模型，按 dataType 选择合适的组件
FilterableItemModel.bindModelToInterface('InputFieldModel', ['lazyFormula'], {
  isDefault: false,
  when(ctx, fieldInstance) {
    const { isFilterContext } = resolveFormulaUsageFlags(ctx?.form, ctx);
    if (!isFilterContext) return false;
    const dataType = fieldInstance?.dataType;
    return !['date', 'boolean', 'integer', 'bigInt', 'double', 'decimal', 'number'].includes(dataType);
  },
});

FilterableItemModel.bindModelToInterface('DateTimeFilterFieldModel', ['lazyFormula'], {
  isDefault: false,
  when(ctx, fieldInstance) {
    const { isFilterContext } = resolveFormulaUsageFlags(ctx?.form, ctx);
    return isFilterContext && fieldInstance?.dataType === 'date';
  },
});

FilterableItemModel.bindModelToInterface('CheckboxFieldModel', ['lazyFormula'], {
  isDefault: false,
  when(ctx, fieldInstance) {
    const { isFilterContext } = resolveFormulaUsageFlags(ctx?.form, ctx);
    return isFilterContext && fieldInstance?.dataType === 'boolean';
  },
});

FilterableItemModel.bindModelToInterface('NumberFieldModel', ['lazyFormula'], {
  isDefault: false,
  when(ctx, fieldInstance) {
    const { isFilterContext } = resolveFormulaUsageFlags(ctx?.form, ctx);
    if (!isFilterContext) return false;
    return ['integer', 'bigInt', 'double', 'decimal', 'number'].includes(fieldInstance?.dataType);
  },
});
