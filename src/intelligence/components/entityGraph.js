/**
 * The entity graph as the shared force graph draws it: what the `graph`
 * command answered as nodes and lines, each entity a circle holding how many
 * items are about it.
 */

import { circleSize, nameTheMost } from '@newspack-nodes/shared/forceGraph';
import { entityName, itemsPhrase, metaLine, pageFormat } from './format';
import { word, words } from './words';

/** @typedef {import('@newspack-nodes/shared/forceGraph/model').GraphNode} GraphNode */
/** @typedef {import('@newspack-nodes/shared/forceGraph/model').GraphLink} GraphLink */

/**
 * An entity as `graph` answers it.
 *
 * @typedef {Object} GraphEntity
 * @property {string}   key   Its key.
 * @property {?string}  name  Its name, null for none.
 * @property {string}   type  Its type.
 * @property {string[]} roles Its open roles, in the order the server ranks them.
 * @property {number}   items How many items are about it.
 */

/**
 * @typedef {Object} GraphAnswer
 * @property {GraphEntity[]}              entities  The entities, those the most items are about first.
 * @property {[number, number, number][]} pairs     Two places in `entities`, one related to the other, and how many items they share, the most shared first.
 * @property {boolean}                    available False when the graph would not open.
 */

/** @typedef {Pick<GraphAnswer, 'entities' | 'pairs'>} GraphPart */

/**
 * @typedef {Object} EntityGraph
 * @property {GraphNode[]} nodes One for each entity.
 * @property {GraphLink[]} links One for each pair drawn.
 */

/**
 * What an entity is shown as: its name, else its key.
 *
 * @param {GraphEntity} entity The entity.
 * @return {string} The label.
 */
export const labelOf = ( { name, key } ) =>
	entityName( { name, entity_key: key } );

/**
 * What an entity is, in words: its type, then its open roles.
 *
 * @param {GraphEntity} entity The entity.
 * @return {string} The line.
 */
export const aboutLine = ( entity ) =>
	metaLine(
		word( 'typeWords', entity.type ),
		...entity.roles.map( ( role ) => word( 'roleWords', role ) )
	);

/**
 * An entity's tooltip: its label, then its type, roles and items.
 *
 * @param {GraphEntity} entity The entity.
 * @return {string} The tooltip.
 */
const titleOf = ( entity ) =>
	`${ labelOf( entity ) }\n${ metaLine(
		aboutLine( entity ),
		itemsPhrase( entity.items )
	) }`;

/**
 * The part of the answer naming entities of some types, and the pairs among
 * them.
 *
 * @param {GraphPart} answer What `graph` answered.
 * @param {string[]}  types  The types.
 * @return {GraphPart} That part, its places its own.
 */
export function ofTypes( { entities, pairs }, types ) {
	const places = new Map();
	const kept = entities.filter( ( { type }, place ) => {
		const holds = types.includes( type );
		if ( holds ) {
			places.set( place, places.size );
		}
		return holds;
	} );
	return {
		entities: kept,
		pairs: pairs.flatMap( ( [ a, b, shared ] ) =>
			places.has( a ) && places.has( b )
				? [ [ places.get( a ), places.get( b ), shared ] ]
				: []
		),
	};
}

/** Pixels a line pulls its ends to. */
const DISTANCE = 600;

/** What a joined entity carries, so the lines it holds do not pile names up. */
const JOINED_CHARGE = -6000;

/** How much larger than the shared size a circle draws, against that charge. */
const CIRCLE_SCALE = 3;

/** The least radius a circle takes before its scale, a fifth of the most. */
const LEAST_RADIUS = 5;

/**
 * The answer as the force graph draws it: every entity, colored by its
 * type's place in the vocabulary, a circle sized by its share of the most
 * items any entity drawn holds and holding its count in the page's language,
 * and a line for each pair sharing at least `minShared` items, pulling less
 * the more lines its less joined end has.
 *
 * @param {GraphPart} answer            What `graph` answered, or the part of it drawn.
 * @param {Object}    options
 * @param {number}    options.minShared The fewest items a line stands for.
 * @return {EntityGraph} The graph.
 */
export function toEntityGraph( { entities, pairs }, { minShared } ) {
	const types = Object.keys( words( 'typeWords' ) );
	const drawn = pairs.filter( ( [ , , shared ] ) => shared >= minShared );
	const joins = new Map();
	for ( const place of drawn.flatMap( ( [ a, b ] ) => [ a, b ] ) ) {
		joins.set( place, ( joins.get( place ) ?? 0 ) + 1 );
	}
	const joined = entities.filter( ( _, place ) => joins.has( place ) );
	const most = joined.reduce(
		( high, { items } ) => Math.max( high, items ),
		0
	);
	const count = pageFormat( Intl.NumberFormat );
	const items = new Map( joined.map( ( { key, items: n } ) => [ key, n ] ) );
	const drawnNodes = joined.map( ( entity ) => ( {
		id: entity.key,
		label: labelOf( entity ),
		className: `is-type-${ types.indexOf( entity.type ) + 1 }`,
		title: titleOf( entity ),
		charge: JOINED_CHARGE,
		size: CIRCLE_SCALE * circleSize( entity.items, most, LEAST_RADIUS ),
		detail: count.format( entity.items ),
	} ) );
	const nodes = nameTheMost( drawnNodes, ( { id } ) => items.get( id ) );
	const links = drawn.map( ( [ a, b, shared ] ) => {
		const [ source, target ] = [ entities[ a ].key, entities[ b ].key ];
		return {
			id: `${ source } ${ target }`,
			source,
			target,
			weight: shared,
			distance: DISTANCE,
		};
	} );
	return { nodes, links };
}
