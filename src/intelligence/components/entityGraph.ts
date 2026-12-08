/**
 * The entity graph as the shared force graph draws it: what the `graph`
 * command answered as nodes and lines, each entity a circle holding how many
 * items are about it.
 */

import { circleSize, nameTheMost } from '@newspack-nodes/shared/forceGraph';
import { entityName, itemsPhrase, metaLine, pageFormat } from './format';
import { word, words } from './words';
import {
	arrayOf,
	isBoolean,
	isNumber,
	isString,
	nullable,
	shaped,
} from '@newspack-nodes/runtime/guards';
import type {
	GraphLink,
	GraphNode,
} from '@newspack-nodes/shared/forceGraph/model';

/** An entity as `graph` answers it. */
export type GraphEntity = {
	/** Its key. */
	key: string;
	/** Its name, null for none. */
	name: string | null;
	/** Its type, null where the entities table holds no row for it. */
	type: string | null;
	/** Its open roles, in the order the server ranks them. */
	roles: string[];
	/** How many items are about it. */
	items: number;
};

/** An entity whose type is known, as a type's box shows it. */
export type TypedEntity = GraphEntity & { type: string };

export type GraphAnswer = {
	/** The entities, those the most items are about first. */
	entities: GraphEntity[];
	/**
	 * Two places in `entities`, one related to the other, and how many items
	 * they share, the most shared first.
	 */
	pairs: Array< [ number, number, number ] >;
	/** False when the graph would not open. */
	available: boolean;
};

/**
 * @param value A value.
 * @return Whether it is a pair: two places and the items they share.
 */
const isPair = ( value: unknown ): value is [ number, number, number ] =>
	Array.isArray( value ) && 3 === value.length && value.every( isNumber );

export const isGraphAnswer = shaped< GraphAnswer >( {
	entities: arrayOf(
		shaped< GraphEntity >( {
			key: isString,
			name: nullable( isString ),
			type: nullable( isString ),
			roles: arrayOf( isString ),
			items: isNumber,
		} )
	),
	pairs: arrayOf( isPair ),
	available: isBoolean,
} );

/** The entities of the types shown, and the pairs among them. */
export type GraphPart = {
	entities: TypedEntity[];
	pairs: GraphAnswer[ 'pairs' ];
};

export type EntityGraph = {
	/** One for each entity. */
	nodes: GraphNode[];
	/** One for each pair drawn, weighted by the items the two share. */
	links: Array< GraphLink & { weight: number } >;
};

/**
 * What an entity is shown as: its name, else its key.
 *
 * @param entity The entity.
 * @return The label.
 */
export const labelOf = ( { name, key }: GraphEntity ): string =>
	entityName( { name, entity_key: key } );

/**
 * What an entity is, in words: its type, then its open roles.
 *
 * @param entity The entity.
 * @return The line.
 */
export const aboutLine = ( entity: TypedEntity ): string =>
	metaLine(
		word( 'typeWords', entity.type ),
		...entity.roles.map( ( role ) => word( 'roleWords', role ) )
	);

/**
 * An entity's tooltip: its label, then its type, roles and items.
 *
 * @param entity The entity.
 * @return The tooltip.
 */
const titleOf = ( entity: TypedEntity ): string =>
	`${ labelOf( entity ) }\n${ metaLine(
		aboutLine( entity ),
		itemsPhrase( entity.items )
	) }`;

/**
 * The part of the answer naming entities of some types, and the pairs among
 * them; an entity whose type is unknown is of none.
 *
 * @param answer What `graph` answered.
 * @param types  The types.
 * @return That part, its places its own.
 */
export function ofTypes(
	{ entities, pairs }: Pick< GraphAnswer, 'entities' | 'pairs' >,
	types: string[]
): GraphPart {
	const places = new Map< number, number >();
	const kept = entities.filter( ( entity, place ): entity is TypedEntity => {
		const holds = null !== entity.type && types.includes( entity.type );
		if ( holds ) {
			places.set( place, places.size );
		}
		return holds;
	} );
	return {
		entities: kept,
		pairs: pairs.flatMap< [ number, number, number ] >(
			( [ a, b, shared ] ) => {
				const from = places.get( a );
				const to = places.get( b );
				return undefined === from || undefined === to
					? []
					: [ [ from, to, shared ] ];
			}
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
 * @param answer  What `graph` answered, or the part of it drawn.
 * @param options How many items a line must stand for.
 * @return The graph.
 */
export function toEntityGraph(
	{ entities, pairs }: GraphPart,
	{
		minShared,
	}: {
		/** The fewest items a line stands for. */
		minShared: number;
	}
): EntityGraph {
	const types = Object.keys( words( 'typeWords' ) );
	const drawn = pairs.filter( ( [ , , shared ] ) => shared >= minShared );
	const joins = new Map< number, number >();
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
