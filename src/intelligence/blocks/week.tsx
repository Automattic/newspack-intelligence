/**
 * The `week` block: the week's items, most important first. Its top items
 * stand open as one activity list; the rest of each category, of
 * `otherwise` and of the clients folds into a row whose whole row opens
 * it, the clients' rest grouped by client. "Show" narrows the week to one category, or to
 * `otherwise`, each offered with the server's count.
 */

import {
	Icon,
	RangeControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useId, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { chevronDown } from '@wordpress/icons';
import { AnswerBody } from '../components/Answer';
import ItemList from '../components/ItemList';
import LensTokens from '../components/LensTokens';
import Section from '@newspack-nodes/shared/components/Section';
import Invitation from '@newspack-nodes/shared/components/Invitation';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import { pageFormat } from '../components/format';
import { useIntelActions } from '../layout/PageContext';
import { useChanges } from './changes';
import {
	arrayOf,
	isBoolean,
	isNumber,
	isString,
	shaped,
} from '@newspack-nodes/runtime/guards';
import type { ReactElement, ReactNode } from 'react';
import type { View as DataView } from '@wordpress/dataviews';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';
import type { ChangedItem, ChangesAnswer, NamedGroup } from './changes';

/** The most categories a week files under, as its row bounds them. */
const CATEGORY_MAX = 8;

/** "Show"'s value for every item. */
const ALL = '';

/** "Show"'s value for the items whose categories are empty. */
const OTHERWISE = ':otherwise';

type WeekAttributes = {
	/** The heading. */
	heading: string;
	/** The items standing open. */
	top: number;
	/** The category lenses, in order. */
	categories: string[];
	/** The name of the items outside every category. */
	otherwise: string;
	/** Whether the long tail groups by client. */
	by_client: boolean;
};

/** Whether attributes hold what the block reads. */
export const isWeekAttributes = shaped< WeekAttributes >( {
	heading: isString,
	top: isNumber,
	categories: arrayOf( isString ),
	otherwise: isString,
	by_client: isBoolean,
} );

/**
 * A row whose whole row opens and closes what it folds.
 *
 * @param props The row's words and what it folds.
 * @return The fold.
 */
function Fold( {
	label,
	children,
}: {
	/** The row's words. */
	label: string;
	/** What it folds. */
	children: ReactNode;
} ): ReactElement {
	const [ open, setOpen ] = useState( false );
	const id = useId();
	return (
		<div className="newspack-intelligence__fold">
			<button
				type="button"
				className="newspack-intelligence__fold-toggle"
				aria-expanded={ open }
				aria-controls={ id }
				onClick={ () => setOpen( ! open ) }
			>
				<span>{ label }</span>
				<Icon icon={ chevronDown } size={ 20 } />
			</button>
			<div id={ id } hidden={ ! open }>
				{ open && children }
			</div>
		</div>
	);
}

/**
 * Items as one still activity list of ItemRows.
 *
 * @param props The items and their clients.
 * @return The list.
 */
function Items( {
	items,
	client,
}: {
	/** The items. */
	items: ChangedItem[];
	/** Each item's client name by key, to group by. */
	client?: Record< string, string >;
} ): ReactElement {
	const { onOpenEntity, onSave, canTune } = useIntelActions();
	const groupBy: DataView[ 'groupBy' ] = client
		? { field: 'client', direction: 'asc', showLabel: false }
		: undefined;
	return (
		<ItemList
			items={ items }
			view={ {
				type: 'activity',
				page: 1,
				perPage: items.length,
				groupBy,
			} }
			onChangeView={ () => {} }
			layout="activity"
			empty={ null }
			paginationInfo={ { totalItems: items.length, totalPages: 1 } }
			rowProps={ { onOpenEntity, onSave, canTune } }
			fields={
				client
					? [
							{
								id: 'client',
								label: __( 'Client', 'newspack-intelligence' ),
								enableHiding: false,
								enableSorting: false,
								getValue: ( { item } ) =>
									client[ item.item_key ],
								render: ( { item } ) => client[ item.item_key ],
							},
					  ]
					: []
			}
		/>
	);
}

/**
 * The week unnarrowed: the top items open, then a fold per category and for
 * `otherwise` holding what the top left, then the clients' long tail.
 *
 * @param props The answer and the block's attributes.
 * @return The week.
 */
function Week( {
	answer,
	attributes,
}: {
	/** The `changes` answer. */
	answer: ChangesAnswer;
	/** The block's attributes. */
	attributes: WeekAttributes;
} ): ReactElement {
	const byKey = Object.fromEntries(
		answer.items.map( ( item ) => [ item.item_key, item ] )
	);
	const open = answer.items.slice( 0, attributes.top );
	const opened = new Set( open.map( ( item ) => item.item_key ) );
	const rest = ( group: ChangesAnswer[ 'groups' ][ number ] ) =>
		group.items
			.filter( ( key ) => ! opened.has( key ) )
			.map( ( key ) => byKey[ key ] );
	const folds = answer.groups
		.filter( ( group ) => 'client' !== group.role )
		.map( ( group ) => ( {
			key: group.key ?? OTHERWISE,
			name: 'category' === group.role ? group.name : attributes.otherwise,
			items: rest( group ),
		} ) )
		.filter( ( fold ) => 0 < fold.items.length );
	const clients = answer.groups
		.filter( ( group ): group is NamedGroup => 'client' === group.role )
		.map( ( group ) => ( { ...group, rest: rest( group ) } ) )
		.filter( ( group ) => 0 < group.rest.length );
	const tail = clients.flatMap( ( group ) => group.rest );
	const client = Object.fromEntries(
		clients.flatMap( ( group ) =>
			group.rest.map( ( item ) => [ item.item_key, group.name ] )
		)
	);
	return (
		<>
			{ 0 < open.length && <Items items={ open } /> }
			{ folds.map( ( fold ) => (
				<Fold
					key={ fold.key }
					label={ sprintf(
						/* translators: 1: the group's name, 2: the items it holds. */
						__( '%1$s (%2$d)', 'newspack-intelligence' ),
						fold.name,
						fold.items.length
					) }
				>
					<Items items={ fold.items } />
				</Fold>
			) ) }
			{ 0 < tail.length && (
				<Fold
					label={ sprintf(
						/* translators: 1: clients, 2: their items. */
						_n(
							'%1$d more client, %2$d items',
							'%1$d more clients, %2$d items',
							clients.length,
							'newspack-intelligence'
						),
						clients.length,
						tail.length
					) }
				>
					<Items
						items={ tail }
						client={ attributes.by_client ? client : undefined }
					/>
				</Fold>
			) }
		</>
	);
}

/**
 * "Show": every item, each category or `otherwise`, each with its count.
 *
 * @param props The answer, what `otherwise` is called and the choice.
 * @return The control.
 */
function Show( {
	answer,
	otherwise,
	value,
	onChange,
}: {
	/** The `changes` answer. */
	answer: ChangesAnswer;
	/** What `otherwise` is called. */
	otherwise: string;
	/** The choice. */
	value: string;
	/** Takes another. */
	onChange: ( value: string ) => void;
} ): ReactElement {
	const counted = ( name: string, count: number ) =>
		sprintf(
			/* translators: 1: the category's name, 2: how many items it admits. */
			__( '%1$s %2$d', 'newspack-intelligence' ),
			name,
			count
		);
	return (
		<SelectControl
			__next40pxDefaultSize
			__nextHasNoMarginBottom
			labelPosition="side"
			label={ __( 'Show', 'newspack-intelligence' ) }
			value={ value }
			options={ [
				{ label: __( 'All', 'newspack-intelligence' ), value: ALL },
				...answer.categories.map( ( category ) => ( {
					label: counted( category.name, category.count ),
					value: category.lens_key,
				} ) ),
				{
					label: counted( otherwise, answer.otherwise ),
					value: OTHERWISE,
				},
			] }
			onChange={ onChange }
		/>
	);
}

/**
 * @param props The block's attributes.
 * @return The block.
 */
function View( { attributes }: ViewProps< WeekAttributes > ): ReactElement {
	const { onSearch } = useIntelActions();
	const read = useChanges( 'briefing:week', attributes.categories );
	const [ shown, setShown ] = useState( ALL );
	const { answer } = read;
	const narrowed = ( item: ChangedItem ) =>
		OTHERWISE === shown
			? item.otherwise
			: item.categories.includes( shown );
	const number = pageFormat( Intl.NumberFormat );
	return (
		<Section
			heading={ attributes.heading }
			actions={
				0 < attributes.categories.length &&
				answer?.categories && (
					<Show
						answer={ answer }
						otherwise={ attributes.otherwise }
						value={ shown }
						onChange={ setShown }
					/>
				)
			}
		>
			<AnswerBody
				read={ read }
				rows="items"
				skeleton={ <Skeleton count={ 10 } /> }
				empty={
					<Invitation
						text={ __(
							'Nothing arrived this week.',
							'newspack-intelligence'
						) }
						label={ __(
							'Search everything',
							'newspack-intelligence'
						) }
						onClick={ onSearch }
					/>
				}
			>
				{ ( week ) => (
					<>
						{ ALL === shown ? (
							<Week answer={ week } attributes={ attributes } />
						) : (
							<Items items={ week.items.filter( narrowed ) } />
						) }
						<p className="newspack-nodes-status is-muted">
							{ sprintf(
								/* translators: 1: items shown, 2: items this week. */
								__(
									'%1$s of %2$s items this week.',
									'newspack-intelligence'
								),
								number.format( week.items.length ),
								number.format( week.total )
							) }{ ' ' }
							<button
								type="button"
								className="button-link"
								onClick={ onSearch }
							>
								{ __(
									'Search them all',
									'newspack-intelligence'
								) }
							</button>
						</p>
					</>
				) }
			</AnswerBody>
		</Section>
	);
}

/**
 * @param props The block's attributes and their setter.
 * @return The controls.
 */
function Controls( {
	attributes,
	setAttributes,
}: ControlsProps< Partial< WeekAttributes > > ): ReactElement {
	return (
		<>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Heading', 'newspack-intelligence' ) }
				value={ attributes.heading ?? '' }
				onChange={ ( heading ) => setAttributes( { heading } ) }
			/>
			<RangeControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Top items', 'newspack-intelligence' ) }
				min={ 0 }
				max={ 50 }
				value={ attributes.top }
				onChange={ ( top ) => setAttributes( { top } ) }
			/>
			<LensTokens
				label={ __( 'Categories', 'newspack-intelligence' ) }
				value={ attributes.categories ?? [] }
				max={ CATEGORY_MAX }
				onChange={ ( categories ) => setAttributes( { categories } ) }
			/>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Everything else', 'newspack-intelligence' ) }
				value={ attributes.otherwise ?? '' }
				onChange={ ( otherwise ) => setAttributes( { otherwise } ) }
			/>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __(
					'Group the rest by client',
					'newspack-intelligence'
				) }
				checked={ attributes.by_client }
				onChange={ ( byClient ) =>
					setAttributes( { by_client: byClient } )
				}
			/>
		</>
	);
}

export default {
	attributes: isWeekAttributes,
	View,
	Controls,
} satisfies CompositionBlockView< WeekAttributes >;
