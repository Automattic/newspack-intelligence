/* eslint-env jest */
/**
 * The `graph` answer as the force graph draws it: a node for every entity
 * whatever the least shared, a line for each pair sharing at least that many,
 * no hull, each entity a circle holding its item count, and what the shared
 * lighting makes of a selection.
 */

import { lightGraph } from '@newspack-nodes/shared/forceGraph';
import { pageData, VOCABULARY } from '../../views/__tests__/fixtures';
import { ofTypes, toEntityGraph } from '../entityGraph';

/** Four entities, one holding no name and no role, and the pairs they share. */
const ANSWER = {
	entities: [
		{
			key: 'organization:harbor-ledger',
			name: 'Harbor Ledger',
			type: 'organization',
			roles: [ 'competitor', 'former_client' ],
			items: 31,
		},
		{
			key: 'person:ida-marsh',
			name: null,
			type: 'person',
			roles: [],
			items: 12,
		},
		{
			key: 'organization:prairie-signal',
			name: 'Prairie Signal',
			type: 'organization',
			roles: [ 'former_client' ],
			items: 7,
		},
		{
			key: 'event:gull-summit',
			name: 'Gull Summit',
			type: 'event',
			roles: [],
			items: 1,
		},
	],
	pairs: [
		[ 1, 0, 23 ],
		[ 0, 2, 9 ],
		[ 1, 2, 8 ],
	],
	available: true,
};

/** Each type's place in the vocabulary, which colors it. */
const TYPE = Object.fromEntries(
	Object.keys( VOCABULARY.typeWords ).map( ( type, place ) => [
		type,
		`is-type-${ place + 1 }`,
	] )
);

/**
 * A circle's size for a share of the most items: three times the shared size
 * from a least radius of 5, so the largest is five times the smallest, since
 * the graph's charge spreads it far wider than its circles.
 *
 * @param {number} items Its items.
 * @param {number} most  The most any entity drawn holds.
 * @return {number} Its size.
 */
const sized = ( items, most ) => 3 * ( 5 + 20 * Math.sqrt( items / most ) );

beforeEach( () => {
	window.NewspackNodesData = pageData();
	document.documentElement.lang = '';
} );

describe( 'ofTypes', () => {
	it( 'keeps the entities of those types and the pairs among them, renumbered', () => {
		expect( ofTypes( ANSWER, [ 'event', 'organization' ] ) ).toEqual( {
			entities: [
				ANSWER.entities[ 0 ],
				ANSWER.entities[ 2 ],
				ANSWER.entities[ 3 ],
			],
			pairs: [ [ 0, 1, 9 ] ],
		} );
		expect( ofTypes( ANSWER, [] ) ).toEqual( { entities: [], pairs: [] } );
	} );
} );

