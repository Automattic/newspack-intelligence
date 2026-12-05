/**
 * The Briefing's one `changes` read, which its `since` and `week` blocks
 * share: the Briefing reads it once for its whole layout and provides it, and
 * a block reads its own only when the page provides it no read, as the
 * layout editor's preview does.
 */

import { createContext, useContext } from '@wordpress/element';
import { useIntelRead } from '../hooks/useIntelCommand';
import type { AnswerRead } from '../hooks/useIntelCommand';
import { useIntelPage } from '../layout/PageContext';
import type { Item } from '../components/ItemRow';

/** What of the window's items is dated at or after `since`. */
export type ChangesSummary = {
	/** The instant counted from, UTC seconds. */
	since: number;
	/** The items dated since. */
	items: number;
	/** The open clients they are about. */
	clients: number;
	/** Each summary kind with an item, in order. */
	kinds: Array< { kind: string; items: number; clients: number } >;
};

/**
 * A window item as `briefing changes` lists it: as `search` answers it,
 * with the category lenses admitting it and whether none does.
 */
export type ChangedItem = Item & { categories: string[]; otherwise: boolean };

/**
 * A group `briefing changes` files items under: a client, named by its key
 * and name; a category lens, named the same way; or `otherwise`, whose key
 * and name are null.
 */
type ChangesGroup = {
	/** What it files by. */
	role: 'client' | 'category' | 'otherwise';
	/** The client's or the lens's key. */
	key: string | null;
	/** Its name. */
	name: string | null;
	/** The keys of the items filed under it. */
	items: string[];
};

/** What `briefing changes` answers (`Intelligence_Briefing::changes()`). */
export type ChangesAnswer = {
	/** The order its items are listed in. */
	order: string;
	/** The window's most important items. */
	items: ChangedItem[];
	/** Each item filed once, by client, lens or otherwise. */
	groups: ChangesGroup[];
	/** Each lens named, with the items it admits. */
	categories: Array< { lens_key: string; name: string; count: number } >;
	/** The items every lens named leaves out. */
	otherwise: number;
	/** Every item of the window. */
	total: number;
	/** What arrived since the last look. */
	summary: ChangesSummary;
	/** False when the graph would not open. */
	available: boolean;
};

export type ChangesReadValue = AnswerRead< ChangesAnswer >;

export const ChangesRead = createContext< ChangesReadValue | null >( null );

/**
 * The `changes` read's tokens: since the last look, filed under the lenses.
 *
 * @param since  The last look, UTC seconds, or null for none.
 * @param lenses The category lenses, in order.
 * @return The tokens.
 */
export const changesArgs = (
	since: number | null,
	lenses: string[]
): string[] => [
	'changes',
	...( null === since ? [] : [ `--since=${ since }` ] ),
	...( 0 === lenses.length ? [] : [ `--lenses=${ lenses.join( ',' ) }` ] ),
];

/**
 * The read provided, else this block's own under `scope`.
 *
 * @param scope  Names the block's own read.
 * @param lenses The lenses it files the week under.
 * @return The read.
 */
export function useChanges(
	scope: string,
	lenses: string[]
): ChangesReadValue {
	const shared = useContext( ChangesRead );
	const { since } = useIntelPage();
	const own = useIntelRead(
		scope,
		'briefing',
		shared ? null : changesArgs( since, lenses )
	) as ChangesReadValue;
	return shared ?? own;
}
