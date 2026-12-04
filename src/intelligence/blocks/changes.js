/**
 * The Briefing's one `changes` read, which its `since` and `week` blocks
 * share: the Briefing reads it once for its whole layout and provides it, and
 * a block reads its own only when the page provides it no read, as the
 * layout editor's preview does.
 */

import { createContext, useContext } from '@wordpress/element';
import { useIntelRead } from '../hooks/useIntelCommand';
import { useIntelPage } from '../layout/PageContext';

/**
 * What of the window's items is dated at or after `since`.
 *
 * @typedef {Object} ChangesSummary
 * @property {number}                                                since   The instant counted from, UTC seconds.
 * @property {number}                                                items   The items dated since.
 * @property {number}                                                clients The open clients they are about.
 * @property {Array<{kind: string, items: number, clients: number}>} kinds   Each summary kind with an item, in order.
 */

/**
 * A window item as `briefing changes` lists it: as `search` answers it,
 * with the category lenses admitting it and whether none does.
 *
 * @typedef {import('../components/ItemRow').Item & {categories: string[], otherwise: boolean}} ChangedItem
 */

/**
 * A group `briefing changes` files items under: a client, named by its key
 * and name; a category lens, named the same way; or `otherwise`, whose key
 * and name are null.
 *
 * @typedef {Object} ChangesGroup
 * @property {'client' | 'category' | 'otherwise'} role  What it files by.
 * @property {?string}                             key   The client's or the lens's key.
 * @property {?string}                             name  Its name.
 * @property {string[]}                            items The keys of the items filed under it.
 */

/**
 * What `briefing changes` answers (`Intelligence_Briefing::changes()`).
 *
 * @typedef {Object} ChangesAnswer
 * @property {string}                                                 order      The order its items are listed in.
 * @property {ChangedItem[]}                                          items      The window's most important items.
 * @property {ChangesGroup[]}                                         groups     Each item filed once, by client, lens or otherwise.
 * @property {Array<{lens_key: string, name: string, count: number}>} categories Each lens named, with the items it admits.
 * @property {number}                                                 otherwise  The items every lens named leaves out.
 * @property {number}                                                 total      Every item of the window.
 * @property {ChangesSummary}                                         summary    What arrived since the last look.
 * @property {boolean}                                                available  False when the graph would not open.
 */

/** @typedef {import('../hooks/useIntelCommand').AnswerRead<ChangesAnswer>} ChangesReadValue */

/** @type {import('react').Context<?ChangesReadValue>} */
export const ChangesRead = createContext( null );

/**
 * The `changes` read's tokens: since the last look, filed under the lenses.
 *
 * @param {?number}  since  The last look, UTC seconds, or null for none.
 * @param {string[]} lenses The category lenses, in order.
 * @return {string[]} The tokens.
 */
export const changesArgs = ( since, lenses ) => [
	'changes',
	...( null === since ? [] : [ `--since=${ since }` ] ),
	...( 0 === lenses.length ? [] : [ `--lenses=${ lenses.join( ',' ) }` ] ),
];

/**
 * The read provided, else this block's own under `scope`.
 *
 * @param {string}   scope  Names the block's own read.
 * @param {string[]} lenses The lenses it files the week under.
 * @return {ChangesReadValue} The read.
 */
export function useChanges( scope, lenses ) {
	const shared = useContext( ChangesRead );
	const { since } = useIntelPage();
	const own = /** @type {ChangesReadValue} */ (
		useIntelRead(
			scope,
			'briefing',
			shared ? null : changesArgs( since, lenses )
		)
	);
	return shared ?? own;
}
