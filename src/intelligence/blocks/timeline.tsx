/**
 * The `timeline` block: the items about the profile's entity, newest first,
 * a page of `limit` at a time, then what its own site published, under a
 * disclosure, in place of the rest, or not at all, as `published` says.
 */

import {
	Icon,
	RangeControl,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { useId, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { chevronDown } from '@wordpress/icons';
import { formatCommandArgs } from '@newspack-nodes/runtime';
import { AnswerBody } from '../components/Answer';
import ItemList from '../components/ItemList';
import Section from '@newspack-nodes/shared/components/Section';
import { useIntelRead } from '../hooks/useIntelCommand';
import { useIntelActions, useIntelPage } from '../layout/PageContext';
import { entityName } from '../components/format';
import { aboutEntity, useEntityRecord } from './record';
import type { ReactElement, ReactNode } from 'react';
import type {
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';
import type { ItemsAnswer } from '../components/ItemRow';
import type { AnswerRead } from '../hooks/useIntelCommand';

type TimelineAttributes = {
	/** The heading. */
	heading: string;
	/** Where what it published stands. */
	published: 'disclosure' | 'none' | 'only';
	/** The list's layout. */
	layout: 'activity' | 'list';
	/** The items a page holds. */
	limit: number;
};

/**
 * One timeline read as an item list, a page of `limit` at a time.
 *
 * @param props The entity, which items it lists and how.
 * @return The list.
 */
function Items( {
	entityKey,
	published,
	layout,
	limit,
	empty,
}: {
	/** The entity. */
	entityKey: string;
	/** Whether it lists what the entity published. */
	published: boolean;
	/** The list's layout. */
	layout: TimelineAttributes[ 'layout' ];
	/** The items a page holds. */
	limit: number;
	/** What an empty list says. */
	empty: ReactNode;
} ): ReactElement {
	const { onOpenEntity, onSave, canTune } = useIntelActions();
	const [ page, setPage ] = useState( 1 );
	const offset = ( page - 1 ) * limit;
	const read = aboutEntity(
		entityKey,
		useIntelRead(
			published ? 'block:published' : 'block:timeline',
			'timeline',
			entityKey
				? formatCommandArgs( [ entityKey ], {
						limit,
						...( 0 < offset ? { offset } : {} ),
						...( published ? { published: true } : {} ),
				  } )
				: null
		) as AnswerRead< ItemsAnswer >
	);
	return (
		<AnswerBody read={ read } rows="items" empty={ empty }>
			{ ( answer ) => (
				<ItemList
					items={ answer.items }
					view={ { type: layout, page, perPage: limit } }
					onChangeView={ ( view ) => setPage( view.page ?? 1 ) }
					layout={ layout }
					empty={ empty }
					paginationInfo={ {
						totalItems: answer.total,
						totalPages: Math.ceil( answer.total / limit ),
					} }
					rowProps={ { onOpenEntity, onSave, canTune } }
				/>
			) }
		</AnswerBody>
	);
}

/**
 * What the entity's own site published, closed until opened and read only
 * then.
 *
 * @param props The entity, what it published and how to list it.
 * @return The disclosure.
 */
function Published( {
	entityKey,
	name,
	count,
	layout,
	limit,
}: {
	/** The entity. */
	entityKey: string;
	/** Its name. */
	name: string;
	/** How many items it published. */
	count: number;
	/** The list's layout. */
	layout: TimelineAttributes[ 'layout' ];
	/** The items a page holds. */
	limit: number;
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
				<span>
					{ sprintf(
						/* translators: 1: the entity's name, 2: items its own site published. */
						__(
							'Published by %1$s (%2$d)',
							'newspack-intelligence'
						),
						name,
						count
					) }
				</span>
				<Icon icon={ chevronDown } size={ 20 } />
			</button>
			<div id={ id } hidden={ ! open }>
				{ open && (
					<Items
						entityKey={ entityKey }
						published
						layout={ layout }
						limit={ limit }
						empty={ null }
					/>
				) }
			</div>
		</div>
	);
}

/**
 * @param props The block's attributes.
 * @return The block.
 */
function View( { attributes }: ViewProps ): ReactElement {
	const { entity_key: key } = useIntelPage();
	const record = useEntityRecord().answer;
	const { heading, published, layout, limit } =
		attributes as TimelineAttributes;
	const name = record?.available ? entityName( record ) : key;
	return (
		<Section heading={ heading }>
			<Items
				key={ 'only' === published ? 'published' : 'timeline' }
				entityKey={ key }
				published={ 'only' === published }
				layout={ layout }
				limit={ limit }
				empty={ sprintf(
					/* translators: %s: the entity's name. */
					__( 'Nothing about %s yet.', 'newspack-intelligence' ),
					name
				) }
			/>
			{ 'disclosure' === published &&
				record?.available &&
				0 < record.published.count && (
					<Published
						entityKey={ key }
						name={ name }
						count={ record.published.count }
						layout={ layout }
						limit={ limit }
					/>
				) }
		</Section>
	);
}

/**
 * @param props The block's attributes and their setter.
 * @return The controls.
 */
function Controls( {
	attributes: given,
	setAttributes,
}: ControlsProps ): ReactElement {
	const attributes = given as TimelineAttributes;
	return (
		<>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Heading', 'newspack-intelligence' ) }
				value={ attributes.heading }
				onChange={ ( heading ) => setAttributes( { heading } ) }
			/>
			<SelectControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'What it published', 'newspack-intelligence' ) }
				value={ attributes.published }
				options={ [
					{
						value: 'disclosure',
						label: __(
							'Under a disclosure',
							'newspack-intelligence'
						),
					},
					{
						value: 'none',
						label: __( 'Left out', 'newspack-intelligence' ),
					},
					{
						value: 'only',
						label: __( 'Shown alone', 'newspack-intelligence' ),
					},
				] }
				onChange={ ( value ) => setAttributes( { published: value } ) }
			/>
			<SelectControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Layout', 'newspack-intelligence' ) }
				value={ attributes.layout }
				options={ [
					{
						value: 'activity',
						label: __( 'Activity', 'newspack-intelligence' ),
					},
					{
						value: 'list',
						label: __( 'List', 'newspack-intelligence' ),
					},
				] }
				onChange={ ( value ) => setAttributes( { layout: value } ) }
			/>
			<RangeControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Items a page', 'newspack-intelligence' ) }
				min={ 1 }
				max={ 50 }
				value={ attributes.limit }
				onChange={ ( limit ) => setAttributes( { limit } ) }
			/>
		</>
	);
}

export default { View, Controls };
