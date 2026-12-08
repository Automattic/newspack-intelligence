/**
 * Review's paged reads of its match and name queues, each read after the
 * cursor the page before it answered.
 */

import { useCallback, useState } from '@wordpress/element';
import { commandArgs, useIntelRead } from '../hooks/useIntelCommand';
import type { AnswerRead } from '../hooks/useIntelCommand';
import type { Guard } from '@newspack-nodes/runtime/guards';

/** The rows one page of a review queue holds. */
export const REVIEW_PAGE = 50;

type QueuePage< A > = AnswerRead< A > & {
	paging: boolean;
	page: number;
	at: string | null;
	reached: Set< string > | null;
	turn: ( to: number ) => boolean;
};

/** One page read, by the cursor it was read after. */
type PageSeen = { listed: string[]; next: string | null };

/**
 * What a queue has seen: the last page answered as it read, the pages its
 * cursors reach and their keys.
 */
type Seen< A > = {
	held: {
		answer: A;
		stale: boolean;
		updatedAt: number | null;
		page: number;
		at: string | null;
	} | null;
	pages: Map< string | null, PageSeen >;
	reached: Set< string > | null;
};

/** What a queue has seen before its first answer. */
const UNSEEN: Seen< never > = { held: null, pages: new Map(), reached: null };

/**
 * One page of a review queue, read after the cursor the page before it
 * answered as `next`; the cursors the reader turned through are a stack, so
 * a page turned back to is read after the cursor it came from. One answer
 * stands in for another, and says so: while the page it turns to is owed,
 * it holds the last page's answer, `next`, `stale` and `updatedAt`
 * included, with `paging` true, and `page` and `at` name that page by its
 * number and the cursor it was read after, so a pager, its focus and the
 * rows a curator judges stay on one page until the next lands, while its
 * `refresh` and `error` stay the owed page's. `turn( to )` goes on to the
 * page after this one, while it is answered and names a `next`, or back to
 * any before it, and answers whether it moved. `reached` holds the keys
 * `keysOf` reads off every page the queue still reaches: its first and,
 * from each page it has read, the one after the `next` that page last
 * answered; null until a page answers.
 *
 * @param scope    Names the read's nodes.
 * @param what     The queue: links or entities.
 * @param keysOf   The keys a page's answer lists.
 * @param isAnswer Whether a value is a page of the queue.
 * @return The page's read.
 */
export function useQueuePage< A extends { next: string | null } >(
	scope: string,
	what: string,
	keysOf: ( answer: A ) => string[],
	isAnswer: Guard< A >
): QueuePage< A > {
	const [ cursors, setCursors ] = useState< Array< string | null > >( [
		null,
	] );
	const at = cursors.at( -1 ) ?? null;
	const read = useIntelRead(
		scope,
		'review',
		[ what, ...commandArgs( { limit: REVIEW_PAGE, after: at } ) ],
		isAnswer
	);
	const [ seen, setSeen ] = useState< Seen< A > >( UNSEEN );
	const { answer, stale, updatedAt } = read;
	if ( answer && answer !== seen.held?.answer ) {
		setSeen(
			see(
				seen.pages,
				{ answer, stale, updatedAt, page: cursors.length, at },
				keysOf
			)
		);
	}
	const shown = read.loading ? seen.held : null;
	const next = read.answer?.next;
	const turn = useCallback(
		( to: number ) => {
			if ( 1 <= to && to < cursors.length ) {
				setCursors( cursors.slice( 0, to ) );
				return true;
			}
			if ( to === cursors.length + 1 && next ) {
				setCursors( [ ...cursors, next ] );
				return true;
			}
			return false;
		},
		[ cursors, next ]
	);
	const { reached } = seen;
	return shown
		? { ...read, ...shown, loading: false, paging: true, reached, turn }
		: {
				...read,
				paging: false,
				page: cursors.length,
				at,
				reached,
				turn,
		  };
}

/**
 * What a queue has seen once a page answers: that page held as it read,
 * and the pages its cursors still reach from the first, with their keys.
 *
 * @param pages  Each page read, by cursor.
 * @param held   The page's answer as it read, its number and its cursor.
 * @param keysOf The keys an answer lists.
 * @return The seen.
 */
function see< A extends { next: string | null } >(
	pages: Map< string | null, PageSeen >,
	held: NonNullable< Seen< A >[ 'held' ] >,
	keysOf: ( answer: A ) => string[]
): Seen< A > {
	const { answer, at } = held;
	const every = new Map( pages ).set( at, {
		listed: keysOf( answer ),
		next: answer.next ?? null,
	} );
	const reach = new Map< string | null, PageSeen >();
	let cursor: string | null = null;
	for (
		let one = every.get( cursor );
		one && ! reach.has( cursor );
		one = every.get( cursor )
	) {
		reach.set( cursor, one );
		cursor = one.next;
	}
	return {
		held,
		pages: reach,
		reached: new Set(
			[ ...reach.values() ].flatMap( ( one ) => one.listed )
		),
	};
}
