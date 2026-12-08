/**
 * The `needs-attention` block: every client carrying a churn-risk note, by
 * its note, then every signal of every client and team view the block
 * admits, the most recent first, each a pulse line opening the profile or
 * the team view it is about, at most `max` until the rest are asked for. A
 * client's signal is worded by the week, and a team view's by the span the
 * view counts by, as `lenses` lists it.
 */

import {
	Icon,
	RangeControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { chevronRight } from '@wordpress/icons';
import { AnswerBody } from '../components/Answer';
import CappedList from '../components/CappedList';
import { isChurnNoteRecord, noteText } from '../components/ChurnNote';
import LensTokens from '../components/LensTokens';
import PulseLine, { spanWords } from '../components/PulseLine';
import Section from '@newspack-nodes/shared/components/Section';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import { isSignal, signalValue } from '../components/TrendTable';
import { useIntelRead } from '../hooks/useIntelCommand';
import { Core } from '@newspack-nodes/runtime';
import {
	arrayOf,
	isBoolean,
	isNumber,
	isString,
	nullable,
	shaped,
} from '@newspack-nodes/runtime/guards';
import { usePageRead } from '../hooks/usePageRead';
import { useIntelActions } from '../layout/PageContext';
import type { ReactElement } from 'react';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';
import type { ChurnNoteRecord } from '../components/ChurnNote';
import type { Signal } from '../components/TrendTable';
import type { IntelActions } from '../layout/PageContext';

/** The span a client's signals count by, and one a view names none by. */
const SPAN = 'week';

/** The buckets before the latest every signal is judged against. */
const BASELINE = 8;

/** The page processes whose first pulse lines already faded in. */
const faded = new WeakSet< object >();

/**
 * Whether this paint fades the latest points in: only the page's first, and
 * never where the reader asks for less motion.
 *
 * @return Whether it fades.
 */
function useFirstPaint(): boolean {
	const [ fades ] = useState( () => {
		const first = ! faded.has( Core.registry );
		faded.add( Core.registry );
		return (
			first &&
			! window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches
		);
	} );
	return fades;
}

/**
 * What `briefing signals` answers (`Intelligence_Briefing::signals()`):
 * each open client signalling or carrying a churn note, each team view
 * signalling, and whether any held the history its rules judge by.
 */
type AttentionAnswer = {
	/** The clients, by name. */
	clients: Array< {
		entity_key: string;
		name: string;
		signals: Signal[];
		churn_note: ChurnNoteRecord | null;
	} >;
	/** The team views, by name. */
	lenses: Array< { lens_key: string; name: string; signals: Signal[] } >;
	/** Whether any held enough history. */
	judged: boolean;
	/** False when the graph would not open. */
	available: boolean;
};

const isAttentionAnswer = shaped< AttentionAnswer >( {
	clients: arrayOf(
		shaped< AttentionAnswer[ 'clients' ][ number ] >( {
			entity_key: isString,
			name: isString,
			signals: arrayOf( isSignal ),
			churn_note: nullable( isChurnNoteRecord ),
		} )
	),
	lenses: arrayOf(
		shaped< AttentionAnswer[ 'lenses' ][ number ] >( {
			lens_key: isString,
			name: isString,
			signals: arrayOf( isSignal ),
		} )
	),
	judged: isBoolean,
	available: isBoolean,
} );

/**
 * A row the block lists: a client's churn note, or a signal of a client or
 * a team view, each opening what it is about.
 */
type AttentionRow = {
	key: string;
	name: string;
	open: () => void;
} & ( { note: ChurnNoteRecord } | { span: string; signal: Signal } );

type AttentionAttributes = {
	/** The heading. */
	heading: string;
	/** The rows shown before "Show %d more". */
	max: number;
	/** Whether clients' signals are listed. */
	clients: boolean;
	/** The team views listed; none lists every one. */
	lenses: string[];
};

/**
 * Each noted client the block admits, as a row, then each signal, the most
 * recent first.
 *
 * @param answer     The `briefing signals` answer.
 * @param attributes The block's attributes.
 * @param actions    The page's actions.
 * @param spans      Each team view's span, by key.
 * @return The rows.
 */
function rowsOf(
	answer: AttentionAnswer,
	{ clients, lenses }: AttentionAttributes,
	actions: IntelActions,
	spans: Record< string, string >
): AttentionRow[] {
	const noted = ( clients ? answer.clients : [] ).flatMap( ( client ) =>
		client.churn_note
			? [
					{
						key: `${ client.entity_key } note`,
						name: client.name,
						open: () => actions.onOpenEntity( client.entity_key ),
						note: client.churn_note,
					},
			  ]
			: []
	);
	const rows = [
		...( clients ? answer.clients : [] ).flatMap( ( client ) =>
			client.signals.map( ( signal, n ) => ( {
				key: `${ client.entity_key } ${ n }`,
				name: client.name,
				open: () => actions.onOpenEntity( client.entity_key ),
				span: SPAN,
				signal,
			} ) )
		),
		...answer.lenses
			.filter(
				( lens ) =>
					0 === lenses.length || lenses.includes( lens.lens_key )
			)
			.flatMap( ( lens ) =>
				lens.signals.map( ( signal, n ) => ( {
					key: `${ lens.lens_key } ${ n }`,
					name: lens.name,
					open: () => actions.onOpenLens( lens.lens_key ),
					span: spans[ lens.lens_key ] ?? SPAN,
					signal,
				} ) )
			),
	];
	return [
		...noted,
		...rows.sort( ( a, b ) =>
			b.signal.bucket.localeCompare( a.signal.bucket )
		),
	];
}

/**
 * @param props The answer, the block's attributes and the views' spans.
 * @return The rows, or why there are none.
 */
function Rows( {
	answer,
	attributes,
	spans,
}: {
	/** The `briefing signals` answer. */
	answer: AttentionAnswer;
	/** The block's attributes. */
	attributes: AttentionAttributes;
	/** Each team view's span, by key. */
	spans: Record< string, string >;
} ): ReactElement {
	const actions = useIntelActions();
	const fades = useFirstPaint();
	const rows = rowsOf( answer, attributes, actions, spans );
	if ( 0 === rows.length ) {
		return (
			<p className="newspack-nodes-empty-state is-quiet">
				{ answer.judged
					? __(
							'No client or team view moved off its usual range last week.',
							'newspack-intelligence'
					  )
					: __(
							'Too little history to judge changes yet. Signals start once a view has nine weeks.',
							'newspack-intelligence'
					  ) }
			</p>
		);
	}
	return (
		<CappedList
			rows={ rows }
			limit={ attributes.max }
			className="newspack-intelligence__attention"
		>
			{ ( row ) => {
				const subject =
					'signal' in row ? signalValue( row.signal ) : '';
				return (
					<li
						key={ row.key }
						className={ fades ? 'is-fading-in' : undefined }
					>
						{ 'note' in row ? (
							<p className="newspack-intelligence__churn-note">
								{ noteText( row.note ) }
							</p>
						) : (
							<PulseLine
								signal={ row.signal }
								subject={
									subject.charAt( 0 ).toUpperCase() +
									subject.slice( 1 )
								}
								trend={ row.signal.trend }
								partial={ null }
								judged
								several={ false }
								words={ spanWords( row.span, BASELINE ) }
							/>
						) }
						<button
							type="button"
							className="button-link"
							onClick={ row.open }
						>
							{ row.name }
							<Icon icon={ chevronRight } size={ 16 } />
						</button>
					</li>
				);
			} }
		</CappedList>
	);
}

/**
 * @param props The block's attributes.
 * @return The block.
 */
function View( {
	attributes,
}: ViewProps< AttentionAttributes > ): ReactElement {
	const read = useIntelRead(
		'briefing:signals',
		'briefing',
		[ 'signals' ],
		isAttentionAnswer
	);
	const lenses = usePageRead( 'lenses' );
	const listed = lenses.answer;
	const spans = Object.fromEntries(
		( listed?.lenses ?? [] ).flatMap(
			( lens ): Array< [ string, string ] > =>
				lens.filters.bucket
					? [ [ lens.lens_key, lens.filters.bucket ] ]
					: []
		)
	);
	return (
		<Section heading={ attributes.heading }>
			<AnswerBody
				read={ lenses.loading ? { ...read, loading: true } : read }
				skeleton={ <Skeleton shape="line" count={ 3 } /> }
			>
				{ ( answer ) => (
					<Rows
						answer={ answer }
						attributes={ attributes }
						spans={ spans }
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
}: ControlsProps< Partial< AttentionAttributes > > ): ReactElement {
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
				value={ attributes.max }
				onChange={ ( max ) => setAttributes( { max } ) }
			/>
			<ToggleControl
				__nextHasNoMarginBottom
				label={ __( 'Include clients', 'newspack-intelligence' ) }
				checked={ attributes.clients }
				onChange={ ( clients ) => setAttributes( { clients } ) }
			/>
			<LensTokens
				label={ __(
					'Team views (none lists every one)',
					'newspack-intelligence'
				) }
				value={ attributes.lenses ?? [] }
				onChange={ ( lenses ) => setAttributes( { lenses } ) }
			/>
		</>
	);
}

export default {
	attributes: shaped< AttentionAttributes >( {
		heading: isString,
		max: isNumber,
		clients: isBoolean,
		lenses: arrayOf( isString ),
	} ),
	View,
	Controls,
} satisfies CompositionBlockView< AttentionAttributes >;
