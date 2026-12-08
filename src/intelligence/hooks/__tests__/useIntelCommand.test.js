/* eslint-env jest */
/**
 * useIntelRead and useIntelWrite are the substrate's command hooks bound to
 * the Intelligence page: every send passes the `intelligence` group's Tap,
 * and goes to the `intelligence` CI unless a write names another.
 */

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Core } from '@newspack-nodes/runtime';
import { intelWire } from '../../__tests__/intelWire';
import { useIntelRead, useIntelWrite } from '../useIntelCommand';
import { pageData } from '../../views/__tests__/fixtures';

let wire;

beforeEach( () => {
	Core.reset();
	window.NewspackNodesData = pageData();
	wire = intelWire();
} );

const isNamed = ( value ) => 'string' === typeof value?.name;

function Reader() {
	const { answer } = useIntelRead(
		'probe:entity',
		'entity',
		[ 'organization:acme-quillsheet' ],
		isNamed
	);
	return <p>{ answer ? `answer: ${ answer.name }` : 'loading' }</p>;
}

function Guarded() {
	const { answer, error } = useIntelRead(
		'probe:guarded',
		'entity',
		[ 'organization:kestrel-ledger' ],
		isNamed
	);
	if ( error ) {
		return <p>{ error }</p>;
	}
	return <p>{ answer ? `answer: ${ answer.name }` : 'loading' }</p>;
}

function Writer( { ci, ...opts } ) {
	const { run } = useIntelWrite( 'accept_entity', { ci, ...opts } );
	return (
		<button
			type="button"
			className="button"
			onClick={ () => run( { key: 'organization:acme-quillsheet' } ) }
		>
			accept
		</button>
	);
}

describe( 'useIntelRead', () => {
	it( 'reads through the intelligence group from the intelligence CI', async () => {
		wire.replies.entity = { name: 'Acme Quillsheet', available: true };
		render( <Reader /> );
		expect(
			await screen.findByText( 'answer: Acme Quillsheet' )
		).toBeInTheDocument();
		expect( Core.node( 'probe:entity:fetch' ).target ).toBe(
			'intelligence:shell/_http/intelligence'
		);
	} );

	it( 'hands on an answer its guard reads', async () => {
		wire.replies.entity = { name: 'Kestrel Ledger', available: true };
		render( <Guarded /> );
		expect(
			await screen.findByText( 'answer: Kestrel Ledger' )
		).toBeInTheDocument();
	} );

	it( 'refuses an answer its guard does not read, naming the command', async () => {
		wire.replies.entity = { name: 4417, available: true };
		render( <Guarded /> );
		expect(
			await screen.findByText(
				'entity answered in a shape the page cannot read'
			)
		).toBeInTheDocument();
	} );
} );

describe( 'useIntelWrite', () => {
	it( 'hands an unguarded write its answer as it landed', async () => {
		const answer = { ok: true, event_id: 'ev-kea-7962' };
		wire.replies.accept_entity = answer;
		const refresh = jest.fn();
		render( <Writer refresh={ refresh } /> );
		fireEvent.click( screen.getByRole( 'button', { name: 'accept' } ) );
		await waitFor( () =>
			expect( refresh ).toHaveBeenCalledWith( answer, [
				'--key=organization:acme-quillsheet',
			] )
		);
	} );

	it( 'writes through the intelligence group to the intelligence CI', async () => {
		wire.replies.accept_entity = { ok: true };
		render( <Writer /> );
		fireEvent.click( screen.getByRole( 'button', { name: 'accept' } ) );
		await waitFor( () =>
			expect( wire.sentTo( 'accept_entity' ) ).toEqual( [
				'intelligence',
			] )
		);
		expect( Core.node( 'intelligence:accept_entity:fetch' ).target ).toBe(
			'intelligence:shell/_http/intelligence'
		);
	} );

	it( 'writes to the CI it names, still through the intelligence group', async () => {
		wire.replies.accept_entity = { ok: true };
		render( <Writer ci="workers" /> );
		fireEvent.click( screen.getByRole( 'button', { name: 'accept' } ) );
		await waitFor( () =>
			expect( wire.sentTo( 'accept_entity' ) ).toEqual( [ 'workers' ] )
		);
		expect( Core.node( 'workers:accept_entity:fetch' ).target ).toBe(
			'intelligence:shell/_http/workers'
		);
	} );

	it( 'keeps the intelligence group whatever group its options name', async () => {
		wire.replies.accept_entity = { ok: true };
		render( <Writer group="kea-7813" /> );
		fireEvent.click( screen.getByRole( 'button', { name: 'accept' } ) );
		await waitFor( () =>
			expect( wire.sent( 'accept_entity' ) ).toHaveLength( 1 )
		);
		expect( Core.node( 'intelligence:accept_entity:fetch' ).target ).toBe(
			'intelligence:shell/_http/intelligence'
		);
	} );

	it( 'refuses an option the write does not take, naming it', () => {
		jest.spyOn( console, 'error' ).mockImplementation( () => {} );
		expect( () => render( <Writer dirtys={ [ 'entity:' ] } /> ) ).toThrow(
			/dirtys/
		);
	} );
} );

describe( 'a guarded write', () => {
	const isCreated = ( value ) => 'string' === typeof value?.collection_key;

	function Creator( { refresh, onRefused } ) {
		const { run, refusal } = useIntelWrite( 'create_collection', {
			guard: isCreated,
			refresh,
			onRefused,
		} );
		return (
			<>
				<button
					type="button"
					className="button"
					onClick={ () => run( { name: 'Tern ledger' } ) }
				>
					create
				</button>
				<p>{ refusal ?? 'no refusal' }</p>
			</>
		);
	}

	it( 'hands refresh a landed answer its guard reads', async () => {
		const answer = { ok: true, collection_key: 'tern-ledger' };
		wire.replies.create_collection = answer;
		const refresh = jest.fn();
		const onRefused = jest.fn();
		render( <Creator refresh={ refresh } onRefused={ onRefused } /> );
		fireEvent.click( screen.getByRole( 'button', { name: 'create' } ) );
		await waitFor( () =>
			expect( refresh ).toHaveBeenCalledWith( answer, [
				'--name=Tern ledger',
			] )
		);
		expect( onRefused ).not.toHaveBeenCalled();
		expect( screen.getByText( 'no refusal' ) ).toBeInTheDocument();
	} );

	it( 'refuses a landed answer its guard does not read, naming the command', async () => {
		wire.replies.create_collection = { ok: true, event_id: 'ev-u' };
		const refresh = jest.fn();
		const onRefused = jest.fn();
		render( <Creator refresh={ refresh } onRefused={ onRefused } /> );
		fireEvent.click( screen.getByRole( 'button', { name: 'create' } ) );
		const said =
			'create_collection answered in a shape the page cannot read';
		expect( await screen.findByText( said ) ).toBeInTheDocument();
		expect( onRefused ).toHaveBeenCalledWith(
			[ '--name=Tern ledger' ],
			said
		);
		expect( refresh ).not.toHaveBeenCalled();
	} );
} );
