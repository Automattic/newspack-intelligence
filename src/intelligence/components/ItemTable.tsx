/**
 * An item list's table: one column per thing a row's card shows in brief,
 * each drawn as the card draws it. The title cell carries the card's menu,
 * Save and the exclusion within it, its other copies and how it was read,
 * and the Clients cell its pills, removable as the card's are. The summary,
 * the excerpt and why an item ranks stay on the card.
 */

import { __ } from '@wordpress/i18n';
import Cite from './Cite';
import Refusal from './Refusal';
import {
	ItemDay,
	ItemKind,
	ItemSource,
	Pills,
	clientsOf,
	importanceText,
	kindCheckText,
	removerOf,
	todayUtc,
	useCopies,
	useListWrites,
	useRowMenu,
} from './ItemRow';
import type { ComponentType, ReactElement, ReactNode } from 'react';
import type { Field } from '@wordpress/dataviews';
import type { Item, SaveItem, Writes } from './ItemRow';

/** A cell's props: its item and the row's props. */
type CellProps = { item: Item } & Record< string, unknown >;

/** A column's cell, drawing its item. */
type Cell = ( props: CellProps ) => ReactNode;

/** The table's columns by field id, the title first. */
export const COLUMNS = [
	'title',
	'item_kind',
	'item_source',
	'time',
	'clients',
	'importance',
];

/**
 * A cell drawing `Draw` for an item still shown, and nothing for one
 * excluded; `Draw` takes the cell's props and the list's writes.
 *
 * @param Draw The cell's content.
 * @return The cell.
 */
const shown = ( Draw: ComponentType< CellProps & { writes: Writes } > ): Cell =>
	function Cell( props: CellProps ) {
		const writes = useListWrites();
		return writes.excluded( props.item ) ? null : (
			<Draw { ...props } writes={ writes } />
		);
	};

/**
 * The title cell, one block stacking its parts in the flex row DataViews
 * draws it in: any refusal the row's writes met, the title citing its URL
 * beside the row's menu, which offers Save and the exclusion where the
 * reader may use them, the toggle opening its other copies, and how it was
 * read while that is open; "Excluded." for an item excluded.
 *
 * @param props The item, the row's handlers and the reader's role.
 * @return The cell.
 */
function TitleCell( {
	item,
	onOpenEntity,
	onSave,
	canTune,
}: {
	/** The item. */
	item: Item;
	/** Opens an entity. */
	onOpenEntity: ( key: string ) => void;
	/** Saves the item; absent for a reader. */
	onSave?: SaveItem;
	/** Whether the reader holds tune. */
	canTune?: boolean;
} ): ReactElement {
	const writes = useListWrites();
	const copies = useCopies( item, todayUtc() );
	const { menu, drawer } = useRowMenu( item, {
		onOpenEntity,
		onSave,
		onExclude: canTune ? () => writes.exclude( item ) : undefined,
		canTune,
	} );
	if ( writes.excluded( item ) ) {
		return (
			<p className="newspack-nodes-status is-muted" role="status">
				{ __( 'Excluded.', 'newspack-intelligence' ) }
			</p>
		);
	}
	return (
		<div>
			<Refusal error={ writes.refusalOf( item ) } />
			<div className="newspack-intelligence__item-head">
				<strong className="newspack-intelligence__item-title">
					<Cite url={ item.url } title={ item.title } />
				</strong>
				{ menu }
			</div>
			{ copies.toggle && (
				<p className="newspack-nodes-status is-muted">
					{ copies.toggle }
				</p>
			) }
			{ copies.list }
			{ drawer }
		</div>
	);
}

/**
 * An item's open clients as its pills, each removable for a reader holding
 * tune.
 *
 * @param props The item, the list's writes and the reader's role.
 * @return The pills.
 */
function ClientPills( {
	item,
	writes,
	onOpenEntity,
	canTune,
}: {
	/** The item. */
	item: Item;
	/** The list's writes. */
	writes: Writes;
	/** Opens an entity. */
	onOpenEntity: ( key: string ) => void;
	/** Whether the reader holds tune. */
	canTune?: boolean;
} ): ReactElement | null {
	return (
		<Pills
			lead={ clientsOf( writes.entitiesOf( item ) ) }
			rest={ [] }
			onOpenEntity={ onOpenEntity }
			onRemove={ removerOf( writes, item, canTune ) }
		/>
	);
}

/**
 * The kind cell, one block stacking the kind's badge over its kind check
 * (`kindCheckText()`), as the card's meta line shows both.
 *
 * @param props The item whose kind it shows.
 * @return The cell.
 */
function KindCell( {
	item,
}: {
	/** The item. */
	item: Item;
} ): ReactElement {
	return (
		<div>
			<ItemKind item={ item } />
			{ item.kind_check && (
				<p className="newspack-nodes-status is-muted">
					{ kindCheckText( item.kind_check, todayUtc() ) }
				</p>
			) }
		</div>
	);
}

/**
 * An item's importance in words.
 *
 * @param props The item whose importance it words.
 * @return The words.
 */
const Importance = ( {
	item,
}: {
	/** The item. */
	item: Item;
} ): string | null => importanceText( item );

/** Each column's cell, by field id. */
const CELLS: Record< string, Cell > = {
	title: TitleCell,
	item_kind: shown( KindCell ),
	item_source: shown( ItemSource ),
	time: shown( ItemDay ),
	clients: shown( ClientPills ),
	importance: shown( Importance ),
};

/**
 * The table's fields: each column headed and drawn, none sorted, hidden or
 * moved from its header, since Search's Sort select is the one order.
 *
 * @return The DataViews fields.
 */
export function tableFields(): Array< Field< Item > > {
	const labels: Record< string, string > = {
		title: __( 'Title', 'newspack-intelligence' ),
		item_kind: __( 'Kind', 'newspack-intelligence' ),
		item_source: __( 'Source', 'newspack-intelligence' ),
		time: __( 'Date', 'newspack-intelligence' ),
		clients: __( 'Clients', 'newspack-intelligence' ),
		importance: __( 'Importance', 'newspack-intelligence' ),
	};
	return COLUMNS.map( ( id ) => ( {
		id,
		label: labels[ id ],
		render: CELLS[ id ],
		enableHiding: false,
		enableSorting: false,
	} ) );
}
