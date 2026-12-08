/**
 * The substrate's DataViews list over items, each drawn as its ItemRow, the
 * table drawing ItemRow's columns (`ItemTable`), the rows sharing their
 * list's writes.
 */

import { useMemo } from '@wordpress/element';
import DataViewsList from '@newspack-nodes/shared/components/DataViewsList';
import type {
	DataViewsListProps,
	ListField,
} from '@newspack-nodes/shared/components/DataViewsList';
import type { ReactElement } from 'react';
import ItemRow, { ItemRows } from './ItemRow';
import type { Deferred, Item, ItemRowProps } from './ItemRow';
import { COLUMNS, tableFields } from './ItemTable';
import { itemKey } from './format';

/** A further field of an item list, its render taking the row's props. */
export type ItemField = ListField< Item, ItemRowProps >;

/** `DataViewsList`'s props, but its row, and the list's undo window. */
type ItemListProps = Omit<
	DataViewsListProps< Item >,
	'render' | 'rowProps' | 'fields' | 'getItemId'
> & {
	/** What each row and each column's cell take beside the item. */
	rowProps: ItemRowProps;
	/** Further fields, as filters or columns. */
	fields?: ItemField[];
	/** The undo window the rows' writes join. */
	deferred?: Deferred;
};

/**
 * `<ItemList … />`: `DataViewsList` over the items inside `ItemRows`, each
 * drawn as ItemRow and keyed by its `item_key`, a table laying each item
 * out in `ItemTable`'s columns, which take `rowProps` as the row does.
 * `deferred` is the undo window a list taking `z` holds, which its rows'
 * writes join. Every other prop is `DataViewsList`'s, and passes through.
 *
 * @param props `DataViewsList`'s props, but its row.
 * @return The list.
 */
export default function ItemList( {
	deferred,
	fields = [],
	...rest
}: ItemListProps & Record< string, unknown > ): ReactElement {
	const table = useMemo( tableFields, [] );
	return (
		<ItemRows items={ rest.items } deferred={ deferred }>
			<DataViewsList
				render={ ItemRow }
				getItemId={ itemKey }
				fields={ [ ...table, ...fields ] }
				columns={ COLUMNS }
				{ ...rest }
			/>
		</ItemRows>
	);
}
