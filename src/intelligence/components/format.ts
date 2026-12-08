/**
 * Formatting for strings and times read off the graph, which other people
 * wrote: an item's URL becomes an href only when it is http or https.
 */

import { __, _n, sprintf } from '@wordpress/i18n';
import { Core } from '@newspack-nodes/runtime';
import { word } from './words';
import type { EntityRole } from '../blocks/record';

/** A phrase holding one `%d`, which a count fills. */
type Counted = `${ string }%d${ string }`;

/**
 * A translated count phrase whose one `%d` takes the count, so `sprintf()`
 * reads its argument as a number.
 */
export type CountText = ReturnType< typeof _n< Counted, Counted > >;

/**
 * The URL as an href, or null for any other scheme.
 *
 * @param url A URL from the graph.
 * @return The URL, when it is safe to link.
 */
export function safeHref( url: string | null ): string | null {
	return 'string' === typeof url && /^https?:\/\//i.test( url ) ? url : null;
}

/**
 * The UTC day of a Unix time, Y-m-d, or '' for none.
 *
 * @param ts Seconds since the epoch; 0 is not a time.
 * @return The day.
 */
export function utcDay( ts: number | null ): string {
	return ts ? new Date( ts * 1000 ).toISOString().slice( 0, 10 ) : '';
}

/** The days back past which a last look is named by its date. */
const WEEK_DAYS = 7;

/** One calendar day, in milliseconds. */
const DAY_MS = 86400000;

/**
 * An `Intl` format in the page's own language, `document.documentElement`'s
 * `lang`, or the default one when that is empty or not a language tag, the
 * one input the constructor's RangeError refuses here.
 *
 * @param Format  The format's constructor.
 * @param options Its options.
 * @return The format.
 */
export function pageFormat< T, O >(
	Format: new ( locale?: string, given?: O ) => T,
	options?: O
): T {
	try {
		return new Format(
			document.documentElement.lang || undefined,
			options
		);
	} catch {
		return new Format( undefined, options );
	}
}

/** Each date format by its options, built on first use, once per module. */
const dateFormats = new Map< string, Intl.DateTimeFormat >();

/**
 * A date format in the page's own language (`pageFormat()`), built once for
 * its options.
 *
 * @param options Its options.
 * @return The format.
 */
function dateFormat(
	options: Intl.DateTimeFormatOptions
): Intl.DateTimeFormat {
	const key = JSON.stringify( options );
	const built = dateFormats.get( key );
	if ( built ) {
		return built;
	}
	const format = pageFormat( Intl.DateTimeFormat, options );
	dateFormats.set( key, format );
	return format;
}

/**
 * An instant by its day and short month, "6 Nov", in `timeZone`, else the
 * reader's.
 *
 * @param at       The instant.
 * @param timeZone The IANA zone to read it in.
 * @return The day and month.
 */
function dayMonth( at: Date, timeZone?: string ): string {
	return sprintf(
		/* translators: 1: day of the month, 2: short month name. */
		__( '%1$s %2$s', 'newspack-intelligence' ),
		dateFormat( { day: 'numeric', timeZone } ).format( at ),
		dateFormat( { month: 'short', timeZone } ).format( at )
	);
}

/**
 * The reader's calendar day of an instant, as a count of days, so two
 * instants a DST change separates still differ by whole days.
 *
 * @param at The instant.
 * @return Days since the epoch, by the local date.
 */
const calendarDay = ( at: Date ): number =>
	Date.UTC( at.getFullYear(), at.getMonth(), at.getDate() ) / DAY_MS;

/**
 * A last look named by the reader's calendar, in the browser's zone: "today
 * at 07:42", "yesterday at 09:05", "Tuesday at 14:31" within a week, else
 * its date, "28 Oct". A mark ahead of `now`, from a skewed clock, is today.
 *
 * @param since The last look, UTC seconds.
 * @param now   The instant it is named from, UTC seconds.
 * @return The name.
 */
export function sinceLabel( since: number, now: number ): string {
	const then = new Date( since * 1000 );
	const days = calendarDay( new Date( now * 1000 ) ) - calendarDay( then );
	if ( WEEK_DAYS <= days ) {
		return dayMonth( then );
	}
	const time = dateFormat( {
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23',
	} ).format( then );
	if ( 1 > days ) {
		/* translators: %s: a time today, 24-hour. */
		return sprintf( __( 'today at %s', 'newspack-intelligence' ), time );
	}
	if ( 1 === days ) {
		return sprintf(
			/* translators: %s: a time yesterday, 24-hour. */
			__( 'yesterday at %s', 'newspack-intelligence' ),
			time
		);
	}
	return sprintf(
		/* translators: 1: weekday name, 2: a time that day, 24-hour. */
		__( '%1$s at %2$s', 'newspack-intelligence' ),
		dateFormat( { weekday: 'long' } ).format( then ),
		time
	);
}

