import { type ColumnDef, type RowData, tableFeatures } from '@tanstack/angular-table'

export const coreTableFeatures = tableFeatures({})

export type CoreTableFeatures = typeof coreTableFeatures

export type TableColumn<TData extends RowData> = ColumnDef<CoreTableFeatures, TData>
