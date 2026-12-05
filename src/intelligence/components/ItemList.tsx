/**
 * The substrate's DataViews list over items, each drawn as its ItemRow, the
 * table drawing ItemRow's columns (`ItemTable`), the rows sharing their
 * list's writes.
 */

import { useMemo } from '@wordpress/element';
import DataViewsList from '@newspack-nodes/shared/components/DataViewsList';
import type { DataViewsListProps } from '@newspack-nodes/shared/components/DataViewsList';
import type { ReactElement } from 'react';
import ItemRow, { ItemRows } from './ItemRow';
import type { Deferred, Item } from './ItemRow';
import { COLUMNS, tableFields } from './ItemTable';
import { itemKey } from './format';

/** `DataViewsList`'s props, `render` optional, and the list's undo window. */
type ItemListProps = Omit<
	DataViewsListProps< Item >,
	'render' | 'getItemId'
> &
	Partial< Pick< DataViewsListProps< Item >, 'render' > > & {
		deferred?: Deferred;
	};

/**
 * `<ItemList … />`: `DataViewsList` over the items inside `ItemRows`, each
 * drawn as `render`, ItemRow unless named, and keyed by its `item_key`.
 * Drawn as ItemRow, a table lays each item out in `ItemTable`'s columns,
 * which take `rowProps` as the row does; a list naming its own row draws it
 * in every layout. `deferred` is the undo window a list taking `z` holds,
 * which its rows' writes join. Every other prop is `DataViewsList`'s, and
 * passes through.
 *
 * @param props `DataViewsList`'s props, `render` optional.
 * @return The list.
 */
export default function ItemList( {
	render = ItemRow,
	deferred,
	fields = [],
	...rest
}: ItemListProps & Record< string, unknown > ): ReactElement {
	const table = useMemo( tableFields, [] );
	const columned = ItemRow === render;
	return (
		<ItemRows items={ rest.items } deferred={ deferred }>
			<DataViewsList
				render={ render }
				getItemId={ itemKey }
				fields={ columned ? [ ...table, ...fields ] : fields }
				columns={ columned ? COLUMNS : undefined }
				{ ...rest }
			/>
		</ItemRows>
	);
}
