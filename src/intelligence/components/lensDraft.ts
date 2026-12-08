/**
 * A lens as `lenses` answers it, read into the text a form holds and back
 * into the options `save_lens` and `search` take. The one place that knows
 * the lens's shape, so Lenses and Search read it alike. Its list filters are
 * the page vocabulary's `lensLists`, each `{ field, option, values }`; its
 * tiers, a list narrowing its reader rather than filtering items, are not
 * among them.
 */

import { utcDay } from './format';
import type { LensList } from './words';
import type { Lens } from '../hooks/usePageRead';

/** A form's text, keyed by option. */
type Draft = Record< string, string >;

/** A list a lens holds: one of its list filters, or its tiers. */
type HeldList = { field: LensList[ 'field' ] | 'tiers'; option: string };

/** The lens's tiers, the list it holds beside its list filters. */
const TIERS: HeldList = { field: 'tiers', option: 'tier' };

/**
 * Every list a lens holds: its list filters, then its tiers.
 *
 * @param lists The lens's list filters.
 * @return Every list.
 */
const listsOf = ( lists: LensList[] ): HeldList[] => [ ...lists, TIERS ];

/** Each one-value filter, named alike as the lens's field and its option. */
const VALUES: Array< 'entity' | 'days' | 'by' | 'bucket' > = [
	'entity',
	'days',
	'by',
	'bucket',
];

/** Seconds in a UTC day. */
const DAY_SECONDS = 86400;

/**
 * A lens as a form's text, keyed by option: each list joined by commas,
 * each value as its string, and a value the lens leaves unset, null, as ''.
 *
 * @param lens  A lens as `lenses` answers it, or a draft.
 * @param lists The lens's list filters.
 * @return The draft.
 */
export function lensDraft( lens: Lens | DraftLens, lists: LensList[] ): Draft {
	const { filters } = lens;
	return {
		key: lens.lens_key,
		name: lens.name,
		description: lens.description,
		...Object.fromEntries(
			listsOf( lists ).map( ( { field, option } ) => [
				option,
				listText( filters[ field ] ),
			] )
		),
		...Object.fromEntries(
			VALUES.map( ( name ) => [
				name,
				null === filters[ name ] ? '' : String( filters[ name ] ),
			] )
		),
	};
}

/**
 * A list as a form's text, its values joined by commas.
 *
 * @param list A list, as a lens holds it or as a draft's filters type it.
 * @return The text.
 */
function listText( list: string[] | string | null ): string {
	return Array.isArray( list ) ? list.join( ', ' ) : list ?? '';
}

/**
 * The draft of a lens not yet saved: every field blank.
 *
 * @param lists The lens's list filters.
 * @return The draft.
 */
export function newLens( lists: LensList[] ): Draft {
	return Object.fromEntries(
		[
			'key',
			'name',
			'description',
			...listsOf( lists ).map( ( { option } ) => option ),
			...VALUES,
		].map( ( name ) => [ name, '' ] )
	);
}

/**
 * A draft as the lens it saves: shaped as `lenses` answers one, but with no
 * `week_items`, since nothing is counted until it saves, and its one-value
 * filters as the form's text.
 */
export type DraftLens = {
	/** The key it saves under. */
	lens_key: string;
	/** Its name. */
	name: string;
	/** What it is for. */
	description: string;
	/** Each list as its values, each one-value filter as its text or null. */
	filters: Record< string, string | string[] | null >;
};

/**
 * A draft as the lens it saves.
 *
 * @param draft The form's text, keyed by option.
 * @param lists The lens's list filters.
 * @return The lens.
 */
export function draftLens( draft: Draft, lists: LensList[] ): DraftLens {
	return {
		lens_key: draft.key,
		name: draft.name,
		description: draft.description,
		filters: {
			...Object.fromEntries(
				listsOf( lists ).map( ( { field, option } ) => [
					field,
					listOf( draft[ option ] ),
				] )
			),
			...Object.fromEntries(
				VALUES.map( ( name ) => [
					name,
					'' === draft[ name ] ? null : draft[ name ],
				] )
			),
		},
	};
}

/**
 * The values a list field's text holds, split at its commas, each once, as
 * the server keeps a list.
 *
 * @param text The field's text.
 * @return The values, trimmed, blanks and repeats left out.
 */
export function listOf( text: string ): string[] {
	return [
		...new Set(
			text
				.split( ',' )
				.map( ( one ) => one.trim() )
				.filter( Boolean )
		),
	];
}

/**
 * A draft as the options it sends: each list option split at its commas,
 * every other value as entered, for `commandArgs()` to name, and a new
 * lens keyed by its name, which the server slugs, so no form shows a key.
 *
 * @param draft The form's text, keyed by option.
 * @param lists The lens's list filters.
 * @return The options.
 */
export function draftArgs(
	draft: Draft,
	lists: LensList[]
): Record< string, string | string[] > {
	const listed = new Set( listsOf( lists ).map( ( { option } ) => option ) );
	return Object.fromEntries(
		Object.entries( { ...draft, key: draft.key || draft.name } ).map(
			( [ option, text ] ) => [
				option,
				listed.has( option ) ? listOf( text ) : text,
			]
		)
	);
}

/**
 * The first UTC day of a lens's rolling window, Y-m-d: the last `days` days
 * ending today, as the server reads the lens.
 *
 * @param days How many days.
 * @param now  Milliseconds since the epoch.
 * @return The day.
 */
export function daysSince( days: number, now: number ): string {
	return utcDay( Math.floor( now / 1000 ) - ( days - 1 ) * DAY_SECONDS );
}
