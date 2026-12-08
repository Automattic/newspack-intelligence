/**
 * A profile's one `entity` read, which its header and its blocks share: the
 * profile reads it once and provides it, as the layout editor does for the
 * entity it previews. A block's read about the page's entity is owed while
 * the page names none.
 */

import { createContext, useContext } from '@wordpress/element';
import {
	arrayOf,
	isBoolean,
	isNumber,
	isString,
	nullable,
	shaped,
} from '@newspack-nodes/runtime/guards';
import { isDatedCitation } from '../components/ItemRow';
import { isChurnNoteRecord } from '../components/ChurnNote';
import type { AnswerRead } from '../hooks/useIntelCommand';
import type { DatedCitation } from '../components/ItemRow';
import type { ChurnNoteRecord } from '../components/ChurnNote';

/**
 * A client's status (`Graph_Query::status()`), over the readable items
 * naming it as a subject or a mention.
 */
type EntityStatus = {
	/** The earliest start of its open client roles, UTC seconds. */
	client_since: number;
	/** The items of each status kind whose kind claims it. */
	kinds: {
		churned: number;
		churn_signal: number;
		feature_request: number;
		complaint: number;
	};
	/** The newest naming it as their subject. */
	last_item_ts: number | null;
	/** Whether `churn_items` holds any. */
	churn_open: boolean;
	/** The newest churned items claiming it, newest first. */
	churn_items: DatedCitation[];
	/** Its churn-risk note, null for none. */
	churn_note: ChurnNoteRecord | null;
};

/** A role an entity holds or held, `to_ts` 0 while open. */
export type EntityRole = { role: string; from_ts: number; to_ts: number };

/**
 * What `entity` answers (`Graph_Query::entity()`): one entity as its merge
 * survivor, `status` a client's alone.
 */
export type EntityAnswer = {
	/** Its survivor's key. */
	entity_key: string;
	/** Its type. */
	type: string | null;
	/** Its name. */
	name: string | null;
	/** Its state. */
	state: string | null;
	/** The keys merged into it. */
	merged_from: string[];
	/** Every name it or they carry. */
	names: Array< { kind: string; value: string } >;
	/** Every identifier it or they carry. */
	identifiers: Array< { kind: string; value: string } >;
	/** Every role, by start. */
	roles: EntityRole[];
	/** The topics it is tagged with. */
	topics: Array< { topic_key: string; name: string | null } >;
	/** The items about it, and its proposed links. */
	counts: { items: number; proposed_links: number };
	/** The readable items its own site published. */
	published: { count: number };
	/** A client's status, else null. */
	status: EntityStatus | null;
	/** False when the graph would not open. */
	available: boolean;
};

const isPair = shaped< { kind: string; value: string } >( {
	kind: isString,
	value: isString,
} );

export const isEntityAnswer = shaped< EntityAnswer >( {
	entity_key: isString,
	type: nullable( isString ),
	name: nullable( isString ),
	state: nullable( isString ),
	merged_from: arrayOf( isString ),
	names: arrayOf( isPair ),
	identifiers: arrayOf( isPair ),
	roles: arrayOf(
		shaped< EntityRole >( {
			role: isString,
			from_ts: isNumber,
			to_ts: isNumber,
		} )
	),
	topics: arrayOf(
		shaped< EntityAnswer[ 'topics' ][ number ] >( {
			topic_key: isString,
			name: nullable( isString ),
		} )
	),
	counts: shaped< EntityAnswer[ 'counts' ] >( {
		items: isNumber,
		proposed_links: isNumber,
	} ),
	published: shaped< EntityAnswer[ 'published' ] >( { count: isNumber } ),
	status: nullable(
		shaped< EntityStatus >( {
			client_since: isNumber,
			kinds: shaped< EntityStatus[ 'kinds' ] >( {
				churned: isNumber,
				churn_signal: isNumber,
				feature_request: isNumber,
				complaint: isNumber,
			} ),
			last_item_ts: nullable( isNumber ),
			churn_open: isBoolean,
			churn_items: arrayOf( isDatedCitation ),
			churn_note: nullable( isChurnNoteRecord ),
		} )
	),
	available: isBoolean,
} );

export type RecordRead = AnswerRead< EntityAnswer >;

export const EntityRecord = createContext< RecordRead | null >( null );

/**
 * A read about the page's entity, owed while the page names none, as the
 * editor's preview does before one is picked, so it asks nothing and shows
 * its skeleton.
 *
 * @param key  The page's entity.
 * @param read The read, asked only for a key.
 * @return The read.
 */
export const aboutEntity = < Read extends { loading: boolean } >(
	key: string | null,
	read: Read
): Read => ( key ? read : { ...read, loading: true } );

/**
 * The record the profile provides.
 *
 * @return The read.
 * @throws {Error} Outside a profile, which provides its record.
 */
export function useEntityRecord(): RecordRead {
	const record = useContext( EntityRecord );
	if ( ! record ) {
		throw new Error( 'useEntityRecord: profile record missing' );
	}
	return record;
}
