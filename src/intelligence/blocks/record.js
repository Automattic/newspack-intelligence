/**
 * A profile's one `entity` read, which its header and its blocks share: the
 * profile reads it once and provides it, as the layout editor does for the
 * entity it previews. A block's read about the page's entity is owed while
 * the page names none.
 */

import { createContext, useContext } from '@wordpress/element';

/**
 * A client's status (`Graph_Query::status()`), over the readable items
 * naming it as a subject or a mention.
 *
 * @typedef {Object} EntityStatus
 * @property {number}                                                                              client_since The earliest start of its open client roles, UTC seconds.
 * @property {{churned: number, churn_signal: number, feature_request: number, complaint: number}} kinds        The items of each status kind whose kind claims it.
 * @property {?number}                                                                             last_item_ts The newest naming it as their subject.
 * @property {boolean}                                                                             churn_open   Whether `churn_items` holds any.
 * @property {import('../components/ItemRow').DatedCitation[]}                                     churn_items  The newest churned items claiming it, newest first.
 * @property {?import('../components/ChurnNote').ChurnNoteRecord}                                  churn_note   Its churn-risk note, null for none.
 */

/**
 * A role an entity holds or held, `to_ts` 0 while open.
 *
 * @typedef {{role: string, from_ts: number, to_ts: number}} EntityRole
 */

/**
 * What `entity` answers (`Graph_Query::entity()`): one entity as its merge
 * survivor, `status` a client's alone.
 *
 * @typedef {Object} EntityAnswer
 * @property {string}                                    entity_key  Its survivor's key.
 * @property {?string}                                   type        Its type.
 * @property {?string}                                   name        Its name.
 * @property {?string}                                   state       Its state.
 * @property {string[]}                                  merged_from The keys merged into it.
 * @property {Array<{kind: string, value: string}>}      names       Every name it or they carry.
 * @property {Array<{kind: string, value: string}>}      identifiers Every identifier it or they carry.
 * @property {EntityRole[]}                              roles       Every role, by start.
 * @property {Array<{topic_key: string, name: ?string}>} topics      The topics it is tagged with.
 * @property {{items: number, proposed_links: number}}   counts      The items about it, and its proposed links.
 * @property {{count: number}}                           published   The readable items its own site published.
 * @property {?EntityStatus}                             status      A client's status, else null.
 * @property {boolean}                                   available   False when the graph would not open.
 */

/** @typedef {import('../hooks/useIntelCommand').AnswerRead<EntityAnswer>} RecordRead */

/** @type {import('react').Context<?RecordRead>} */
export const EntityRecord = createContext( null );

/**
 * A read about the page's entity, owed while the page names none, as the
 * editor's preview does before one is picked, so it asks nothing and shows
 * its skeleton.
 *
 * @template {{loading: boolean}} Read
 * @param {?string} key  The page's entity.
 * @param {Read}    read The read, asked only for a key.
 * @return {Read} The read.
 */
export const aboutEntity = ( key, read ) =>
	key ? read : { ...read, loading: true };

/**
 * The record the profile provides.
 *
 * @return {RecordRead} The read.
 * @throws {Error} Outside a profile, which provides its record.
 */
export function useEntityRecord() {
	const record = useContext( EntityRecord );
	if ( ! record ) {
		throw new Error( 'useEntityRecord(): no profile provides its record' );
	}
	return record;
}
