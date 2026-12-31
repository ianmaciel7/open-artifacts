import type { ColumnId } from '@openhandoff/sheets-core';
import type { ImportSheetColumnLabel } from '../state/initial-state.ts';
/** A column of a sheet with its letters and the name in its header cell. */
export interface SheetColumnNamed extends ImportSheetColumnLabel {
  columnId: ColumnId;
}
