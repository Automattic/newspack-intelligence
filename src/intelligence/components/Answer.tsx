import { createContext, useContext } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Core } from '@newspack-nodes/runtime';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import Unread from '@newspack-nodes/shared/components/Unread';
import type { ReactNode } from 'react';
import { sinceLabel } from './format';

/**
 * Whether the reader is an operator, provided once by the page from its
 * `canManage`: a refusal's own words are for someone who can act on them. It
 * gates words the browser already holds, never what a read answers, and a
 * tree with no provider renders as it does for a reader.
 */
export const CanManage = createContext( false );

/**
 * One read's answer in exactly one of its states: owed, refused, a store
 * that would not open, a graph holding no rows here, or the rows themselves.
 * The two kinds of nothing carry different words, because "the store did
 * not open" and "the graph holds nothing" call for different responses. An
 * answer remembered from an earlier read says when it was read while the
 * fresh one is owed.
 *
 * @param props The read, its row lists, its empty state, its skeleton and
 *              the rows' renderer.
 * @return The answer's state.
 */
export function AnswerBody< A extends Record< string, unknown > >( {
	read,
	rows,
	empty,
	skeleton,
	children,
}: {
	/** What `useIntelRead` returned, its answer typed. */
	read: {
		answer: A | null;
		error: string | null;
		loading: boolean;
		stale?: boolean;
		updatedAt?: number | null;
		refresh?: () => void;
	};
	/**
	 * The answer's row lists, empty when every one is; an answer without one
	 * is never empty.
	 */
	rows?: string | string[];
	/** What an answer with no rows says, and any control inviting what to do. */
	empty?: ReactNode;
	/** What stands in while the answer is owed; three item rows when omitted. */
	skeleton?: ReactNode;
	/** Renders the rows. */
	children: ( answer: A ) => ReactNode;
} ): ReactNode {
	const { answer, error, loading, stale, updatedAt, refresh } = read;
	const operator = useContext( CanManage );
	if ( error ) {
		return (
			<Unread operator={ operator } error={ error } refresh={ refresh } />
		);
	}
	if ( loading || null === answer ) {
		return skeleton ?? <Skeleton />;
	}
	return (
		<>
			<Rows answer={ answer } rows={ rows } empty={ empty }>
				{ children }
			</Rows>
			{ stale && 'number' === typeof updatedAt && (
				<p className="newspack-nodes-status is-muted">
					{ sprintf(
						/* translators: %s: the time the answer shown was read. */
						__( 'Updated %s', 'newspack-intelligence' ),
						sinceLabel( updatedAt, Core.now() )
					) }
				</p>
			) }
		</>
	);
}

/**
 * An answer in hand: a store that would not open, no rows, or the rows.
 *
 * @param props The answer, its row lists, its empty state and its renderer.
 * @return What the answer holds.
 */
function Rows< A extends Record< string, unknown > >( {
	answer,
	rows,
	empty,
	children,
}: {
	/** The answer. */
	answer: A;
	/** Its row lists. */
	rows?: string | string[];
	/** What no rows says. */
	empty?: ReactNode;
	/** Renders the rows. */
	children: ( answer: A ) => ReactNode;
} ): ReactNode {
	if ( false === answer.available ) {
		return (
			<p className="newspack-nodes-banner is-warning">
				{ __(
					'The intelligence store did not open, so this was not read. An administrator can check the status above.',
					'newspack-intelligence'
				) }
			</p>
		);
	}
	if ( rows && emptyAt( answer, rows ) ) {
		return <p className="newspack-nodes-empty-state is-quiet">{ empty }</p>;
	}
	return children( answer );
}

/**
 * @param answer An answer.
 * @param rows   Its row lists.
 * @return Whether every one is an empty list; one the answer lacks is not.
 */
function emptyAt( answer: Record< string, unknown >, rows: string | string[] ) {
	return ( Array.isArray( rows ) ? rows : [ rows ] ).every( ( key ) => {
		const list = answer[ key ];
		return Array.isArray( list ) && 0 === list.length;
	} );
}
