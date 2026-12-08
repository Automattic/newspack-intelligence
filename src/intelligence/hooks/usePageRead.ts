/**
 * The reads the Intelligence page's views and blocks share, each read once
 * for the whole page and provided to everything beneath it, a view hidden
 * under a profile and the layout editor's preview among them: so the page
 * sends one read per verb and arguments, and every reader shows that one
 * live read, never an answer another read holds.
 */

import { createContext, useContext } from '@wordpress/element';
import { useIntelRead } from './useIntelCommand';
import {
	isBoolean,
	isNumber,
	isString,
	arrayOf,
	nullable,
	oneOf,
	optional,
	shaped,
} from '@newspack-nodes/runtime/guards';
import { isLinksAnswer } from '../views/Review';
import type { AnswerRead } from './useIntelCommand';
import type { Guard } from '@newspack-nodes/runtime/guards';
import type { LinksAnswer } from '../views/Review';

/**
 * One lens as `lenses` answers it (`Graph_Query::lenses()`), its filters the
 * whole `Graph_Query::unfiltered()` shape.
 */
export type Lens = {
	/** Its key. */
	lens_key: string;
	/** Its name. */
	name: string;
	/** What it is for. */
	description: string;
	/** Its filters. */
	filters: {
		kinds: string[];
		topics: string[];
		roles: string[];
		sources: string[];
		entity: string | null;
		days: number | null;
		tiers: string[];
		by: string | null;
		bucket: string | null;
	};
	/** The items it admits from the last seven UTC days. */
	week_items: number;
};

type LensesAnswer = { lenses: Lens[]; available: boolean };

/** One folder as `collections` lists it (`Graph_Query::collections()`). */
export type Folder = {
	/** Its key. */
	collection_key: string;
	/** Its name. */
	name: string;
	/** When it was made, UTC seconds. */
	created_ts: number;
	/** The items it holds a readable copy of. */
	items: number;
	/** The caller's latest save into it. */
	recent_ts: number | null;
};

type FoldersAnswer = { collections: Folder[]; available: boolean };

/**
 * A folder held from its create until a read lists it: its key null while
 * the create has not answered one, and no time it was made yet.
 */
export type HeldFolder = Omit< Folder, 'collection_key' | 'created_ts' > & {
	collection_key: string | null;
	created_ts: null;
};

/** A folder with its key: listed, or held once its create answered. */
export type KeyedFolder = ( Folder | HeldFolder ) & { collection_key: string };

/**
 * Whether a folder has its key yet.
 *
 * @param folder The folder.
 * @return Whether it is keyed.
 */
export const isKeyed = ( folder: Folder | HeldFolder ): folder is KeyedFolder =>
	Boolean( folder.collection_key );

/** The folders shown: each one `collections` lists, and each one held. */
export type ShownFolders = {
	collections: Array< Folder | HeldFolder >;
	available: boolean;
};

/**
 * An item a folder holds, as `collections <key>` lists it: its most
 * restricted copy the caller reads, with that copy's marks.
 */
export type SavedItem = {
	/** Its key. */
	item_key: string;
	/** The copy's URL. */
	url: string;
	/** The copy's title. */
	title: string;
	/** Who saved it. */
	actor: string;
	/** When, UTC seconds. */
	saved_ts: number;
	/** Where it was used, in mark order. */
	marks: Array< { mark: string; day: string } >;
};

/**
 * One folder's items as `collections <key>` answers them, its name and
 * creation null while the graph will not open.
 */
export type FolderAnswer = {
	collection_key: string;
	name: string | null;
	created_ts: number | null;
	items: SavedItem[];
	available: boolean;
};

export type WatchTarget = {
	kind: 'lens' | 'entity' | 'collection';
	key: string;
};

/**
 * One of the caller's watches as `watches` answers it
 * (`Graph_Watches::watches()`).
 */
export type Watch = {
	/** Its key. */
	watch_key: string;
	/** Its name. */
	name: string;
	/** The lens, entity or collection it follows. */
	target: WatchTarget;
	/** Whether it emails a daily digest. */
	digest: boolean;
	/** Whether it emails each new match. */
	instant: boolean;
	/** Whether it lists its unseen matches. */
	inbox: boolean;
	/** Its unseen matches. */
	unseen: number;
};

type WatchesAnswer = { watches: Watch[]; available: boolean };

/**
 * The `health collection` slice (`Intelligence_Health::collection()`): the
 * running topology's worker state, else `unconfigured` with the lists
 * file's path for a manager alone, else `inactive` with the topologies
 * offered.
 */
export type CollectionSlice =
	| {
			/** The worker's state. */
			state: string;
			/** The topology running Intelligence. */
			topology: string;
	  }
	| {
			state: 'unconfigured';
			/** Where the lists file belongs, for a manager alone. */
			file?: string;
	  }
	| {
			state: 'inactive';
			/** The compositions offered to activate. */
			topologies: string[];
	  };

