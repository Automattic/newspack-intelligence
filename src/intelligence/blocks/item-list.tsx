/**
 * The `item-list` block: the items `search` reads under the page it stands
 * on, through the team view it names, else the one a team view's page shows,
 * and about the entity on a profile, narrowed by the lists and tiers it
 * names, grouped by theme or in the layout it names. Each list it names is
 * intersected with the view's own list of that name, and a profile's entity
 * with the view's entity, wherever the block stands, so the block narrows
 * the view and never widens it; an intersection left empty reads nothing.
 */

import {
	FormTokenField,
	RangeControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { useCallback, useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { AnswerBody } from '../components/Answer';
import GroupPage, { isGroupsAnswer } from '../components/GroupPage';
import ItemList from '../components/ItemList';
import { isItemsAnswer } from '../components/ItemRow';
import Section from '@newspack-nodes/shared/components/Section';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import { words } from '../components/words';
import { commandArgs, useIntelRead } from '../hooks/useIntelCommand';
import { useIntelActions, useIntelPage } from '../layout/PageContext';
import { useSavedLens } from './lens';
import {
	arrayOf,
	isNumber,
	isString,
	oneOf,
	shaped,
} from '@newspack-nodes/runtime/guards';
import type { ReactElement } from 'react';
import type { View as DataView } from '@wordpress/dataviews';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';
import type { GroupsAnswer } from '../components/GroupPage';
import type { ItemsAnswer } from '../components/ItemRow';
import type { LensList, WordMap } from '../components/words';
import type { Lens } from '../hooks/usePageRead';
import type { IntelPage } from '../layout/PageContext';

/** The skeleton rows that stand in for a list still owed. */
const SKELETON_ROWS = 5;

type ItemListAttributes = {
	/** The heading; '' for none. */
	heading: string;
	/** The kinds read; none for every one. */
	kinds: string[];
	/** The topics read. */
	topics: string[];
	/** The roles read. */
	roles: string[];
	/** The sources read. */
	sources: string[];
	/** A team view read through; '' for the view a team view's page shows. */
	lens: string;
	/** `theme`, or '' for items. */
	group: '' | 'theme';
	/** `importance` or `time`. */
	sort: 'importance' | 'time';
	/** The layout the items draw in. */
	layout: 'list' | 'activity' | 'table';
	/** The items or groups a page holds. */
	limit: number;
	/** The tiers read, within those the reader holds. */
	tiers: string[];
	/** What an empty list says. */
	empty: string;
};

/** The `search` options the block reads. */
type SearchOptions = Record< string, string | number | string[] >;

/**
 * The lens's list filters, `{ field, option, values }`, from the page data.
 *
 * @return The lists.
 */
const lensLists = (): LensList[] => words( 'lensLists' );

/**
 * Each list the block names as the option `search` takes, intersected with
 * the team view's list of that name when both name one; null when an
 * intersection is empty, so nothing is read.
 *
 * @param attributes The block's attributes.
 * @param lens       The team view read through, or null.
 * @return The options, or null.
 */
function listsOf(
	attributes: ItemListAttributes,
	lens: Lens | null
): Record< string, string[] > | null {
	const options: Record< string, string[] > = {};
	for ( const { field, option } of lensLists() ) {
		const own = attributes[ field ];
		const theirs = lens?.filters[ field ] ?? [];
		const kept =
			0 < own.length && 0 < theirs.length
				? own.filter( ( one ) => theirs.includes( one ) )
				: own;
		if ( 0 < own.length && 0 === kept.length ) {
			return null;
		}
		options[ option ] = kept;
	}
	return options;
}

/**
 * The team view the block reads through: the one it names, else on a team
 * view's page the one the page shows; '' for none.
 *
 * @param attributes The block's attributes.
 * @param page       The page.
 * @return The view's key.
 */
const lensOf = ( attributes: ItemListAttributes, page: IntelPage ): string =>
	attributes.lens || ( 'lens' === page.page ? page.lens_key ?? '' : '' );

/**
 * The `search` options the block reads, or null for none: none on a profile
 * naming no entity yet, or one the team view is not about.
 *
 * @param attributes The block's attributes.
 * @param page       The page.
 * @param lens       The team view read through, as `lenses` lists it, or null.
 * @return The options.
 */
function searchOf(
	attributes: ItemListAttributes,
	page: IntelPage,
	lens: Lens | null
): SearchOptions | null {
	const entity = 'entity' === page.page ? page.entity_key : '';
	const theirs = lens?.filters.entity ?? null;
	if ( null === entity || ( entity && theirs && theirs !== entity ) ) {
		return null;
	}
	const lists = listsOf( attributes, lens );
	if ( null === lists ) {
		return null;
	}
	return {
		lens: lensOf( attributes, page ),
		entity,
		...lists,
		tier: attributes.tiers,
		...( attributes.group
			? { group: attributes.group }
			: { sort: attributes.sort } ),
		limit: attributes.limit,
	};
}

/**
 * The block's read, a page of `limit` groups or items at a time, drawn as
 * theme groups or as items in the block's layout.
 *
 * @param props The search to read and the block's attributes.
 * @return The list.
 */
function Read( {
	options,
	attributes,
}: {
	/** The `search` options. */
	options: SearchOptions;
	/** The block's attributes. */
	attributes: ItemListAttributes;
} ): ReactElement {
	const { onOpenEntity, onSave, canTune } = useIntelActions();
	const [ page, setPage ] = useState( 1 );
	const { group, layout, limit, empty } = attributes;
	const offset = ( page - 1 ) * limit;
	const isListed = useCallback(
		( value: unknown ): value is ItemsAnswer | GroupsAnswer =>
			group ? isGroupsAnswer( value ) : isItemsAnswer( value ),
		[ group ]
	);
	const read = useIntelRead(
		`item-list:${ useId() }`,
		'search',
		commandArgs( {
			...options,
			...( 0 < offset ? { offset } : {} ),
		} ),
		isListed
	);
	return (
		<AnswerBody
			read={ read }
			rows={ group ? 'groups' : 'items' }
			empty={ empty }
			skeleton={ <Skeleton count={ SKELETON_ROWS } /> }
		>
			{ ( answer ) => {
				const paged = {
					onChangeView: ( view: DataView ) =>
						setPage( view.page ?? 1 ),
					empty,
					paginationInfo: {
						totalItems: answer.total,
						totalPages: Math.ceil( answer.total / limit ),
					},
				};
				return 'groups' in answer ? (
					<GroupPage
						answer={ answer }
						view={ { type: 'list', page, perPage: limit } }
						{ ...paged }
						onOpenEntity={ onOpenEntity }
						onSave={ onSave }
						canTune={ canTune }
					/>
				) : (
					<ItemList
						items={ answer.items }
						view={ { type: layout, page, perPage: limit } }
						layout={ layout }
						{ ...paged }
						rowProps={ { onOpenEntity, onSave, canTune } }
					/>
				);
			} }
		</AnswerBody>
	);
}

/**
 * @param props The block's attributes.
 * @return The block.
 */
function View( { attributes }: ViewProps< ItemListAttributes > ): ReactElement {
	const page = useIntelPage();
	const lens = useSavedLens( lensOf( attributes, page ) );
	const options =
		undefined === lens ? undefined : searchOf( attributes, page, lens );
	let body = <Skeleton count={ SKELETON_ROWS } />;
	if ( options ) {
		body = (
			<Read
				key={ JSON.stringify( options ) }
				options={ options }
				attributes={ attributes }
			/>
		);
	} else if ( null === options ) {
		body = (
			<p className="newspack-nodes-empty-state is-quiet">
				{ attributes.empty }
			</p>
		);
	}
	return attributes.heading ? (
		<Section heading={ attributes.heading }>{ body }</Section>
	) : (
		<div className="newspack-intelligence__section">{ body }</div>
	);
}

/**
 * A token field over a closed list, by its words.
 *
 * @param props The field's label, its list and the keys picked.
 * @return The field.
 */
function Picker( {
	label,
	map,
	value,
	onChange,
}: {
	/** The field's label. */
	label: string;
	/** The vocabulary map wording the list. */
	map: WordMap;
	/** The keys picked. */
	value: string[];
	/** Takes the keys picked. */
	onChange: ( keys: string[] ) => void;
} ): ReactElement {
	const shown = words( map );
	const keyOf = Object.fromEntries(
		Object.entries( shown ).map( ( [ key, said ] ) => [ said, key ] )
	);
	return (
		<FormTokenField
			__next40pxDefaultSize
			__nextHasNoMarginBottom
			label={ label }
			value={ value.map( ( key ) => shown[ key ] ?? key ) }
			suggestions={ Object.values( shown ) }
			__experimentalValidateInput={ ( said ) => said in keyOf }
			__experimentalExpandOnFocus
			onChange={ ( picked ) =>
				onChange(
					picked
						.map( ( one ) =>
							'string' === typeof one ? one : one.value
						)
						.map( ( said ) => keyOf[ said ] ?? said )
				)
			}
		/>
	);
}

/**
 * @param props The block's attributes and their setter.
 * @return The controls.
 */
function Controls( {
	attributes,
	setAttributes,
}: ControlsProps< Partial< ItemListAttributes > > ): ReactElement {
	const shared = {
		__next40pxDefaultSize: true,
		__nextHasNoMarginBottom: true,
	};
	const set = ( name: keyof ItemListAttributes ) => ( value: unknown ) =>
		setAttributes( { [ name ]: value } );
	return (
		<>
			<TextControl
				{ ...shared }
				label={ __( 'Heading', 'newspack-intelligence' ) }
				value={ attributes.heading ?? '' }
				onChange={ set( 'heading' ) }
			/>
			<Picker
				label={ __( 'Kinds of news', 'newspack-intelligence' ) }
				map="kindWords"
				value={ attributes.kinds ?? [] }
				onChange={ set( 'kinds' ) }
			/>
			<Picker
				label={ __( 'About', 'newspack-intelligence' ) }
				map="roleWords"
				value={ attributes.roles ?? [] }
				onChange={ set( 'roles' ) }
			/>
			<Picker
				label={ __( 'Sources', 'newspack-intelligence' ) }
				map="sourceWords"
				value={ attributes.sources ?? [] }
				onChange={ set( 'sources' ) }
			/>
			<Picker
				label={ __(
					'Include items that are',
					'newspack-intelligence'
				) }
				map="tierWords"
				value={ attributes.tiers ?? [] }
				onChange={ set( 'tiers' ) }
			/>
			<SelectControl
				{ ...shared }
				label={ __( 'Show', 'newspack-intelligence' ) }
				options={ [
					{
						label: __( 'Items', 'newspack-intelligence' ),
						value: '',
					},
					{
						label: __(
							'Stories by theme',
							'newspack-intelligence'
						),
						value: 'theme',
					},
				] }
				value={ attributes.group }
				onChange={ set( 'group' ) }
			/>
			<SelectControl
				{ ...shared }
				label={ __( 'Order', 'newspack-intelligence' ) }
				options={ [
					{
						label: __(
							'Most important first',
							'newspack-intelligence'
						),
						value: 'importance',
					},
					{
						label: __( 'Newest first', 'newspack-intelligence' ),
						value: 'time',
					},
				] }
				value={ attributes.sort }
				onChange={ set( 'sort' ) }
			/>
			<SelectControl
				{ ...shared }
				label={ __( 'Layout', 'newspack-intelligence' ) }
				options={ [
					{
						label: __( 'List', 'newspack-intelligence' ),
						value: 'list',
					},
					{
						label: __( 'Activity', 'newspack-intelligence' ),
						value: 'activity',
					},
					{
						label: __( 'Table', 'newspack-intelligence' ),
						value: 'table',
					},
				] }
				value={ attributes.layout }
				onChange={ set( 'layout' ) }
			/>
			<RangeControl
				{ ...shared }
				label={ __( 'Items shown', 'newspack-intelligence' ) }
				min={ 1 }
				max={ 50 }
				value={ attributes.limit }
				onChange={ set( 'limit' ) }
			/>
			<TextControl
				{ ...shared }
				label={ __( 'When empty, say', 'newspack-intelligence' ) }
				value={ attributes.empty ?? '' }
				onChange={ set( 'empty' ) }
			/>
		</>
	);
}

export default {
	attributes: shaped< ItemListAttributes >( {
		heading: isString,
		kinds: arrayOf( isString ),
		topics: arrayOf( isString ),
		roles: arrayOf( isString ),
		sources: arrayOf( isString ),
		lens: isString,
		group: oneOf( '', 'theme' ),
		sort: oneOf( 'importance', 'time' ),
		layout: oneOf( 'list', 'activity', 'table' ),
		limit: isNumber,
		tiers: arrayOf( isString ),
		empty: isString,
	} ),
	View,
	Controls,
} satisfies CompositionBlockView< ItemListAttributes >;
