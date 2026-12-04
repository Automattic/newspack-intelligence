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
import { useIntelActions, useIntelPage } from '../layout/PageContext';
import { entityName } from '../components/format';
import { aboutEntity, useEntityRecord } from './record';

/**
 * @typedef {Object} RelatedAttributes
 * @property {string} heading The heading.
 * @property {number} limit   The rows shown before "Show %d more".
 */

/**
 * An entity as `related` ranks it (`Graph_Query::related()`), citing the
 * newest items the two share.
 *
 * @typedef {Object} RelatedEntity
 * @property {string}                                     entity_key   Its survivor's key.
 * @property {?string}                                    name         Its name.
 * @property {?string}                                    type         Its type.
 * @property {number}                                     shared_items The items it shares.
 * @property {import('../components/ItemRow').Citation[]} items        The newest it shares.
 */

/** @typedef {{entities: RelatedEntity[], available: boolean}} RelatedAnswer */

/**
 * @param {Object}          props
 * @param {RelatedEntity[]} props.entities The related entities.
 * @param {number}          props.limit    The rows shown before the rest are asked for.
 * @return {import('react').ReactElement} The rows.
 */
function Rows( { entities, limit } ) {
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
 * @param {import('@newspack-nodes/shared/composition/CompositionView').ViewProps} props
 * @return {import('react').ReactElement} The block.
 */
function View( { attributes: given } ) {
	const attributes = /** @type {RelatedAttributes} */ ( given );
	const { entity_key: key } = useIntelPage();
	const record = useEntityRecord();
	const read = aboutEntity(
		key,
		/** @type {import('../hooks/useIntelCommand').AnswerRead<RelatedAnswer>} */ (
			useIntelRead(
				`block:related:${ useId() }`,
				'related',
				key ? [ key ] : null
			)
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
				empty={ sprintf(
					/* translators: %s: the entity's name. */
					__(
						'No other client or company shares items with %s yet.',
						'newspack-intelligence'
					),
					name
				) }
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
 * @param {import('@newspack-nodes/shared/composition/CompositionView').ControlsProps} props
 * @return {import('react').ReactElement} The controls.
 */
function Controls( { attributes: given, setAttributes } ) {
	const attributes = /** @type {RelatedAttributes} */ ( given );
	return (
		<>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Heading', 'newspack-intelligence' ) }
				value={ attributes.heading }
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

export default { View, Controls };
