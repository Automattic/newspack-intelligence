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
import { useId, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { AnswerBody } from '../components/Answer';
import GroupPage from '../components/GroupPage';
import ItemList from '../components/ItemList';
import Section from '@newspack-nodes/shared/components/Section';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import { words } from '../components/words';
import { commandArgs, useIntelRead } from '../hooks/useIntelCommand';
import { useIntelActions, useIntelPage } from '../layout/PageContext';
import { useSavedLens } from './lens';

/** @typedef {import('../components/ItemRow').ItemsAnswer} ItemsAnswer */
/** @typedef {import('../components/GroupPage').GroupsAnswer} GroupsAnswer */
/** @typedef {import('../hooks/usePageRead').Lens} Lens */

/** The skeleton rows that stand in for a list still owed. */
const SKELETON_ROWS = 5;

/**
 * @typedef {Object} ItemListAttributes
 * @property {string}                    heading The heading; '' for none.
 * @property {string[]}                  kinds   The kinds read; none for every one.
 * @property {string[]}                  topics  The topics read.
 * @property {string[]}                  roles   The roles read.
 * @property {string[]}                  sources The sources read.
 * @property {string}                    lens    A team view read through; '' for the view a team view's page shows.
 * @property {''|'theme'}                group   `theme`, or '' for items.
 * @property {'importance'|'time'}       sort    `importance` or `time`.
 * @property {'list'|'activity'|'table'} layout  The layout the items draw in.
 * @property {number}                    limit   The items or groups a page holds.
 * @property {string[]}                  tiers   The tiers read, within those the reader holds.
 * @property {string}                    empty   What an empty list says.
 */

/**
 * The lens's list filters, `{ field, option, values }`, from the page data.
 *
 * @return {import('../components/words').LensList[]} The lists.
 */
const lensLists = () => words( 'lensLists' );

/**
 * Each list the block names as the option `search` takes, intersected with
 * the team view's list of that name when both name one; null when an
 * intersection is empty, so nothing is read.
 *
 * @param {ItemListAttributes} attributes The block's attributes.
 * @param {?Lens}              lens       The team view read through, or null.
 * @return {?Object<string, string[]>} The options, or null.
 */
function listsOf( attributes, lens ) {
	/** @type {Object<string, string[]>} */
	const options = {};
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
 * @param {ItemListAttributes}                        attributes The block's attributes.
 * @param {import('../layout/PageContext').IntelPage} page       The page.
 * @return {string} The view's key.
 */
const lensOf = ( attributes, page ) =>
	attributes.lens || ( 'lens' === page.page ? page.lens_key ?? '' : '' );

/**
 * The `search` options the block reads, or null for none: none on a profile
 * naming no entity yet, or one the team view is not about.
 *
 * @param {ItemListAttributes}                        attributes The block's attributes.
 * @param {import('../layout/PageContext').IntelPage} page       The page.
 * @param {?Lens}                                     lens       The team view read through, as `lenses` lists it, or null.
 * @return {?Object<string, string | number | string[]>} The options.
 */
function searchOf( attributes, page, lens ) {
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
 * @param {Object}                                     props
 * @param {Object<string, string | number | string[]>} props.options    The `search` options.
 * @param {ItemListAttributes}                         props.attributes The block's attributes.
 * @return {import('react').ReactElement} The list.
 */
function Read( { options, attributes } ) {
	const { onOpenEntity, onSave, canTune } = useIntelActions();
	const [ page, setPage ] = useState( 1 );
	const { group, layout, limit, empty } = attributes;
	const offset = ( page - 1 ) * limit;
	const read =
		/** @type {import('../hooks/useIntelCommand').AnswerRead<ItemsAnswer | GroupsAnswer>} */ (
			useIntelRead(
				`item-list:${ useId() }`,
				'search',
				commandArgs( {
					...options,
					...( 0 < offset ? { offset } : {} ),
				} )
			)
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
					onChangeView: ( view ) => setPage( view.page ?? 1 ),
					empty,
					paginationInfo: {
						totalItems: answer.total,
						totalPages: Math.ceil( answer.total / limit ),
					},
				};
				return group ? (
					<GroupPage
						answer={ /** @type {GroupsAnswer} */ ( answer ) }
						view={ { type: 'list', page, perPage: limit } }
						{ ...paged }
						onOpenEntity={ onOpenEntity }
						onSave={ onSave }
						canTune={ canTune }
					/>
				) : (
					<ItemList
						items={ /** @type {ItemsAnswer} */ ( answer ).items }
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
 * @param {import('@newspack-nodes/shared/composition/CompositionView').ViewProps} props
 * @return {import('react').ReactElement} The block.
 */
function View( { attributes: given } ) {
	const attributes = /** @type {ItemListAttributes} */ ( given );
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
 * @param {Object}                                props
 * @param {string}                                props.label    The field's label.
 * @param {import('../components/words').WordMap} props.map      The vocabulary map wording the list.
 * @param {string[]}                              props.value    The keys picked.
 * @param {(keys: string[]) => void}              props.onChange Takes the keys picked.
 * @return {import('react').ReactElement} The field.
 */
function Picker( { label, map, value, onChange } ) {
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
 * @param {import('@newspack-nodes/shared/composition/CompositionView').ControlsProps} props
 * @return {import('react').ReactElement} The controls.
 */
function Controls( { attributes: given, setAttributes } ) {
	const attributes = /** @type {ItemListAttributes} */ ( given );
	const shared = {
		__next40pxDefaultSize: true,
		__nextHasNoMarginBottom: true,
	};
	const set = ( name ) => ( value ) => setAttributes( { [ name ]: value } );
	return (
		<>
			<TextControl
				{ ...shared }
				label={ __( 'Heading', 'newspack-intelligence' ) }
				value={ attributes.heading }
				onChange={ set( 'heading' ) }
			/>
			<Picker
				label={ __( 'Kinds of news', 'newspack-intelligence' ) }
				map="kindWords"
				value={ attributes.kinds }
				onChange={ set( 'kinds' ) }
			/>
			<Picker
				label={ __( 'About', 'newspack-intelligence' ) }
				map="roleWords"
				value={ attributes.roles }
				onChange={ set( 'roles' ) }
			/>
			<Picker
				label={ __( 'Sources', 'newspack-intelligence' ) }
				map="sourceWords"
				value={ attributes.sources }
				onChange={ set( 'sources' ) }
			/>
			<Picker
				label={ __(
					'Include items that are',
					'newspack-intelligence'
				) }
				map="tierWords"
				value={ attributes.tiers }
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
				value={ attributes.empty }
				onChange={ set( 'empty' ) }
			/>
		</>
	);
}

export default { View, Controls };
