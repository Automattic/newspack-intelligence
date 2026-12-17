/* eslint-env jest */
/**
 * The `graph` answer as the force graph draws it: a line for each pair
 * sharing at least the least shared, a node for each entity a line joins, no
 * hull, each entity the rect of its name with its item count in its tooltip,
 * and what the shared lighting makes of a selection.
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
	it( 'draws every entity a line joins as its name, in the answer’s order, colored by its type and titled by type, roles and items', () => {
		expect( toEntityGraph( ANSWER, { minShared: 9 } ).nodes ).toEqual( [
			{
				id: 'organization:harbor-ledger',
				label: 'Harbor Ledger',
				className: TYPE.organization,
				title: 'Harbor Ledger\nOutfit, Rival, Lapsed member, 31 items',
				charge: -6000,
			},
			{
				id: 'person:ida-marsh',
				label: 'person:ida-marsh',
				className: TYPE.person,
				title: 'person:ida-marsh\nHuman, 12 items',
				charge: -6000,
			},
			{
				id: 'organization:prairie-signal',
				label: 'Prairie Signal',
				className: TYPE.organization,
				title: 'Prairie Signal\nOutfit, Lapsed member, 7 items',
				charge: -6000,
			},
		] );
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

	it( 'gives each type a color of its own', () => {
		const types = Object.keys( VOCABULARY.typeWords );
		const { nodes } = toEntityGraph(
			{
				entities: types.map( ( type ) => ( {
					...ANSWER.entities[ 3 ],
					key: `${ type }:heron`,
					type,
				} ) ),
				pairs: types.map( ( _, place ) => [ 0, place, 9 ] ),
			},
			{ minShared: 9 }
		);
		expect( nodes.map( ( { className } ) => className ) ).toEqual( [
			'is-type-1',
			'is-type-2',
			'is-type-3',
			'is-type-4',
			'is-type-5',
			'is-type-6',
		] );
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

	it( 'keeps each entity’s name and its tooltip’s items', () => {
		const lit = lightGraph(
			toEntityGraph( ANSWER, { minShared: 9 } ),
			'person:ida-marsh'
		);
		expect(
			lit.nodes.map( ( { label, title } ) => [ label, title ] )
		).toEqual( [
			[
				'Harbor Ledger',
				'Harbor Ledger\nOutfit, Rival, Lapsed member, 31 items',
			],
			[ 'person:ida-marsh', 'person:ida-marsh\nHuman, 12 items' ],
			[
				'Prairie Signal',
				'Prairie Signal\nOutfit, Lapsed member, 7 items',
			],
		] );
	} );
} );
