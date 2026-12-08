import { useContext, useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import { Spinner, TextControl } from '@wordpress/components';
import { Icon, check } from '@wordpress/icons';
import useRouterTick from '@newspack-nodes/shared/hooks/useRouterTick';
import { usePersistedFlag } from '@newspack-nodes/shared/hooks/usePersistedState';
import {
	commandArgs,
	useIntelRead,
	useIntelWrite,
} from '../hooks/useIntelCommand';
import Citation from './Citation';
import ItemRow, { ItemRows, isItem } from './ItemRow';
import { Core } from '@newspack-nodes/runtime';
import {
	arrayOf,
	isBoolean,
	isNumber,
	isString,
	optional,
	shaped,
} from '@newspack-nodes/runtime/guards';
import Refusal from './Refusal';
import Unread from '@newspack-nodes/shared/components/Unread';
import { CanManage } from './Answer';
import { pageFormat, present } from './format';
import { daysSince } from './lensDraft';
import { pageData, word } from './words';
import { useEditing } from '@newspack-nodes/shared/composition/page';
import type { ReactElement, ReactNode } from 'react';
import type { AnswerRead } from '../hooks/useIntelCommand';
import type { Item, SaveItem } from './ItemRow';

/** How often an ask still owed its answer is read again, on the Router's tick. */
const POLL_MS = 3000;

/** How long a source shown from its marker stays washed, in milliseconds. */
const WASH_MS = 2000;

/** The states an ask reads while it is still owed its outcome. */
const OWED = [ 'asked', 'planned', 'read' ];

/** One search an ask's plan names (`Ask_Prompts`' `Search`). */
type AskSearch = {
	/** The words searched. */
	words?: string;
	/** The team view searched through. */
	lens?: string;
	/** The entity searched, by name. */
	entity?: string;
	/** The kinds searched. */
	kinds?: string[];
	/** The roles searched. */
	roles?: string[];
	/** The last days searched. */
	days?: number;
};

/**
 * The ask the page holds: its key, the clock's second it landed, whether
 * the page stopped waiting, and the question.
 */
export type HeldAsk = {
	key: string;
	at: number;
	gaveUp: boolean;
	question: string;
};

/** Filters Search opens on, each by its option. */
type SearchFilters = Record< string, string >;

/**
 * One search an ask ran, as the reader reads it: its words, the entity it
 * was about, its lens, its kinds, its roles and its days.
 *
 * @param search A search, as the plan named it.
 * @return The search.
 */
function searchText( search: AskSearch ): string {
	return [
		search.words &&
			sprintf(
				/* translators: %s: the words searched. */
				__( '“%s”', 'newspack-intelligence' ),
				search.words
			),
		search.entity &&
			sprintf(
				/* translators: %s: the entity searched. */
				__( 'about %s', 'newspack-intelligence' ),
				search.entity
			),
		search.lens &&
			sprintf(
				/* translators: %s: the team view searched through. */
				__( 'team view %s', 'newspack-intelligence' ),
				search.lens
			),
		search.kinds &&
			search.kinds
				.map( ( kind ) => word( 'kindWords', kind ) )
				.join( ', ' ),
		search.roles &&
			sprintf(
				/* translators: %s: the roles searched. */
				__( 'about %s', 'newspack-intelligence' ),
				search.roles
					.map( ( role ) => word( 'roleWords', role ) )
					.join( ', ' )
			),
		search.days &&
			sprintf(
				/* translators: %d: how many days were searched. */
				_n(
					'the last %d day',
					'the last %d days',
					search.days,
					'newspack-intelligence'
				),
				search.days
			),
	]
		.filter( Boolean )
		.join( ', ' );
}

/**
 * A plan's search as the filters Search opens on: its words, its lens, its
 * kinds and roles, and its days as the day they start from. The entity it
 * names is a name, not a key, so it is left to the reader.
 *
 * @param search A search, as the plan named it.
 * @return The filters it names.
 */
function searchFilters( search: AskSearch ): SearchFilters {
	return Object.fromEntries(
		[
			[ 'q', search.words ],
			[ 'kind', search.kinds?.join( ',' ) ],
			[ 'role', search.roles?.join( ',' ) ],
			[ 'lens', search.lens ],
			[ 'since', search.days && daysSince( search.days, Date.now() ) ],
		].filter( ( [ , value ] ) => value )
	);
}

/**
 * The steps an ask owed its outcome has taken, each ticked as it ends, and
 * the one under way beside a spinner.
 *
 * @param props The ask's progress.
 * @return The line.
 */
function Stages( {
	answer,
}: {
	/** What `ask_result` answered. */
	answer: Pick< AskResult, 'state' | 'searches' | 'found' >;
} ): ReactElement {
	const done = doneSteps( answer );
	const active = {
		asked: __( 'Planning the search', 'newspack-intelligence' ),
		planned: __( 'Reading the items', 'newspack-intelligence' ),
		read: __( 'Writing the answer', 'newspack-intelligence' ),
	}[ answer.state ];
	return (
		<ol className="newspack-intelligence__stages">
			{ done.map( ( text ) => (
				<li
					key={ text }
					className="newspack-intelligence__stage is-done"
				>
					<Icon icon={ check } size={ 16 } />
					{ text }
				</li>
			) ) }
			<li className="newspack-intelligence__stage is-active">
				<Spinner />
				{ active }
			</li>
		</ol>
	);
}

/**
 * The steps an answer says have ended, in order: the plan, then the read.
 *
 * @param answer What `ask_result` answered.
 * @return Each step's done form.
 */
function doneSteps(
	answer: Pick< AskResult, 'state' | 'searches' | 'found' >
): string[] {
	const planned = sprintf(
		/* translators: %d: how many searches the ask planned. */
		_n(
			'Planned %d search',
			'Planned %d searches',
			answer.searches.length,
			'newspack-intelligence'
		),
		answer.searches.length
	);
	const read = sprintf(
		/* translators: %d: how many items the ask read. */
		_n(
			'Read %d item',
			'Read %d items',
			answer.found,
			'newspack-intelligence'
		),
		answer.found
	);
	return (
		{ planned: [ planned ], read: [ planned, read ] }[ answer.state ] ?? []
	);
}

/**
 * What the ask searched and read, and how many sources its answer cites.
 *
 * @param props The answered ask.
 * @return The line.
 */
function Searched( {
	answer,
}: {
	/** What `ask_result` answered. */
	answer: AskResult;
} ): ReactElement {
	const searches = pageFormat( Intl.ListFormat, {
		type: 'conjunction',
	} ).format( answer.searches.map( searchText ) );
	return (
		<p className="newspack-nodes-status is-muted">
			{ sprintf(
				/* translators: 1: each search the ask ran, 2: the items it read, 3: the sources its answer cites. */
				_n(
					'Searched %1$s. Read %2$d item; this answer cites %3$d.',
					'Searched %1$s. Read %2$d items; this answer cites %3$d.',
					answer.found,
					'newspack-intelligence'
				),
				searches,
				answer.found,
				answer.items.length
			) }
		</p>
	);
}

/**
 * An answered ask: its sentences, each followed by a marker per source it
 * cites that the list holds, how many sentences were left out or hidden,
 * the sources, numbered, and what it searched; or which kind of nothing it
 * is. A marker shows its source in the list, washed for `WASH_MS`.
 *
 * @param props The answer, the question and the rows' handlers.
 * @return The answer.
 */
function Answered( {
	answer,
	question,
	onSearchFor,
	onOpenEntity,
	onSave,
	canTune,
}: {
	/** What `ask_result` answered. */
	answer: AskResult;
	/** The question asked. */
	question: string;
	/** Opens Search on filters. */
	onSearchFor: ( filters: SearchFilters ) => void;
	/** Opens an entity. */
	onOpenEntity: ( key: string ) => void;
	/** Saves an item; absent for a reader. */
	onSave?: SaveItem;
	/** Whether the reader holds tune, which offers each item's exclusion. */
	canTune?: boolean;
} ): ReactElement {
	const listRef = useRef< HTMLOListElement >( null );
	const show = ( n: number ) => {
		const row = listRef.current?.children[ n - 1 ];
		row?.scrollIntoView?.( { block: 'nearest' } );
		row?.classList.add( 'is-washed' );
		setTimeout( () => row?.classList.remove( 'is-washed' ), WASH_MS );
	};
	const counted = [
		0 < answer.dropped &&
			sprintf(
				/* translators: %d: how many sentences were left out. */
				_n(
					'%d sentence was left out because it cited nothing.',
					'%d sentences were left out because they cited nothing.',
					answer.dropped,
					'newspack-intelligence'
				),
				answer.dropped
			),
		0 < answer.hidden &&
			sprintf(
				/* translators: %d: how many sentences are hidden. */
				_n(
					'%d sentence is hidden because you can no longer read its sources.',
					'%d sentences are hidden because you can no longer read their sources.',
					answer.hidden,
					'newspack-intelligence'
				),
				answer.hidden
			),
	].filter( present );
	if ( 0 === answer.found ) {
		return (
			<p className="newspack-nodes-empty-state is-quiet">
				{ __(
					'Nothing you can read matches this question. Try other words, or search instead.',
					'newspack-intelligence'
				) }{ ' ' }
				<button
					type="button"
					className="button"
					onClick={ () => onSearchFor( { q: question } ) }
				>
					{ __( 'Search for these words', 'newspack-intelligence' ) }
				</button>
			</p>
		);
	}
	return (
		<>
			{ 0 === answer.sentences.length && 0 === answer.hidden && (
				<p className="newspack-nodes-empty-state is-quiet">
					{ sprintf(
						/* translators: %d: how many items the ask read. */
						_n(
							'Read %d item, but none of them answers the question.',
							'Read %d items, but none of them answers the question.',
							answer.found,
							'newspack-intelligence'
						),
						answer.found
					) }{ ' ' }
					<button
						type="button"
						className="button"
						onClick={ () =>
							onSearchFor( searchFilters( answer.searches[ 0 ] ) )
						}
					>
						{ __( 'Show the items', 'newspack-intelligence' ) }
					</button>
				</p>
			) }
			{ 0 < answer.sentences.length && (
				<div className="newspack-intelligence__answer">
					{ answer.sentences.map( ( sentence, at ) => (
						<span key={ at }>
							<span>{ sentence.text }</span>
							{ sentence.cites
								.filter(
									( n ) => 1 <= n && n <= answer.items.length
								)
								.map( ( n ) => (
									<Citation
										key={ n }
										n={ n }
										item={ answer.items[ n - 1 ] }
										onShow={ show }
									/>
								) ) }{ ' ' }
						</span>
					) ) }
				</div>
			) }
			{ counted.map( ( text ) => (
				<p key={ text } className="newspack-nodes-status is-muted">
					{ text }
				</p>
			) ) }
			<Searched answer={ answer } />
			{ 0 < answer.items.length && (
				<section
					className="newspack-intelligence__sources"
					aria-label={ __( 'Sources', 'newspack-intelligence' ) }
				>
					<h3>{ __( 'Sources', 'newspack-intelligence' ) }</h3>
					<ItemRows items={ answer.items }>
						<ol
							ref={ listRef }
							className="newspack-intelligence__items"
						>
							{ answer.items.map( ( item ) => (
								<ItemRow
									as="li"
									key={ item.item_key }
									item={ item }
									onOpenEntity={ onOpenEntity }
									onSave={ onSave }
									canTune={ canTune }
								/>
							) ) }
						</ol>
					</ItemRows>
				</section>
			) }
		</>
	);
}

/**
 * What a failed, withheld or abandoned ask says, as one sentence.
 *
 * @param answer What `ask_result` answered.
 * @param gaveUp Whether the page stopped waiting for it.
 * @return The sentence, or null for an ask that has not failed.
 */
function failure( answer: AskResult, gaveUp: boolean ): string | null {
	if ( gaveUp && OWED.includes( answer.state ) ) {
		return __(
			'The answer took too long and was stopped. Ask again.',
			'newspack-intelligence'
		);
	}
	return [ 'failed', 'withheld' ].includes( answer.state )
		? sprintf(
				/* translators: %s: why there is no answer. */
				__( 'No answer: %s.', 'newspack-intelligence' ),
				answer.reason
		  )
		: null;
}

/**
 * The ask's state: refused, unreadable, owed with its steps, given up on,
 * failed, withheld or answered.
 *
 * @param props The read, the ask the page holds and the rows' handlers.
 * @return The state.
 */
function AskState( {
	read,
	asked,
	onAskAgain,
	onSearchFor,
	onOpenEntity,
	onSave,
	canTune,
}: {
	/** What `useIntelRead` returned for `ask_result`. */
	read: AnswerRead< AskResult >;
	/** The ask the page holds. */
	asked: HeldAsk;
	/** Asks the same question again. */
	onAskAgain: () => void;
	/** Opens Search on filters. */
	onSearchFor: ( filters: SearchFilters ) => void;
	/** Opens an entity. */
	onOpenEntity: ( key: string ) => void;
	/** Saves an item; absent for a reader. */
	onSave?: SaveItem;
	/** Whether the reader holds tune, which offers each item's exclusion. */
	canTune?: boolean;
} ): ReactNode {
	const operator = useContext( CanManage );
	const { answer, error, loading } = read;
	if ( error ) {
		return (
			<Unread
				operator={ operator }
				error={ error }
				refresh={ read.refresh }
			/>
		);
	}
	if ( loading || null === answer ) {
		return <Stages answer={ { state: 'asked', searches: [], found: 0 } } />;
	}
	if ( false === answer.available ) {
		return (
			<p className="newspack-nodes-banner is-warning">
				{ __(
					'The intelligence graph could not be opened, so the answer was not read.',
					'newspack-intelligence'
				) }
			</p>
		);
	}
	const failed = failure( answer, asked.gaveUp );
	if ( failed ) {
		return (
			<p className="newspack-nodes-banner is-warning">
				{ failed }{ ' ' }
				{ ! asked.gaveUp && (
					<button
						type="button"
						className="button"
						onClick={ onAskAgain }
					>
						{ __( 'Ask again', 'newspack-intelligence' ) }
					</button>
				) }
			</p>
		);
	}
	if ( OWED.includes( answer.state ) ) {
		return <Stages answer={ answer } />;
	}
	return (
		<>
			<Answered
				answer={ answer }
				question={ asked.question }
				onSearchFor={ onSearchFor }
				onOpenEntity={ onOpenEntity }
				onSave={ onSave }
				canTune={ canTune }
			/>
			<p className="newspack-nodes-status is-muted">
				{ __(
					'Answers use only the items listed. Open a source before acting on it.',
					'newspack-intelligence'
				) }
			</p>
		</>
	);
}

/**
 * Announces each step an ask ends, politely, and its failure assertively,
 * once each as the answer reaches it.
 *
 * @param answer What `ask_result` answered, or null.
 * @param gaveUp Whether the page stopped waiting for it.
 */
function useAnnounced( answer: AskResult | null, gaveUp: boolean ): void {
	const failed = answer ? failure( answer, gaveUp ) : null;
	const step = answer ? doneSteps( answer ).at( -1 ) : undefined;
	useEffect( () => {
		if ( step ) {
			speak( step, 'polite' );
		}
	}, [ step ] );
	useEffect( () => {
		if ( failed ) {
			speak( failed, 'assertive' );
		}
	}, [ failed ] );
}

/** What `ask_result` answers (`Graph_Asks::result()`). */
type AskResult = {
	/** The ask. */
	ask_key: string;
	/** asked, planned, read, answered, failed or withheld. */
	state: string;
	/** Why it failed or was withheld, else ''. */
	reason: string;
	/** The items the answer was written from. */
	found: number;
	/** The sentences left out. */
	dropped: number;
	/** The sentences citing an item the caller cannot read now. */
	hidden: number;
	/** The answer, each sentence citing items by place. */
	sentences: Array< { text: string; cites: number[] } >;
	/** The items cited, as `search` answers them. */
	items: Item[];
	/** The searches the ask ran. */
	searches: AskSearch[];
	/** How long an owed ask is polled. */
	wait_s: number;
	/** False when the graph would not open. */
	available: boolean;
};

/** Whether `ask` answered the key its question was asked under. */
const isAsked = shaped< { ask_key: string } >( { ask_key: isString } );

const isAskResult = shaped< AskResult >( {
	ask_key: isString,
	state: isString,
	reason: isString,
	found: isNumber,
	dropped: isNumber,
	hidden: isNumber,
	sentences: arrayOf(
		shaped< AskResult[ 'sentences' ][ number ] >( {
			text: isString,
			cites: arrayOf( isNumber ),
		} )
	),
	items: arrayOf( isItem ),
	searches: arrayOf(
		shaped< AskSearch >( {
			words: optional( isString ),
			lens: optional( isString ),
			entity: optional( isString ),
			kinds: optional( arrayOf( isString ) ),
			roles: optional( arrayOf( isString ) ),
			days: optional( isNumber ),
		} )
	),
	wait_s: isNumber,
	available: isBoolean,
} );

/**
 * The `ask` block's component, on Search and on any team view or profile
 * whose layout holds the block, a plain part of the page: a question
 * field under its visible label, which sends `ask` with the question alone
 * and holds the key it answers. The answer is read through `ask_result`,
 * again on the Router's tick while it is owed and the graph opens, so the
 * page holds the one key it asked and nothing pairs a reply with its
 * request. The page holds the ask, `{ key, at, gaveUp, question }`, `at`
 * the substrate clock's second it landed, so a switch between views keeps it
 * until **Clear**; the box stops asking once the ask has waited the `wait_s`
 * the server answers. The block's examples show, each as "Try: %s", until
 * the reader's first ask in this browser. While its layout is
 * edited it asks nothing and marks no first ask, its **Ask** inert.
 *
 * @param props The field's copy, the ask the page holds and the rows'
 *              handlers.
 * @return The box.
 */
export default function AskBox( {
	label,
	placeholder,
	examples,
	asked,
	onAsked,
	onSearchFor,
	onOpenEntity,
	onSave,
	canTune,
}: {
	/** The field's visible label. */
	label: string;
	/** The field's placeholder. */
	placeholder: string;
	/** The questions offered before a first ask. */
	examples: string[];
	/** The ask the page holds, or null. */
	asked: HeldAsk | null;
	/** Holds a new one. */
	onAsked: ( asked: HeldAsk | null ) => void;
	/** Opens Search on filters. */
	onSearchFor: ( filters: SearchFilters ) => void;
	/** Opens an entity. */
	onOpenEntity: ( key: string ) => void;
	/** Saves an item; absent for a reader. */
	onSave?: SaveItem;
	/** Whether the reader holds tune, which offers each item's exclusion. */
	canTune?: boolean;
} ): ReactElement {
	const [ question, setQuestion ] = useState( () => asked?.question ?? '' );
	const fieldRef = useRef< HTMLInputElement >( null );
	const sentRef = useRef( '' );
	const [ askedOnce, , markAsked ] = usePersistedFlag(
		`newspack-intelligence:asked-once:${ pageData().userId }`,
		false
	);
	const ask = useIntelWrite( 'ask', {
		scope: 'ask-box:ask',
		// A new ask changes no answer read before it.
		dirties: [],
		guard: isAsked,
		refresh: ( landed ) =>
			onAsked( {
				key: landed.ask_key,
				at: Core.now(),
				gaveUp: false,
				question: sentRef.current,
			} ),
	} );
	const read = useIntelRead(
		'ask-box:result',
		'ask_result',
		null === asked ? null : commandArgs( { key: asked.key } ),
		isAskResult
	);
	const { answer } = read;
	useAnnounced( null === asked ? null : answer, Boolean( asked?.gaveUp ) );
	const owed =
		null !== asked &&
		! asked.gaveUp &&
		null !== answer &&
		OWED.includes( answer.state ) &&
		false !== answer.available
			? { asked, waitS: answer.wait_s }
			: null;
	useRouterTick( {
		name: 'ask-box:poll',
		onTick: () => {
			if ( owed && Core.now() - owed.asked.at >= owed.waitS ) {
				onAsked( { ...owed.asked, gaveUp: true } );
			} else {
				read.refresh();
			}
		},
		intervalMs: POLL_MS,
		enabled: null !== owed,
	} );
	const editing = useEditing();
	const send = ( text: string ) => {
		if ( editing ) {
			return;
		}
		sentRef.current = text;
		if ( ! askedOnce ) {
			markAsked();
		}
		onAsked( null );
		ask.run( { question: text } );
	};
	const blank = '' === question.trim();

	return (
		<section aria-label={ __( 'Ask', 'newspack-intelligence' ) }>
			<form
				className="newspack-intelligence__ask"
				onSubmit={ ( event ) => {
					event.preventDefault();
					if ( ! blank ) {
						send( question );
					}
				} }
			>
				<TextControl
					ref={ fieldRef }
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					label={ label }
					placeholder={ placeholder }
					value={ question }
					onChange={ setQuestion }
				/>
				<button
					type="submit"
					className="button button-primary"
					disabled={ blank || ask.pending }
					aria-disabled={ editing || undefined }
				>
					{ __( 'Ask', 'newspack-intelligence' ) }
				</button>
			</form>
			{ ! askedOnce && 0 < examples.length && (
				<p className="newspack-intelligence__examples">
					{ examples.map( ( example ) => (
						<button
							key={ example }
							type="button"
							className="button-link"
							onClick={ () => setQuestion( example ) }
						>
							{ sprintf(
								/* translators: %s: an example question. */
								__( 'Try: %s', 'newspack-intelligence' ),
								example
							) }
						</button>
					) ) }
				</p>
			) }
			<Refusal error={ ask.refusal } />
			{ null !== asked && (
				<>
					<AskState
						read={ read }
						asked={ asked }
						onAskAgain={ () => send( asked.question ) }
						onSearchFor={ onSearchFor }
						onOpenEntity={ onOpenEntity }
						onSave={ onSave }
						canTune={ canTune }
					/>
					<p className="newspack-intelligence__actions">
						<button
							type="button"
							className="button"
							onClick={ () => {
								setQuestion( '' );
								onAsked( null );
							} }
						>
							{ __( 'Clear', 'newspack-intelligence' ) }
						</button>
						<button
							type="button"
							className="button"
							onClick={ () => {
								setQuestion( '' );
								fieldRef.current?.focus();
							} }
						>
							{ __( 'Ask another', 'newspack-intelligence' ) }
						</button>
					</p>
				</>
			) }
		</section>
	);
}