/**
 * A source's row in the `health sources` slice: its snapshot's
 * `Source_Node::BLANK_STATUS` fields, each null where it published none,
 * or an idle row naming the credential it lacks, or `{ state: unknown }`.
 * Below manage, `credential` and `last_error` are left out.
 */
export type SourceRow = {
	/** The node's name. */
	name: string;
	/** Its `make_node` type. */
	class: string;
	/** Its tier. */
	tier: string;
	/** Its state. */
	state: string;
	/** Its last good fetch, UTC seconds. */
	last_ok_at?: number | null;
	/** Its last error. */
	last_error?: string | null;
	/** When it started failing. */
	failing_since?: number | null;
	/** The requests that failed. */
	failed?: number | null;
	/** The requests it made. */
	requests?: number | null;
	/** Why it cannot fetch. */
	reason?: string | null;
	/** The Vault entry it lacks. */
	credential?: { url: string; group: string } | null;
};

/** A client whose own feed has gone dead, as `health sources` names it. */
export type DeadClient = {
	/** The client's survivor. */
	entity_key: string;
	/** Its name, else its key. */
	name: string;
	/** The feed's domain. */
	domain: string;
	/** When the feed went dead, UTC seconds. */
	since: number;
};

export type SourcesSlice = {
	sources: SourceRow[];
	dead_clients: DeadClient[];
};

/** The `health backlog` slice (`Intelligence_Health::backlog()`). */
export type BacklogSlice = {
	/** Why items wait to resolve, '' for none. */
	reason: string;
	/** The entries the later queue holds. */
	held: number | null;
	/** When the hold began. */
	since: number | null;
	/** The Y-m-d days the queue dropped. */
	dropped: { first_day: string; last_day: string } | null;
};

/**
 * The `health extraction` slice: the extractor's snapshot, its
 * `Extractor_Node::BLANK_STATUS` fields, else `{ mode: unknown, last_mode? }`;
 * beside it the model calls queued. Below manage, `vault_group` and
 * `last_error` are left out.
 */
export type ExtractionSlice = {
	/** `call`, `heuristic` or `unknown`. */
	mode: string;
	/** How the newest extraction was made. */
	last_mode?: string;
	/** The group lending the credential. */
	vault_group?: string | null;
	/** The setters its transport lacks. */
	unset?: string[] | null;
	/** Its last parsed reply. */
	last_ok_at?: number | null;
	/** Its last error. */
	last_error?: string | null;
	/** When it started failing. */
	failing_since?: number | null;
	/** The calls queued and in flight. */
	queue: { new: number; backlog: number; in_flight: number } | null;
};

/** The page's shared reads, each answer typed as its producer sends it. */
export type SharedReads = {
	/** Every lens. */
	lenses: AnswerRead< LensesAnswer >;
	/** The caller's watches. */
	watches: AnswerRead< WatchesAnswer >;
	/** Every folder. */
	folders: AnswerRead< FoldersAnswer >;
	/** The match queue's first row. */
	review: AnswerRead< LinksAnswer >;
	/** The collection slice. */
	collection: AnswerRead< CollectionSlice >;
	/** The sources slice. */
	sources: AnswerRead< SourcesSlice >;
	/** The backlog slice. */
	backlog: AnswerRead< BacklogSlice >;
	/** The extraction slice. */
	extraction: AnswerRead< ExtractionSlice >;
};

export const PageReads = createContext< SharedReads | null >( null );

const isLens = shaped< Lens >( {
	lens_key: isString,
	name: isString,
	description: isString,
	filters: shaped< Lens[ 'filters' ] >( {
		kinds: arrayOf( isString ),
		topics: arrayOf( isString ),
		roles: arrayOf( isString ),
		sources: arrayOf( isString ),
		entity: nullable( isString ),
		days: nullable( isNumber ),
		tiers: arrayOf( isString ),
		by: nullable( isString ),
		bucket: nullable( isString ),
	} ),
	week_items: isNumber,
} );

const isLensesAnswer = shaped< LensesAnswer >( {
	lenses: arrayOf( isLens ),
	available: isBoolean,
} );

const isFolder = shaped< Folder >( {
	collection_key: isString,
	name: isString,
	created_ts: isNumber,
	items: isNumber,
	recent_ts: nullable( isNumber ),
} );

const isFoldersAnswer = shaped< FoldersAnswer >( {
	collections: arrayOf( isFolder ),
	available: isBoolean,
} );

const isSavedItem = shaped< SavedItem >( {
	item_key: isString,
	url: isString,
	title: isString,
	actor: isString,
	saved_ts: isNumber,
	marks: arrayOf(
		shaped< SavedItem[ 'marks' ][ number ] >( {
			mark: isString,
			day: isString,
		} )
	),
} );

export const isFolderAnswer = shaped< FolderAnswer >( {
	collection_key: isString,
	name: nullable( isString ),
	created_ts: nullable( isNumber ),
	items: arrayOf( isSavedItem ),
	available: isBoolean,
} );

