/**
 * The reads the Intelligence page's views and blocks share, each read once
 * for the whole page and provided to everything beneath it, a view hidden
 * under a profile and the layout editor's preview among them: so the page
 * sends one read per verb and arguments, and every reader shows that one
 * live read, never an answer another read holds.
 */

import { createContext, useContext } from '@wordpress/element';
import { useIntelRead } from './useIntelCommand';

/**
 * Each shared read by name: its verb and its argument tokens.
 *
 * @type {Object<string, {command: string, args: string[]}>}
 */
const READS = {
	lenses: { command: 'lenses', args: [] },
	watches: { command: 'watches', args: [] },
	folders: { command: 'collections', args: [] },
	review: { command: 'review', args: [ 'links', '--limit=1' ] },
	collection: { command: 'health', args: [ 'collection' ] },
	sources: { command: 'health', args: [ 'sources' ] },
	backlog: { command: 'health', args: [ 'backlog' ] },
	extraction: { command: 'health', args: [ 'extraction' ] },
};

/** @typedef {ReturnType<typeof useIntelRead>} Read */

/**
 * One lens as `lenses` answers it (`Graph_Query::lenses()`), its filters the
 * whole `Graph_Query::unfiltered()` shape.
 *
 * @typedef {Object} Lens
 * @property {string}                                                                                                                                                 lens_key    Its key.
 * @property {string}                                                                                                                                                 name        Its name.
 * @property {string}                                                                                                                                                 description What it is for.
 * @property {{kinds: string[], topics: string[], roles: string[], sources: string[], entity: ?string, days: ?number, tiers: string[], by: ?string, bucket: ?string}} filters     Its filters.
 * @property {number}                                                                                                                                                 week_items  The items it admits from the last seven UTC days.
 */

/** @typedef {{lenses: Lens[], available: boolean}} LensesAnswer */

/**
 * One folder as `collections` lists it (`Graph_Query::collections()`).
 *
 * @typedef {Object} Folder
 * @property {string}  collection_key Its key.
 * @property {string}  name           Its name.
 * @property {number}  created_ts     When it was made, UTC seconds.
 * @property {number}  items          The items it holds a readable copy of.
 * @property {?number} recent_ts      The caller's latest save into it.
 */

/** @typedef {{collections: Folder[], available: boolean}} FoldersAnswer */

/**
 * A folder held from its create until a read lists it: its key null while
 * the create has not answered one, and no time it was made yet.
 *
 * @typedef {Omit<Folder, 'collection_key' | 'created_ts'> & {collection_key: ?string, created_ts: null}} HeldFolder
 */

/**
 * The folders shown: each one `collections` lists, and each one held.
 *
 * @typedef {{collections: Array<Folder | HeldFolder>, available: boolean}} ShownFolders
 */

/**
 * An item a folder holds, as `collections <key>` lists it: its most
 * restricted copy the caller reads, with that copy's marks.
 *
 * @typedef {Object} SavedItem
 * @property {string}                             item_key Its key.
 * @property {string}                             url      The copy's URL.
 * @property {string}                             title    The copy's title.
 * @property {string}                             actor    Who saved it.
 * @property {number}                             saved_ts When, UTC seconds.
 * @property {Array<{mark: string, day: string}>} marks    Where it was used, in mark order.
 */

/**
 * One folder's items as `collections <key>` answers them, its name and
 * creation null while the graph will not open.
 *
 * @typedef {{collection_key: string, name: ?string, created_ts: ?number, items: SavedItem[], available: boolean}} FolderAnswer
 */

/** @typedef {{kind: 'lens' | 'entity' | 'collection', key: string}} WatchTarget */

/**
 * One of the caller's watches as `watches` answers it
 * (`Graph_Watches::watches()`).
 *
 * @typedef {Object} Watch
 * @property {string}      watch_key Its key.
 * @property {string}      name      Its name.
 * @property {WatchTarget} target    The lens, entity or collection it follows.
 * @property {boolean}     digest    Whether it emails a daily digest.
 * @property {boolean}     instant   Whether it emails each new match.
 * @property {boolean}     inbox     Whether it lists its unseen matches.
 * @property {number}      unseen    Its unseen matches.
 */

/** @typedef {{watches: Watch[], available: boolean}} WatchesAnswer */

/**
 * The `health collection` slice (`Intelligence_Health::collection()`): the
 * running topology's worker state, else `unconfigured` with the lists
 * file's path for a manager alone, else `inactive` with the topologies
 * offered.
 *
 * @typedef {Object} CollectionSlice
 * @property {string}   state        The state.
 * @property {string}   [topology]   The topology running Intelligence.
 * @property {string}   [file]       Where the lists file belongs.
 * @property {string[]} [topologies] The compositions offered to activate.
 */

