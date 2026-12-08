/**
 * The `related` block: the entities `related` ranks beside the profile's
 * entity, each opening its own profile with how many items it shares, at
 * most `limit` until the rest are asked for.
 */

import { RangeControl, TextControl } from '@wordpress/components';
import { useId } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { AnswerBody } from '../components/Answer';
import CappedList from '../components/CappedList';
import { EntityChip } from '../components/Cite';
import Section from '@newspack-nodes/shared/components/Section';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import { useIntelRead } from '../hooks/useIntelCommand';
import {
	arrayOf,
	isBoolean,
	isNumber,
	isString,
	nullable,
	shaped,
} from '@newspack-nodes/runtime/guards';
import { isCitation } from '../components/ItemRow';
import { useIntelActions, useIntelPage } from '../layout/PageContext';
import { entityName } from '../components/format';
import { aboutEntity, useEntityRecord } from './record';
import type { ReactElement } from 'react';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';
import type { Citation } from '../components/ItemRow';

type RelatedAttributes = {
	/** The heading. */
	heading: string;
	/** The rows shown before "Show %d more". */
	limit: number;
};

/**
 * An entity as `related` ranks it (`Graph_Query::related()`), citing the
 * newest items the two share.
 */
type RelatedEntity = {
	/** Its survivor's key. */
	entity_key: string;
	/** Its name. */
	name: string | null;
	/** Its type. */
	type: string | null;
	/** The items it shares. */
	shared_items: number;
	/** The newest it shares. */
	items: Citation[];
};

type RelatedAnswer = { entities: RelatedEntity[]; available: boolean };

const isRelatedAnswer = shaped< RelatedAnswer >( {
	entities: arrayOf(
		shaped< RelatedEntity >( {
			entity_key: isString,
			name: nullable( isString ),
			type: nullable( isString ),
			shared_items: isNumber,
			items: arrayOf( isCitation ),
		} )
	),
	available: isBoolean,
} );

/**
 * @param props The related entities and how many to show.
 * @return The rows.
 */
function Rows( {
	entities,
	limit,
}: {
	/** The related entities. */
	entities: RelatedEntity[];
	/** The rows shown before the rest are asked for. */
	limit: number;
} ): ReactElement {
	const { onOpenEntity } = useIntelActions();
	return (
		<CappedList rows={ entities } limit={ limit }>
			{ ( other ) => (
				<li
					key={ other.entity_key }
					className="newspack-intelligence__actions"
				>
					<EntityChip
						entityKey={ other.entity_key }
						name={ other.name }
						onOpen={ onOpenEntity }
					/>
					<span className="newspack-intelligence__count">
						{ sprintf(
							/* translators: %d: items about one entity that name the other. */
							__( '%d shared', 'newspack-intelligence' ),
							other.shared_items
						) }
					</span>
				</li>
			) }
		</CappedList>
	);
}

/**
 * @param props The block's attributes.
 * @return The block.
 */
function View( { attributes }: ViewProps< RelatedAttributes > ): ReactElement {
	const { entity_key: key } = useIntelPage();
	const record = useEntityRecord();
	const read = aboutEntity(
		key,
		useIntelRead(
			`block:related:${ useId() }`,
			'related',
			key ? [ key ] : null,
			isRelatedAnswer
		)
	);
	const entity = record.answer;
	const name = entity && ! record.error ? entityName( entity ) : key;
	return (
		<Section heading={ attributes.heading }>
			<AnswerBody
				read={ read }
				rows="entities"
				skeleton={ <Skeleton shape="line" count={ 3 } /> }
				empty={
					name &&
					sprintf(
						/* translators: %s: the entity's name. */
						__(
							'No other client or company shares items with %s yet.',
							'newspack-intelligence'
						),
						name
					)
				}
			>
				{ ( answer ) => (
					<Rows
						entities={ answer.entities }
						limit={ attributes.limit }
					/>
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
}: ControlsProps< Partial< RelatedAttributes > > ): ReactElement {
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
				label={ __( 'Rows shown', 'newspack-intelligence' ) }
				min={ 1 }
				max={ 20 }
				value={ attributes.limit }
				onChange={ ( limit ) => setAttributes( { limit } ) }
			/>
		</>
	);
}

export default {
	attributes: shaped< RelatedAttributes >( {
		heading: isString,
		limit: isNumber,
	} ),
	View,
	Controls,
} satisfies CompositionBlockView< RelatedAttributes >;
