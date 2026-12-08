/**
 * The `entity-facts` block: what a profile holds, in the parts it shows. Its
 * counts, each only when not zero, and the day of its last item; its facts,
 * each claim in words citing its item; and its details, the names,
 * identifiers, roles and topics, with the ID under a disclosure for a curator.
 */

import { CheckboxControl, RangeControl } from '@wordpress/components';
import { useId } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { AnswerBody } from '../components/Answer';
import CappedList from '../components/CappedList';
import Cite, { EntityChip } from '../components/Cite';
import Section from '@newspack-nodes/shared/components/Section';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import { itemsPhrase, roleText, shownDay, utcDay } from '../components/format';
import { word } from '../components/words';
import { useIntelRead } from '../hooks/useIntelCommand';
import {
	arrayOf,
	isBoolean,
	isNumber,
	isString,
	nullable,
	shaped,
} from '@newspack-nodes/runtime/guards';
import { useIntelActions } from '../layout/PageContext';
import { useEntityRecord } from './record';
import type { ReactElement } from 'react';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';
import type { CountText } from '../components/format';
import type { EntityAnswer, EntityRole } from './record';

/** The parts the block may show, in the order it shows them. */
const PARTS = [ 'counts', 'claims', 'details' ];

/**
 * A claim as `claims` answers it (`Graph_Query::claims()`): its object's
 * key and name when the reader may see the object's entity, else the
 * item's spelling and a null name.
 */
type Claim = {
	/** The subject's key. */
	subject: string;
	/** Its name, else its key. */
	subject_name: string;
	/** The predicate. */
	predicate: string;
	/** The object's key, or the item's spelling. */
	object: string;
	/** The object's name, else its key; null for a spelling. */
	object_name: string | null;
	/** The link's confidence the claim took. */
	confidence: number;
	/** The item it rests on. */
	item_key: string;
	/** Its URL. */
	url: string;
	/** Its title. */
	title: string;
};

type ClaimsAnswer = { claims: Claim[]; available: boolean };

const isClaimsAnswer = shaped< ClaimsAnswer >( {
	claims: arrayOf(
		shaped< Claim >( {
			subject: isString,
			subject_name: isString,
			predicate: isString,
			object: isString,
			object_name: nullable( isString ),
			confidence: isNumber,
			item_key: isString,
			url: isString,
			title: isString,
		} )
	),
	available: isBoolean,
} );

type FactsAttributes = {
	/** The parts shown. */
	show: string[];
	/** The claims shown before "Show %d more". */
	limit: number;
};

/** A status kind a profile counts. */
type StatusKind = keyof NonNullable< EntityAnswer[ 'status' ] >[ 'kinds' ];

/**
 * The status kinds a profile counts, each with its words.
 * @param n
 */
const COUNTED: Array< [ StatusKind, ( n: number ) => CountText ] > = [
	[
		'feature_request',
		( n ) =>
			/* translators: %d: feature requests about the client. */
			_n(
				'%d feature request',
				'%d feature requests',
				n,
				'newspack-intelligence'
			),
	],
	[
		'complaint',
		( n ) =>
			/* translators: %d: complaints about the client. */
			_n( '%d complaint', '%d complaints', n, 'newspack-intelligence' ),
	],
	[
		'churn_signal',
		( n ) =>
			/* translators: %d: churn risks about the client. */
			_n( '%d churn risk', '%d churn risks', n, 'newspack-intelligence' ),
	],
];

/**
 * Each count that is not zero, as words: a client's status kinds and the
 * day of its last item, else the items about it.
 *
 * @param entity The record.
 * @return The counts.
 */
function countsOf( entity: EntityAnswer ): string[] {
	const { status } = entity;
	if ( ! status ) {
		return 0 < entity.counts.items
			? [ itemsPhrase( entity.counts.items ) ]
			: [];
	}
	const counts = COUNTED.filter(
		( [ kind ] ) => 0 < status.kinds[ kind ]
	).map( ( [ kind, words ] ) =>
		sprintf( words( status.kinds[ kind ] ), status.kinds[ kind ] )
	);
	if ( null !== status.last_item_ts ) {
		counts.push(
			sprintf(
				/* translators: %s: the day of the newest item about it. */
				__( 'Last item %s', 'newspack-intelligence' ),
				shownDay( utcDay( status.last_item_ts ) )
			)
		);
	}
	return counts;
}

/**
 * A role row that held time; a closed row ending where it starts is an
 * import's same-day correction, not a period the entity held the role.
 *
 * @param role The role row.
 * @return Whether it held time.
 */
const heldTime = ( role: EntityRole ): boolean =>
	0 === role.to_ts || role.from_ts !== role.to_ts;

/**
 * @param props The entity counted.
 * @return The counts.
 */
function Counts( {
	entity,
}: {
	/** The record. */
	entity: EntityAnswer;
} ): ReactElement | null {
	const counts = countsOf( entity );
	if ( 0 === counts.length ) {
		return null;
	}
	return (
		<p className="newspack-intelligence__counts">
			{ counts.map( ( count ) => (
				<span key={ count }>{ count }</span>
			) ) }
		</p>
	);
}

/**
 * The claims naming the entity, each in words: its subject and object as
 * chips, but the entity itself, which the page already names.
 *
 * @param props The entity and how many claims to show.
 * @return The facts.
 */