/**
 * A source's row in the `health sources` slice: its snapshot's
 * `Source_Node::BLANK_STATUS` fields, each null where it published none,
 * or an idle row naming the credential it lacks, or `{ state: unknown }`.
 * Below manage, `credential` and `last_error` are left out.
 *
 * @typedef {Object} SourceRow
 * @property {string}                        name            The node's name.
 * @property {string}                        class           Its `make_node` type.
 * @property {string}                        tier            Its tier.
 * @property {?string}                       state           Its state.
 * @property {?number}                       [last_ok_at]    Its last good fetch, UTC seconds.
 * @property {?string}                       [last_error]    Its last error.
 * @property {?number}                       [failing_since] When it started failing.
 * @property {?number}                       [failed]        The requests that failed.
 * @property {?number}                       [requests]      The requests it made.
 * @property {?string}                       [reason]        Why it cannot fetch.
 * @property {?{url: string, group: string}} [credential]    The Vault entry it lacks.
 */

/**
 * A client whose own feed has gone dead, as `health sources` names it.
 *
 * @typedef {Object} DeadClient
 * @property {string} entity_key The client's survivor.
 * @property {string} name       Its name, else its key.
 * @property {string} domain     The feed's domain.
 * @property {number} since      When the feed went dead, UTC seconds.
 */

/** @typedef {{sources: SourceRow[], dead_clients: DeadClient[]}} SourcesSlice */

/**
 * The `health backlog` slice (`Intelligence_Health::backlog()`).
 *
 * @typedef {Object} BacklogSlice
 * @property {string}                                 reason  Why items wait to resolve, '' for none.
 * @property {?number}                                held    The entries the later queue holds.
 * @property {?number}                                since   When the hold began.
 * @property {?{first_day: string, last_day: string}} dropped The Y-m-d days the queue dropped.
 */

/**
 * The `health extraction` slice: the extractor's snapshot, its
 * `Extractor_Node::BLANK_STATUS` fields, else `{ mode: unknown, last_mode? }`;
 * beside it the model calls queued. Below manage, `vault_group` and
 * `last_error` are left out.
 *
 * @typedef {Object} ExtractionSlice
 * @property {string}                                             mode            `call`, `heuristic` or `unknown`.
 * @property {string}                                             [last_mode]     How the newest extraction was made.
 * @property {?string}                                            [vault_group]   The group lending the credential.
 * @property {?string[]}                                          [unset]         The setters its transport lacks.
 * @property {?number}                                            [last_ok_at]    Its last parsed reply.
 * @property {?string}                                            [last_error]    Its last error.
 * @property {?number}                                            [failing_since] When it started failing.
 * @property {?{new: number, backlog: number, in_flight: number}} queue           The calls queued and in flight.
 */

/**
 * The page's shared reads, each answer typed as its producer sends it.
 *
 * @typedef {Object} SharedReads
 * @property {import('./useIntelCommand').AnswerRead<LensesAnswer>}                          lenses     Every lens.
 * @property {import('./useIntelCommand').AnswerRead<WatchesAnswer>}                         watches    The caller's watches.
 * @property {import('./useIntelCommand').AnswerRead<FoldersAnswer>}                         folders    Every folder.
 * @property {import('./useIntelCommand').AnswerRead<import('../views/Review').LinksAnswer>} review     The match queue's first row.
 * @property {import('./useIntelCommand').AnswerRead<CollectionSlice>}                       collection The collection slice.
 * @property {import('./useIntelCommand').AnswerRead<SourcesSlice>}                          sources    The sources slice.
 * @property {import('./useIntelCommand').AnswerRead<BacklogSlice>}                          backlog    The backlog slice.
 * @property {import('./useIntelCommand').AnswerRead<ExtractionSlice>}                       extraction The extraction slice.
 */

/** @type {import('react').Context<?SharedReads>} */
export const PageReads = createContext( null );

/**
 * One shared read, under the page's scope for it.
 *
 * @param {string}  name    The read.
 * @param {boolean} [asked] Whether the page asks it now.
 * @return {Read} The read.
 */
function useShared( name, asked = true ) {
	const { command, args } = READS[ name ];
	return useIntelRead( `page:${ name }`, command, asked ? args : null );
}

/**
 * The page's shared reads, for `PageReads` to provide. The review queue is
 * read only while the page asks it, for a curator's count off the Review
 * view, one row of it, since the count is its `total` alone.
 *
 * @param {Object}  options
 * @param {boolean} options.review Whether the page reads the review queue.
 * @return {SharedReads} The reads.
 */
export function usePageReads( { review } ) {
	return /** @type {SharedReads} */ ( {
		lenses: useShared( 'lenses' ),
		watches: useShared( 'watches' ),
		folders: useShared( 'folders' ),
		review: useShared( 'review', review ),
		collection: useShared( 'collection' ),
		sources: useShared( 'sources' ),
		backlog: useShared( 'backlog' ),
		extraction: useShared( 'extraction' ),
	} );
}

/**
 * One of the page's shared reads.
 *
 * @template {keyof SharedReads} K
 * @param {K} name The read, a key of the page's shared reads.
 * @return {SharedReads[K]} The read the page provides.
 * @throws {Error} Outside a page, which provides its reads.
 */
export function usePageRead( name ) {
	const reads = useContext( PageReads );
	if ( ! reads ) {
		throw new Error(
			`usePageRead( ${ name } ): no page provides its reads`
		);
	}
	return reads[ name ];
}
