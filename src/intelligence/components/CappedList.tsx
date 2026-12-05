/**
 * A block's capped list: at most `limit` rows until the reader asks for the
 * rest the list holds with "Show %d more", each row the `<li>` its
 * `children` draws. A caller that outlives the list may hold that answer.
 */

import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import type { ReactElement, ReactNode } from 'react';

/**
 * @param props The rows, the cap, the ask for the rest and the row drawer.
 * @return The list.
 */
export default function CappedList< T >( {
	rows,
	limit,
	all: held,
	onAll,
	className = 'newspack-intelligence__facts',
	children,
}: {
	/** Every row the list holds. */
	rows: T[];
	/** The rows shown before the rest are asked for. */
	limit: number;
	/** Whether the rest were asked for; the list's own answer when omitted. */
	all?: boolean;
	/** Takes the ask for the rest, with `all`. */
	onAll?: () => void;
	/** The list's class, else a profile's facts list's. */
	className?: string;
	/** Draws one row as its `<li>`. */
	children: ( row: T, index: number ) => ReactNode;
} ): ReactElement {
	const [ asked, setAsked ] = useState( false );
	const shown = held ?? asked ? rows : rows.slice( 0, limit );
	return (
		<>
			<ul className={ className }>
				{ shown.map( ( row, index ) => children( row, index ) ) }
			</ul>
			{ shown.length < rows.length && (
				<button
					type="button"
					className="button-link"
					onClick={ onAll ?? ( () => setAsked( true ) ) }
				>
					{ sprintf(
						/* translators: %d: rows the list holds but does not show yet. */
						__( 'Show %d more', 'newspack-intelligence' ),
						rows.length - shown.length
					) }
				</button>
			) }
		</>
	);
}