const isWatch = shaped< Watch >( {
	watch_key: isString,
	name: isString,
	target: shaped< WatchTarget >( {
		kind: oneOf( 'lens', 'entity', 'collection' ),
		key: isString,
	} ),
	digest: isBoolean,
	instant: isBoolean,
	inbox: isBoolean,
	unseen: isNumber,
} );

const isWatchesAnswer = shaped< WatchesAnswer >( {
	watches: arrayOf( isWatch ),
	available: isBoolean,
} );

const isRunning = shaped< { state: string; topology: string } >( {
	state: isString,
	topology: isString,
} );

const isUnconfigured = shaped< { state: 'unconfigured'; file?: string } >( {
	state: oneOf( 'unconfigured' ),
	file: optional( isString ),
} );

const isInactive = shaped< { state: 'inactive'; topologies: string[] } >( {
	state: oneOf( 'inactive' ),
	topologies: arrayOf( isString ),
} );

const isCollectionSlice = ( value: unknown ): value is CollectionSlice =>
	isRunning( value ) || isUnconfigured( value ) || isInactive( value );

const isSourceRow = shaped< SourceRow >( {
	name: isString,
	class: isString,
	tier: isString,
	state: isString,
	last_ok_at: optional( nullable( isNumber ) ),
	last_error: optional( nullable( isString ) ),
	failing_since: optional( nullable( isNumber ) ),
	failed: optional( nullable( isNumber ) ),
	requests: optional( nullable( isNumber ) ),
	reason: optional( nullable( isString ) ),
	credential: optional(
		nullable(
			shaped< { url: string; group: string } >( {
				url: isString,
				group: isString,
			} )
		)
	),
} );

const isSourcesSlice = shaped< SourcesSlice >( {
	sources: arrayOf( isSourceRow ),
	dead_clients: arrayOf(
		shaped< DeadClient >( {
			entity_key: isString,
			name: isString,
			domain: isString,
			since: isNumber,
		} )
	),
} );

const isBacklogSlice = shaped< BacklogSlice >( {
	reason: isString,
	held: nullable( isNumber ),
	since: nullable( isNumber ),
	dropped: nullable(
		shaped< { first_day: string; last_day: string } >( {
			first_day: isString,
			last_day: isString,
		} )
	),
} );

const isExtractionSlice = shaped< ExtractionSlice >( {
	mode: isString,
	last_mode: optional( isString ),
	vault_group: optional( nullable( isString ) ),
	unset: optional( nullable( arrayOf( isString ) ) ),
	last_ok_at: optional( nullable( isNumber ) ),
	last_error: optional( nullable( isString ) ),
	failing_since: optional( nullable( isNumber ) ),
	queue: nullable(
		shaped< { new: number; backlog: number; in_flight: number } >( {
			new: isNumber,
			backlog: isNumber,
			in_flight: isNumber,
		} )
	),
} );

/**
 * One shared read, under the page's scope for it.
 *
 * @param name     The read.
 * @param command  Its command.
 * @param args     Its args.
 * @param isAnswer Whether a value is its answer.
 * @param asked    Whether the page asks it now.
 * @return The read.
 */
function useShared< A >(
	name: string,
	command: string,
	args: string[],
	isAnswer: Guard< A >,
	asked = true
): AnswerRead< A > {
	return useIntelRead(
		`page:${ name }`,
		command,
		asked ? args : null,
		isAnswer
	);
}

/**
 * The page's shared reads, for `PageReads` to provide. The review queue is
 * read only while the page asks it, for a curator's count off the Review
 * view, one row of it, since the count is its `total` alone.
 *
 * @param options Which optional reads the page asks.
 * @return The reads.
 */
export function usePageReads( {
	review,
}: {
	/** Whether the page reads the review queue. */
	review: boolean;
} ): SharedReads {
	return {
		lenses: useShared( 'lenses', 'lenses', [], isLensesAnswer ),
		watches: useShared( 'watches', 'watches', [], isWatchesAnswer ),
		folders: useShared( 'folders', 'collections', [], isFoldersAnswer ),
		review: useShared(
			'review',
			'review',
			[ 'links', '--limit=1' ],
			isLinksAnswer,
			review
		),
		collection: useShared(
			'collection',
			'health',
			[ 'collection' ],
			isCollectionSlice
		),
		sources: useShared(
			'sources',
			'health',
			[ 'sources' ],
			isSourcesSlice
		),
		backlog: useShared(
			'backlog',
			'health',
			[ 'backlog' ],
			isBacklogSlice
		),
		extraction: useShared(
			'extraction',
			'health',
			[ 'extraction' ],
			isExtractionSlice
		),
	};
}

/**
 * One of the page's shared reads.
 *
 * @param  name The read, a key of the page's shared reads.
 * @return The read the page provides.
 * @throws {Error} Outside a page, which provides its reads.
 */
export function usePageRead< K extends keyof SharedReads >(
	name: K
): SharedReads[ K ] {
	const reads = useContext( PageReads );
	if ( ! reads ) {
		throw new Error( `usePageRead: page reads for ${ name } missing` );
	}
	return reads[ name ];
}