/**
 * A UTC day, Y-m-d, by its day and short month, "6 Nov", with its year only
 * when it is not `today`'s: "6 Nov 2025". Both are UTC days, so no zone moves
 * the day named.
 *
 * @param day   The day, Y-m-d.
 * @param today Today's UTC day, Y-m-d.
 * @return The name.
 */
export function dayLabel( day: string, today: string ): string {
	const named = dayMonth( new Date( `${ day }T00:00:00Z` ), 'UTC' );
	const year = day.slice( 0, 4 );
	return year === today.slice( 0, 4 )
		? named
		: sprintf(
				/* translators: 1: day and short month, 2: year. */
				__( '%1$s %2$s', 'newspack-intelligence' ),
				named,
				year
		  );
}

/**
 * A UTC day, Y-m-d, as the page names it against today: "6 Nov".
 *
 * @param day The day.
 * @return Its name.
 */
export const shownDay = ( day: string ): string =>
	dayLabel( day, utcDay( Core.now() ) );

/**
 * Who took a step, by the kind its actor string leads with: the pipeline
 * (`machine:`), a person (`user:`) or an agent acting for one (`agent:`).
 *
 * @return Each kind's noun.
 */
const actorNouns = (): Record< string, string > => ( {
	machine: __( 'the pipeline', 'newspack-intelligence' ),
	user: __( 'a curator', 'newspack-intelligence' ),
	agent: __( 'an agent', 'newspack-intelligence' ),
} );

/**
 * Who an actor string names, in words. An actor of a kind the graph does
 * not write throws, as `word()` does for a key the vocabulary lacks.
 *
 * @param actor The actor string, such as `user:41`.
 * @return The noun.
 */
export function actorNoun( actor: string ): string {
	const kind = actor.split( ':', 1 )[ 0 ];
	const nouns = actorNouns();
	if ( ! Object.prototype.hasOwnProperty.call( nouns, kind ) ) {
		throw new Error(
			`actorNoun: words for the actor "${ actor }" missing`
		);
	}
	return nouns[ kind ];
}

/**
 * What an entity is called: its name, else its key.
 *
 * @param entity The entity.
 * @return The name.
 */
export const entityName = ( entity: {
	name: string | null;
	entity_key: string;
} ): string => entity.name || entity.entity_key;

/**
 * A usual count in words: "usually under 1" for a mean below 1, else
 * "usually about %d", the mean rounded.
 *
 * @param mean The usual mean.
 * @return The phrase.
 */
export function usualPhrase( mean: number ): string {
	return 1 > mean
		? __( 'usually under 1', 'newspack-intelligence' )
		: sprintf(
				/* translators: %d: the usual count, rounded. */
				__( 'usually about %d', 'newspack-intelligence' ),
				Math.round( mean )
		  );
}

/**
 * A count of items in words: "1 item", "%d items".
 *
 * @param count How many.
 * @return The phrase.
 */
export const itemsPhrase = ( count: number ): string =>
	sprintf(
		/* translators: %d: how many items. */
		_n( '%d item', '%d items', count, 'newspack-intelligence' ),
		count
	);

/**
 * A line's parts as one comma sentence, leaving out only the absent ones —
 * null, undefined and '' — so a 0 still shows.
 *
 * @param parts The parts, in order.
 * @return The line.
 */
export function metaLine( ...parts: unknown[] ): string {
	return parts
		.filter(
			( part ) => null !== part && undefined !== part && '' !== part
		)
		.join( ', ' );
}

/**
 * The named arguments a write's tokens carry, each `--name=value`, by name;
 * none for a reply that echoed no tokens.
 *
 * @param tokens The tokens.
 * @return Each value by its name.
 */
export const argsOf = ( tokens: string[] | null ): Record< string, string > =>
	Object.fromEntries(
		( tokens ?? [] ).map( ( token ) => {
			const at = token.indexOf( '=' );
			return [ token.slice( 2, at ), token.slice( at + 1 ) ];
		} )
	);

/**
 * Whether a list entry built as `condition && value` holds its value.
 *
 * @param entry The entry.
 * @return Whether it is present.
 */
export const present = < T >(
	entry: T
): entry is Exclude< T, false | '' | 0 | null | undefined > => Boolean( entry );

/**
 * Whether a landed write's echoed tokens are the send `sent` names, so a
 * reply to a send an earlier dialog made never acts on the one open now.
 *
 * @param tokens The tokens the reply echoes.
 * @param sent   The tokens the open dialog's last send carried, null for
 *               none.
 * @return Whether they are one send.
 */