function Claims( {
	entity,
	limit,
}: {
	/** The record. */
	entity: EntityAnswer;
	/** The claims shown before the rest are asked for. */
	limit: number;
} ): ReactElement {
	const { onOpenEntity } = useIntelActions();
	const read = useIntelRead(
		`block:claims:${ useId() }`,
		'claims',
		[ entity.entity_key ],
		isClaimsAnswer
	);
	const chip = ( key: string, name: string ) =>
		key === entity.entity_key ? null : (
			<EntityChip
				entityKey={ key }
				name={ name }
				onOpen={ onOpenEntity }
			/>
		);
	return (
		<Section heading={ __( 'Facts', 'newspack-intelligence' ) }>
			<AnswerBody
				read={ read }
				rows="claims"
				skeleton={ <Skeleton shape="line" count={ 3 } /> }
				empty={ __(
					'No fact names this entity.',
					'newspack-intelligence'
				) }
			>
				{ ( answer ) => (
					<CappedList rows={ answer.claims } limit={ limit }>
						{ ( claim, i ) => (
							<li
								key={ `${ claim.item_key } ${ i }` }
								className="newspack-intelligence__actions"
							>
								{ chip( claim.subject, claim.subject_name ) }
								<span>
									{ word(
										'predicateWords',
										claim.predicate
									) }
								</span>
								{ null === claim.object_name ? (
									<span>{ claim.object }</span>
								) : (
									chip( claim.object, claim.object_name )
								) }
								<Cite url={ claim.url } title={ claim.title } />
							</li>
						) }
					</CappedList>
				) }
			</AnswerBody>
		</Section>
	);
}

/**
 * @param props The entity detailed.
 * @return The details.
 */
function Details( {
	entity,
}: {
	/** The record. */
	entity: EntityAnswer;
} ): ReactElement {
	const { canTune, onOpenEntity } = useIntelActions();
	return (
		<Section heading={ __( 'Details', 'newspack-intelligence' ) }>
			<ul className="newspack-intelligence__facts">
				{ entity.names.map( ( name ) => (
					<li key={ `name ${ name.kind } ${ name.value }` }>
						{ `${ word( 'nameKindWords', name.kind ) }: ${
							name.value
						}` }
					</li>
				) ) }
				{ entity.identifiers.map( ( id ) => (
					<li key={ `id ${ id.kind } ${ id.value }` }>
						{ `${ word( 'identifierWords', id.kind ) }: ${
							id.value
						}` }
					</li>
				) ) }
				{ entity.roles.filter( heldTime ).map( ( role ) => (
					<li key={ `role ${ role.role } ${ role.from_ts }` }>
						{ roleText( role ) }
					</li>
				) ) }
			</ul>
			{ 0 < entity.topics.length && (
				<ul className="newspack-intelligence__chips">
					{ entity.topics.map( ( topic ) => (
						<li key={ topic.topic_key }>
							<EntityChip
								entityKey={ topic.topic_key }
								name={ topic.name }
								onOpen={ onOpenEntity }
							/>
						</li>
					) ) }
				</ul>
			) }
			{ canTune && (
				<details>
					<summary>
						{ __( 'Show the ID', 'newspack-intelligence' ) }
					</summary>
					<p>
						{ sprintf(
							/* translators: %s: the entity's ID. */
							__( 'ID: %s', 'newspack-intelligence' ),
							entity.entity_key
						) }
					</p>
					{ 0 < entity.merged_from.length && (
						<p>
							{ sprintf(
								/* translators: %s: the IDs merged into this entity. */
								__( 'Merged from %s', 'newspack-intelligence' ),
								entity.merged_from.join( ', ' )
							) }
						</p>
					) }
				</details>
			) }
		</Section>
	);
}

/**
 * @param props The block's attributes.
 * @return The block.
 */
function View( { attributes }: ViewProps< FactsAttributes > ): ReactElement {
	const record = useEntityRecord();
	const { show, limit } = attributes;
	return (
		<AnswerBody
			read={ record }
			skeleton={ <Skeleton shape="line" count={ 2 } /> }
		>
			{ ( entity ) => (
				<>
					{ show.includes( 'counts' ) && (
						<Counts entity={ entity } />
					) }
					{ show.includes( 'claims' ) && (
						<Claims entity={ entity } limit={ limit } />
					) }
					{ show.includes( 'details' ) && (
						<Details entity={ entity } />
					) }
				</>
			) }
		</AnswerBody>
	);
}

/**
 * @param props The block's attributes and their setter.
 * @return The controls.
 */
function Controls( {
	attributes,
	setAttributes,
}: ControlsProps< Partial< FactsAttributes > > ): ReactElement {
	const words: Record< string, string > = {
		counts: __( 'Counts', 'newspack-intelligence' ),
		claims: __( 'Facts', 'newspack-intelligence' ),
		details: __( 'Details', 'newspack-intelligence' ),
	};
	return (
		<>
			{ PARTS.map( ( part ) => (
				<CheckboxControl
					key={ part }
					__nextHasNoMarginBottom
					label={ words[ part ] }
					checked={ attributes.show?.includes( part ) }
					onChange={ ( on ) =>
						setAttributes( {
							show: PARTS.filter( ( one ) =>
								one === part
									? on
									: attributes.show?.includes( one )
							),
						} )
					}
				/>
			) ) }
			<RangeControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Facts shown', 'newspack-intelligence' ) }
				min={ 1 }
				max={ 50 }
				value={ attributes.limit }
				onChange={ ( limit ) => setAttributes( { limit } ) }
			/>
		</>
	);
}

export default {
	attributes: shaped< FactsAttributes >( {
		show: arrayOf( isString ),
		limit: isNumber,
	} ),
	View,
	Controls,
} satisfies CompositionBlockView< FactsAttributes >;
