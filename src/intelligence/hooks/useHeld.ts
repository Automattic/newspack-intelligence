import { useEffect, useState } from '@wordpress/element';

/**
 * One held key's hold: the tokens its write sent, as JSON, and the row it
 * shows, null for a row taken out.
 */
type Hold< R > = { tokens: string; row: R | null };

/** A row of the list `K` names on a read's answer. */
type Row<
	K extends string,
	Read extends { answer: Record< K, unknown[] > | null },
> = NonNullable< Read[ 'answer' ] >[ K ][ number ];

/**
 * The holds a read's rows do not yet reflect: a row taken out still listed,
 * or a row put in that `matches` does not find among the listed rows.
 *
 * @param held    Each held key's hold.
 * @param listed  The rows read.
 * @param keyOf   A listed row's key.
 * @param matches Whether a listed row reflects a held one.
 * @return The holds still owed, as entries.
 */
function unreflected< R, H extends R >(
	held: Map< string, Hold< H > >,
	listed: R[],
	keyOf: ( row: R ) => string | null,
	matches: ( listed: R, held: H ) => boolean
): Array< [ string, Hold< H > ] > {
	return [ ...held ].filter( ( [ key, { row } ] ) =>
		row
			? ! listed.some( ( one ) => matches( one, row ) )
			: listed.some( ( one ) => keyOf( one ) === key )
	);
}

/**
 * Stands in for `matches` where a caller gave none, which only holds a row
 * out; a row held in would need it, so that throws.
 *
 * @throws {Error} Always, naming the missing `matches`.
 */
const unmatched = (): never => {
	throw new Error( 'useHeld: matches missing' );
};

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
 * @param read    What `useIntelRead` returned, its answer typed.
 * @param rows    The answer's row list.
 * @param keyOf   A listed row's key.
 * @param matches Whether a listed row reflects a held one.
 * @return The read with every hold shown; `hold()`, which sends a write
 *   through `run` and holds its key; and `refused()`, which undoes the hold
 *   whose send echoed `tokens`, or every hold for none.
 */
export function useHeld<
	K extends string,
	Read extends { answer: Record< K, unknown[] > | null },
	Held extends Row< K, Read > = Row< K, Read >,
>(
	read: Read,
	rows: K,
	keyOf: ( row: Row< K, Read > ) => string | null,
	matches?: ( listed: Row< K, Read >, held: Held ) => boolean
): {
	read: Read;
	hold: ( key: string, row: Held | null, run: () => string[] ) => void;
	refused: ( tokens: string[] ) => void;
} {
	const [ held, setHeld ] = useState(
		() => new Map< string, Hold< Held > >()
	);
	const answer: NonNullable< Read[ 'answer' ] > | null = read.answer;
	const listed: Array< Row< K, Read > > | null = answer?.[ rows ] ?? null;
	useEffect( () => {
		if ( ! listed ) {
			return;
		}
		setHeld( ( was ) => {
			const kept = unreflected(
				was,
				listed,
				keyOf,
				matches ?? unmatched
			);
			return kept.length === was.size ? was : new Map( kept );
		} );
	}, [ listed, keyOf, matches ] );

	const shown = ( rowsRead: Array< Row< K, Read > > ) => {
		const live = new Map< string | null, Hold< Held > >(
			unreflected( held, rowsRead, keyOf, matches ?? unmatched )
		);
		const keys = new Set( rowsRead.map( keyOf ) );
		return [
			...rowsRead.flatMap( ( one ) => {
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
			? { ...read, answer: { ...answer, [ rows ]: shown( listed ) } }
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