describe( 'toEntityGraph', () => {
	it( 'draws every entity a line joins, in the answer’s order, colored by its type and titled by type, roles and items', () => {
		expect( toEntityGraph( ANSWER, { minShared: 9 } ).nodes ).toEqual( [
			{
				id: 'organization:harbor-ledger',
				label: 'Harbor Ledger',
				className: TYPE.organization,
				title: 'Harbor Ledger\nOutfit, Rival, Lapsed member, 31 items',
				charge: -6000,
				size: 75,
				detail: '31',
				landmark: true,
				quiet: false,
			},
			{
				id: 'person:ida-marsh',
				label: 'person:ida-marsh',
				className: TYPE.person,
				title: 'person:ida-marsh\nHuman, 12 items',
				charge: -6000,
				size: sized( 12, 31 ),
				detail: '12',
				landmark: true,
				quiet: false,
			},
			{
				id: 'organization:prairie-signal',
				label: 'Prairie Signal',
				className: TYPE.organization,
				title: 'Prairie Signal\nOutfit, Lapsed member, 7 items',
				charge: -6000,
				size: sized( 7, 31 ),
				detail: '7',
				landmark: true,
				quiet: false,
			},
		] );
	} );

	it( 'names the twelve entities the most items are about at every scale, the rest on demand', () => {
		const many = {
			entities: Array.from( { length: 14 }, ( _, place ) => ( {
				key: `topic:kea-${ place }`,
				name: `Kea ${ place }`,
				type: 'topic',
				roles: [],
				items: 14 - place,
			} ) ),
			pairs: Array.from( { length: 13 }, ( _, place ) => [
				place,
				place + 1,
				3,
			] ),
		};
		const { nodes } = toEntityGraph( many, { minShared: 1 } );
		expect( nodes.map( ( { landmark } ) => landmark ) ).toEqual( [
			...Array( 12 ).fill( true ),
			false,
			false,
		] );
		expect( nodes.map( ( { quiet } ) => quiet ) ).toEqual( [
			...Array( 12 ).fill( false ),
			true,
			true,
		] );
	} );

	it( 'names by items, whatever order the answer gives', () => {
		const rising = {
			entities: Array.from( { length: 14 }, ( _, place ) => ( {
				key: `topic:weka-${ place }`,
				name: `Weka ${ place }`,
				type: 'topic',
				roles: [],
				items: place + 1,
			} ) ),
			pairs: Array.from( { length: 13 }, ( _, place ) => [
				place,
				place + 1,
				3,
			] ),
		};
		expect(
			toEntityGraph( rising, { minShared: 1 } )
				.nodes.filter( ( { quiet } ) => quiet )
				.map( ( { id } ) => id )
		).toEqual( [ 'topic:weka-0', 'topic:weka-1' ] );
	} );

	it( 'draws no entity a line does not join', () => {
		expect(
			toEntityGraph( ANSWER, { minShared: 9 } ).nodes.map(
				( { id } ) => id
			)
		).not.toContain( 'event:gull-summit' );
		expect( toEntityGraph( ANSWER, { minShared: 99 } ).nodes ).toEqual(
			[]
		);
	} );

	it( 'sizes each circle by the most items an entity it draws holds', () => {
		const part = ofTypes( ANSWER, [ 'organization', 'event' ] );
		expect(
			toEntityGraph( part, { minShared: 9 } ).nodes.map(
				( { size } ) => size
			)
		).toEqual( [ 75, sized( 7, 31 ) ] );
		const apart = { ...ANSWER, pairs: [ [ 1, 2, 8 ] ] };
		expect(
			toEntityGraph( apart, { minShared: 8 } ).nodes.map(
				( { size } ) => size
			)
		).toEqual( [ 75, sized( 7, 12 ) ] );
	} );

	it( 'writes an item count in the page’s own language', () => {
		document.documentElement.lang = 'de';
		const many = {
			entities: [
				{ ...ANSWER.entities[ 0 ], items: 48213 },
				ANSWER.entities[ 1 ],
			],
			pairs: [ [ 0, 1, 9 ] ],
		};
		expect(
			toEntityGraph( many, { minShared: 9 } ).nodes[ 0 ].detail
		).toBe( '48.213' );
	} );

	it( 'gives each type a color of its own', () => {
		expect( new Set( Object.values( TYPE ) ).size ).toBe( 6 );
		expect( TYPE.organization ).toBe( 'is-type-1' );
		expect( TYPE.event ).toBe( 'is-type-6' );
	} );

	it( 'draws a line for each pair at or above the least shared, as wide as they share', () => {
		const { links } = toEntityGraph( ANSWER, { minShared: 9 } );
		expect(
			links.map( ( { source, target, weight } ) => ( {
				source,
				target,
				weight,
			} ) )
		).toEqual( [
			{
				source: 'person:ida-marsh',
				target: 'organization:harbor-ledger',
				weight: 23,
			},
			{
				source: 'organization:harbor-ledger',
				target: 'organization:prairie-signal',
				weight: 9,
			},
		] );
		expect( new Set( links.map( ( { id } ) => id ) ).size ).toBe( 2 );
	} );

	it( 'names a line by its ends, so it keeps its place when the answer reorders', () => {
		const [ first, second, ...rest ] = ANSWER.entities;
		const moved = {
			...ANSWER,
			entities: [ second, first, ...rest ],
			pairs: [ [ 0, 1, 24 ] ],
		};
		expect( toEntityGraph( moved, { minShared: 1 } ).links[ 0 ].id ).toBe(
			toEntityGraph( ANSWER, { minShared: 1 } ).links[ 0 ].id
		);
	} );

	it( 'draws nothing above the most any pair shares', () => {
		const { nodes, links } = toEntityGraph( ANSWER, { minShared: 24 } );
		expect( nodes ).toEqual( [] );
		expect( links ).toEqual( [] );
	} );

	it( 'pulls a line far, leaving its strength to the graph’s default', () => {
		const pullOf = ( minShared ) =>
			toEntityGraph( ANSWER, { minShared } ).links.map(
				( { strength, distance } ) => [ strength, distance ]
			);
		expect( pullOf( 8 ) ).toEqual( [
			[ undefined, 600 ],
			[ undefined, 600 ],
			[ undefined, 600 ],
		] );
	} );

	it( 'groups nothing, so every line pulls', () => {
		expect(
			Object.keys( toEntityGraph( ANSWER, { minShared: 9 } ) )
		).toEqual( [ 'nodes', 'links' ] );
	} );

	it( 'refuses a role the vocabulary does not word', () => {
		const odd = {
			...ANSWER,
			entities: [
				{ ...ANSWER.entities[ 0 ], roles: [ 'landlord' ] },
				ANSWER.entities[ 1 ],
			],
			pairs: [ [ 0, 1, 9 ] ],
		};
		expect( () => toEntityGraph( odd, { minShared: 9 } ) ).toThrow(
			'word: roleWords word for "landlord" missing'
		);
	} );

	it( 'refuses a type the vocabulary does not word', () => {
		const odd = {
			...ANSWER,
			entities: [
				{ ...ANSWER.entities[ 3 ], type: 'vessel' },
				ANSWER.entities[ 1 ],
			],
			pairs: [ [ 0, 1, 9 ] ],
		};
		expect( () => toEntityGraph( odd, { minShared: 9 } ) ).toThrow(
			'word: typeWords word for "vessel" missing'
		);
	} );
} );

describe( 'the shared lighting', () => {
	const classesOf = ( list ) =>
		Object.fromEntries(
			list.map( ( { id, className } ) => [ id, className ] )
		);

	it( 'keeps each entity’s type color beside what a selection lights', () => {
		const graph = toEntityGraph( ANSWER, { minShared: 9 } );
		const lit = lightGraph( graph, 'organization:prairie-signal' );
		expect( classesOf( lit.nodes ) ).toEqual( {
			'organization:harbor-ledger': `${ TYPE.organization } is-lit`,
			'person:ida-marsh': `${ TYPE.person } is-dimmed`,
			'organization:prairie-signal': `${ TYPE.organization } is-lit`,
		} );
		expect( lit.links.map( ( { className } ) => className ) ).toEqual( [
			'is-dimmed',
			'is-lit',
		] );
	} );

	it( 'keeps each circle’s size and count', () => {
		const lit = lightGraph(
			toEntityGraph( ANSWER, { minShared: 9 } ),
			'person:ida-marsh'
		);
		expect(
			lit.nodes.map( ( { size, detail } ) => [ size, detail ] )
		).toEqual( [
			[ 75, '31' ],
			[ sized( 12, 31 ), '12' ],
			[ sized( 7, 31 ), '7' ],
		] );
	} );
} );