export const isSend = (
	tokens: string[] | null,
	sent: string[] | null
): boolean =>
	null !== sent && JSON.stringify( tokens ) === JSON.stringify( sent );

/**
 * An item's key.
 *
 * @param item The item.
 * @return Its key.
 */
export const itemKey = ( item: { item_key: string } ): string => item.item_key;

/**
 * An entity's key.
 *
 * @param entity The entity.
 * @return Its key.
 */
export const entityKey = ( entity: { entity_key: string } ): string =>
	entity.entity_key;

/**
 * A folder's key.
 *
 * @param folder The folder.
 * @return Its key, null for one held before its create answers.
 */
export const collectionKey = ( folder: {
	collection_key: string | null;
} ): string | null => folder.collection_key;

/**
 * One role row by its word: open from its first day, or held between two.
 *
 * @param role The role, `to_ts` 0 while open.
 * @return The row's text.
 */
export function roleText( role: EntityRole ): string {
	const shown = word( 'roleWords', role.role );
	return 0 === role.to_ts
		? sprintf(
				/* translators: 1: role, 2: first UTC day. */
				__( '%1$s since %2$s', 'newspack-intelligence' ),
				shown,
				utcDay( role.from_ts )
		  )
		: sprintf(
				/* translators: 1: role, 2: first UTC day, 3: last UTC day. */
				__( '%1$s %2$s – %3$s', 'newspack-intelligence' ),
				shown,
				utcDay( role.from_ts ),
				utcDay( role.to_ts )
		  );
}

/** Markdown's link and image syntax, read for the text a reader sees. */
const MARKDOWN_LINK = /!?\[([^\]]*)\]\([^)]*\)/g;

/** Markdown's markers for emphasis, code, headings, quotes and list items. */
const MARKDOWN_MARKS = /[*_`~]+|^[ \t]*(?:#{1,6}|>|[-+]|\d+\.)[ \t]+/gm;

/** A bare URL, which evidence reads without. */
const BARE_URL = /\b(?:https?:\/\/|www\.)\S+/gi;

/** The ellipsis the server marks a cut with, and the whitespace beside it. */
const CUT_EDGES = /^[\s…]+|[\s…]+$/g;

/**
 * Text with each run of whitespace one space, its ends trimmed.
 *
 * @param text Any text.
 * @return The text.
 */
const oneLine = ( text: string ): string => text.replace( /\s+/g, ' ' ).trim();

/**
 * A proposal's evidence as plain text: Markdown stripped, URLs dropped and
 * the text cut to the sentence spelling `name`, in any case, with the name
 * as the text spells it held apart for a mark. Evidence spelling no name
 * keeps all its text as the sentence. The text touching the name keeps its
 * spacing, so the three parts read back as the sentence. Evidence that is
 * empty once read, or that the title already shows, whole or cut, answers
 * null.
 *
 * @param text  The evidence the server quoted.
 * @param name  The entity's name.
 * @param title The item's title, shown above it.
 * @return The sentence.
 */
export function evidenceText(
	text: string,
	name: string,
	title: string
): { before: string; name: string; after: string } | null {
	const plain = text
		.replace( MARKDOWN_LINK, '$1' )
		.replace( MARKDOWN_MARKS, '' )
		.replace( BARE_URL, '' );
	const core = oneLine( plain ).replace( CUT_EDGES, '' );
	if ( '' === core || oneLine( title ).includes( core ) ) {
		return null;
	}
	const spelled = new RegExp(
		name.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ),
		'iu'
	);
	const sentence = [
		...pageFormat( Intl.Segmenter, { granularity: 'sentence' } ).segment(
			plain
		),
	]
		.map( ( one ) => one.segment )
		.find( ( one ) => spelled.test( one ) );
	const hit = sentence ? spelled.exec( sentence ) : null;
	if ( ! hit ) {
		return { before: oneLine( plain ), name: '', after: '' };
	}
	const [ found ] = hit;
	const spaced = ( part: string ) => part.replace( /\s+/g, ' ' );
	return {
		before: spaced( hit.input.slice( 0, hit.index ) ).trimStart(),
		name: found,
		after: spaced( hit.input.slice( hit.index + found.length ) ).trimEnd(),
	};
}

/**
 * An extraction's rank reason as a sentence of its own, else "No reason
 * recorded." for an extraction that gave none.
 *
 * @param reason The extraction's rank reason.
 * @return The sentence.
 */
export function reasonText( reason: string | null ): string {
	return reason || __( 'No reason recorded.', 'newspack-intelligence' );
}
