/**
 * A client's churn-risk note in words: what puts the client at risk, who
 * owns it and the next step, each only when given. The profile shows it,
 * and the Briefing's Needs attention lists the client by it.
 */

import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import type { ReactElement } from 'react';
import { shownDay } from './format';
import { isString, optional, shaped } from '@newspack-nodes/runtime/guards';

export type ChurnNoteRecord = {
	/** What puts the client at risk. */
	text: string;
	/** Who owns the next step; '' for none. */
	owner: string;
	/** What happens next; '' for none. */
	next_step: string;
	/** The day it is due, Y-m-d; '' for none. */
	day: string;
	/** The actor who set it, as a read answers it. */
	by?: string;
};

export const isChurnNoteRecord = shaped< ChurnNoteRecord >( {
	text: isString,
	owner: isString,
	next_step: isString,
	day: isString,
	by: optional( isString ),
} );

/**
 * Words without the full stops they end in, so a sentence ends in one.
 *
 * @param words The words.
 * @return The words, unstopped.
 */
const unstopped = ( words: string ): string => words.replace( /\.+$/, '' );

/**
 * The next step in words, or null for none.
 *
 * @param note The note.
 * @return The sentence.
 */
function nextText( note: ChurnNoteRecord ): string | null {
	if ( note.next_step && note.day ) {
		return sprintf(
			/* translators: 1: the next step, 2: the day it is due. */
			__( 'Next: %1$s, by %2$s.', 'newspack-intelligence' ),
			unstopped( note.next_step ),
			shownDay( note.day )
		);
	}
	if ( note.next_step ) {
		return sprintf(
			/* translators: %s: the next step. */
			__( 'Next: %s.', 'newspack-intelligence' ),
			unstopped( note.next_step )
		);
	}
	return note.day
		? sprintf(
				/* translators: %s: the day the next step is due. */
				__( 'By %s.', 'newspack-intelligence' ),
				shownDay( note.day )
		  )
		: null;
}

/**
 * The note as one line.
 *
 * @param note The note.
 * @return The line.
 */
export function noteText( note: ChurnNoteRecord ): string {
	return [
		sprintf(
			/* translators: %s: what puts the client at risk. */
			__( 'Churn risk: %s.', 'newspack-intelligence' ),
			unstopped( note.text )
		),
		note.owner &&
			sprintf(
				/* translators: %s: who owns the next step. */
				__( 'Owner: %s.', 'newspack-intelligence' ),
				note.owner
			),
		nextText( note ),
	]
		.filter( Boolean )
		.join( ' ' );
}

/**
 * The note, with **Edit note** where the reader may edit it.
 *
 * @param props The note and its edit control.
 * @return The note.
 */
export default function ChurnNote( {
	note,
	onEdit,
}: {
	/** The note. */
	note: ChurnNoteRecord;
	/** Opens its form; null for a reader. */
	onEdit: ( () => void ) | null;
} ): ReactElement {
	return (
		<p className="newspack-intelligence__churn-note">
			<span>{ noteText( note ) }</span>
			{ onEdit && (
				<Button variant="link" onClick={ onEdit }>
					{ __( 'Edit note', 'newspack-intelligence' ) }
				</Button>
			) }
		</p>
	);
}
