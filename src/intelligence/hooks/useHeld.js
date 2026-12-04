import { useEffect, useState } from '@wordpress/element';

/**
 * One held key's hold: the tokens its write sent, as JSON, and the row it
 * shows, null for a row taken out.
 *
 * @template R
 * @typedef {{tokens: string, row: ?R}} Hold
 */

/**
 * A row of the list `K` names on a read's answer.
 *
 * @template {string} K
 * @template {{answer: ?Record<K, unknown[]>}} Read
 * @typedef {NonNullable<Read['answer']>[K][number]} Row
 */

/**
 * The holds a read's rows do not yet reflect: a row taken out still listed,
 * or a row put in that `matches` does not find among the listed rows.
 *
 * @template R
 * @param {Map<string, Hold<R>>}            held    Each held key's hold.
 * @param {R[]}                             listed  The rows read.
 * @param {(row: R) => string}              keyOf   A listed row's key.
 * @param {(listed: R, held: R) => boolean} matches Whether a listed row reflects a held one.
 * @return {Array<[string, Hold<R>]>} The holds still owed, as entries.
 */
function unreflected( held, listed, keyOf, matches ) {
	return [ ...held ].filter( ( [ key, { row } ] ) =>
		row
			? ! listed.some( ( one ) => matches( one, row ) )
			: listed.some( ( one ) => keyOf( one ) === key )
	);
}

/**
 * One read's rows with each write a curator has sent shown from the moment
 * it is sent: the projection records a write seconds after it lands, so a
 * re-read answers the old rows until then.
 *
 * A write holds one key. Holding it with no row takes that key's row out
 * until a read no longer lists it; holding it with a row shows that row in
 * place of the key's row, or after the rows when the key's row is not listed,
 * until a read lists a row `matches` says reflects it. A hold the read
 * reflects gives way to the read. A refusal undoes the hold whose send it
 * echoes, and a refusal echoing none, such as a Router's NOT_AVAILABLE, undoes
 * every hold.
 *
 * @template {string} K
 * @template {{answer: ?Record<K, unknown[]>}} Read
 * @param {Read}                                                  read      What `useIntelRead` returned, its answer typed.
 * @param {K}                                                     rows      The answer's row list.
 * @param {(row: Row<K, Read>) => string}                         keyOf     A listed row's key.
 * @param {(listed: Row<K, Read>, held: Row<K, Read>) => boolean} [matches] Whether a listed row reflects a held one.
 * @return {{read: Read, hold: (key: string, row: ?Row<K, Read>, run: () => string[]) => void, refused: (tokens: string[]) => void}}
 *   The read with every hold shown; `hold()`, which sends a write through
 *   `run` and holds its key; and `refused()`, which undoes the hold whose
 *   send echoed `tokens`, or every hold for none.
 */
export function useHeld( read, rows, keyOf, matches ) {
	const [ held, setHeld ] = useState(
		() => /** @type {Map<string, Hold<Row<K, Read>>>} */ ( new Map() )
	);
	const listed = /** @type {?Array<Row<K, Read>>} */ (
		read.answer?.[ rows ]
	);
	useEffect( () => {
		if ( ! listed ) {
			return;
		}
		setHeld( ( was ) => {
			const kept = unreflected( was, listed, keyOf, matches );
			return kept.length === was.size ? was : new Map( kept );
		} );
	}, [ listed, keyOf, matches ] );

	const shown = () => {
		const live = new Map( unreflected( held, listed, keyOf, matches ) );
		const keys = new Set( listed.map( keyOf ) );
		return [
			...listed.flatMap( ( one ) => {
				const hold = live.get( keyOf( one ) );
				if ( ! hold ) {
					return [ one ];
				}
				return hold.row ? [ hold.row ] : [];
			} ),
			...[ ...live ]
				.filter( ( [ key, { row } ] ) => row && ! keys.has( key ) )
				.map( ( [ , { row } ] ) => row ),
		];
	};

	return {
		read: listed
			? { ...read, answer: { ...read.answer, [ rows ]: shown() } }
			: read,
		hold: ( key, row, run ) => {
			const tokens = JSON.stringify( run() );
			setHeld( ( was ) => new Map( was ).set( key, { tokens, row } ) );
		},
		refused: ( tokens ) => {
			const sent = JSON.stringify( tokens );
			setHeld(
				( was ) =>
					new Map(
						0 === tokens.length
							? []
							: [ ...was ].filter(
									( [ , hold ] ) => hold.tokens !== sent
							  )
					)
			);
		},
	};
}
