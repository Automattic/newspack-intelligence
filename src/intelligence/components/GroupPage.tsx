import { useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import DataViewsList from '@newspack-nodes/shared/components/DataViewsList';
import { EntityChip } from './Cite';
import ItemRow, { ItemRows, isItem, isNamedEntity } from './ItemRow';
import { Core } from '@newspack-nodes/runtime';
import {
	arrayOf,
	isBoolean,
	isNumber,
	isString,
	nullable,
	shaped,
} from '@newspack-nodes/runtime/guards';
import { dayLabel, itemsPhrase, utcDay } from './format';
import { word } from './words';
import type { ReactElement } from 'react';
import type { View } from '@wordpress/dataviews';
import type { Item, NamedEntity, SaveItem } from './ItemRow';

/**
 * A theme group as `search --group=theme` answers it
 * (`Graph_Query::grouped()`).
 */
type ThemeGroup = {
	/** The theme its stories share, '' for a story of its own. */
	theme: string;
	/** The most severe kind of its copies. */
	kind: string | null;
	/** Its stories. */
	count: number;
	/** The open clients its copies' kinds claim, by name. */
	clients: NamedEntity[];
	/** Its newest story's time, UTC seconds. */
	newest_ts: number;
	/** Its newest stories, the most important first. */
	items: Item[];
};

export type GroupsAnswer = {
	groups: ThemeGroup[];
	total: number;
	available: boolean;
};

export const isGroupsAnswer = shaped< GroupsAnswer >( {
	groups: arrayOf(
		shaped< ThemeGroup >( {
			theme: isString,
			kind: nullable( isString ),
			count: isNumber,
			clients: arrayOf( isNamedEntity ),
			newest_ts: isNumber,
			items: arrayOf( isItem ),
		} )
	),
	total: isNumber,
	available: isBoolean,
} );

/** What every group row takes beside its group. */
type GroupRowProps = {
	/** Opens an entity. */
	onOpenEntity: ( key: string ) => void;
	/** Saves an item; absent for a reader. */
	onSave?: SaveItem;
	/** Whether the reader holds tune, which offers each item's exclusion. */
	canTune?: boolean;
};

/**
 * One theme group of a lens: its theme as the heading, its count, kind and
 * newest day as cells, the day by `dayLabel()`, a chip per client it is about, and the button disclosing its
 * items, each an `ItemRow`; a group answering no `clients` or `items` shows
 * none.
 *
 * @param props The group and the row's handlers.
 * @return The row.
 */
function GroupRow( {
	group,
	onOpenEntity,
	onSave,
	canTune,
}: GroupRowProps & {
	/** The group as `search --lens --group=theme` answers it. */
	group: ThemeGroup;
} ): ReactElement {
	const [ open, setOpen ] = useState( false );
	const clients = group.clients ?? [];
	const items = group.items ?? [];
	const newest = utcDay( group.newest_ts );
	return (
		<div className="newspack-intelligence__item">
			<div className="newspack-intelligence__item-head">
				<h4>{ group.theme }</h4>
				<button
					type="button"
					className="button button-small"
					aria-expanded={ open }
					aria-label={
						open
							? sprintf(
									/* translators: %s: the group's theme. */
									__(
										'Hide items: %s',
										'newspack-intelligence'
									),
									group.theme
							  )
							: sprintf(
									/* translators: %s: the group's theme. */
									__(
										'Show items: %s',
										'newspack-intelligence'
									),
									group.theme
							  )
					}
					onClick={ () => setOpen( ! open ) }
				>
					{ open
						? __( 'Hide items', 'newspack-intelligence' )
						: __( 'Show items', 'newspack-intelligence' ) }
				</button>
			</div>
			<p className="newspack-nodes-status is-muted newspack-intelligence__meta">
				<span>{ itemsPhrase( group.count ) }</span>
				{ group.kind && (
					<span>{ word( 'kindWords', group.kind ) }</span>
				) }
				{ newest && (
					<time dateTime={ newest }>
						{ dayLabel(
							newest,
							utcDay( Math.floor( Core.now() ) )
						) }
					</time>
				) }
			</p>
			{ 0 < clients.length && (
				<ul className="newspack-intelligence__chips">
					{ clients.map( ( client ) => (
						<li key={ client.entity_key }>
							<EntityChip
								entityKey={ client.entity_key }
								name={ client.name }
								onOpen={ onOpenEntity }
							/>
						</li>
					) ) }
				</ul>
			) }
			{ open && (
				<ul className="newspack-intelligence__items">
					{ items.map( ( item ) => (
						<ItemRow
							as="li"
							key={ item.item_key }
							item={ item }
							onOpenEntity={ onOpenEntity }
							onSave={ onSave }
							canTune={ canTune }
						/>
					) ) }
				</ul>
			) }
		</div>
	);
}

/**
 * A group's row key, unique across both row types: its theme and its first
 * item's key as one JSON pair, since a story can stand in two groups.
 *
 * @param group The group.
 * @return The key.
 */
const rowKey = ( group: ThemeGroup ): string =>
	JSON.stringify( [ group.theme, group.items?.[ 0 ]?.item_key ?? null ] );

/**
 * One theme group's row: a group counting one item whose `items` hold it as
 * that item's `ItemRow`, any other a `GroupRow`.
 *
 * @param props The group and the row's handlers.
 * @return The row.
 */
function ThemeRow( {
	item: group,
	onOpenEntity,
	onSave,
	canTune,
}: GroupRowProps & {
	/** The group. */
	item: ThemeGroup;
} ): ReactElement {
	return 1 === group.count && 1 === group.items?.length ? (
		<ItemRow
			item={ group.items[ 0 ] }
			onOpenEntity={ onOpenEntity }
			onSave={ onSave }
			canTune={ canTune }
		/>
	) : (
		<GroupRow
			group={ group }
			onOpenEntity={ onOpenEntity }
			onSave={ onSave }
			canTune={ canTune }
		/>
	);
}

/**
 * One page of the theme groups a lens's items read answered, in the order
 * it ranked them, which it names: `DataViewsList` over the groups, each a
 * `ThemeRow` keyed by `rowKey()`, every row's writes held for the page by
 * `ItemRows`, paged by the view the caller holds.
 *
 * @param props The answer, the view and its pages, and the rows' handlers.
 * @return The page.
 */
export default function GroupPage( {
	answer,
	view,
	onChangeView,
	paginationInfo,
	empty,
	onOpenEntity,
	onSave,
	canTune,
}: GroupRowProps & {
	/** The read's answer. */
	answer: { groups: ThemeGroup[] };
	/** The DataViews view: `type`, `page`, `perPage`. */
	view: View;
	/** Takes the view moved. */
	onChangeView: ( view: View ) => void;
	/** The groups matching, and the pages they make. */
	paginationInfo: { totalItems: number; totalPages: number };
	/** What an empty page says. */
	empty: string;
} ): ReactElement {
	const items = useMemo(
		() => answer.groups.flatMap( ( group ) => group.items ?? [] ),
		[ answer ]
	);
	return (
		<ItemRows items={ items }>
			<DataViewsList
				items={ answer.groups }
				view={ view }
				onChangeView={ onChangeView }
				paginationInfo={ paginationInfo }
				empty={ empty }
				render={ ThemeRow }
				getItemId={ rowKey }
				rowProps={ { onOpenEntity, onSave, canTune } }
				header={
					<p className="newspack-nodes-status is-muted">
						{ __(
							'Ranked by severity, importance, clients affected, then recency',
							'newspack-intelligence'
						) }
					</p>
				}
			/>
		</ItemRows>
	);
}
