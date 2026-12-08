/**
 * The words the page shows for the keys it reads: the maps the server sends
 * in `vocabulary` (`screen_words()`), one per closed list, each value the
 * word a reader sees for its key, already translated and already naming the
 * operator where a word does. Every view reads a word through `word()`, so
 * no view spells one of its own.
 */

import type { PageLayout } from '@newspack-nodes/shared/composition/page/ComposedLayout';

/** A word map `screen_words()` sends, each key of one closed list worded. */
export type WordMap =
	| 'kindWords'
	| 'roleWords'
	| 'typeWords'
	| 'stateWords'
	| 'nameKindWords'
	| 'identifierWords'
	| 'predicateWords'
	| 'sourceWords'
	| 'signalWords'
	| 'healthWords'
	| 'tierWords'
	| 'spanWords'
	| 'axisWords'
	| 'linkRoleWords'
	| 'methodWords'
	| 'markWords';

/**
 * A list a lens filters by (`Graph_Query::LENS_LISTS`): the lens's field,
 * the option `search` takes, and its closed values, null when free.
 */
export type LensList = {
	field: 'kinds' | 'topics' | 'roles' | 'sources';
	option: string;
	values: string[] | null;
};

/**
 * The page's `vocabulary`: the ontology's closed lists, each lens list, and
 * every word map.
 */
export type Vocabulary = { [ map in WordMap ]: Record< string, string > } & {
	roles: string[];
	nameKinds: string[];
	identifierKinds: string[];
	itemKinds: string[];
	tiers: string[];
	trendAxes: string[];
	buckets: string[];
	lensLists: LensList[];
};

/** What the page's PHP localizes as `NewspackNodesData`, each flag '1' or ''. */
export type IntelData = {
	/** Whether the caller may curate. */
	canTune: string;
	/** Whether the caller is an operator. */
	canManage: string;
	/** The reader's user id. */
	userId: string;
	/** The closed lists and their words. */
	vocabulary: Vocabulary;
	/** Context => its layout, or its refusal. */
	compositions: Record< string, PageLayout >;
	/** The ask block's defaults, or why they were refused. */
	askDefaults:
		| { label: string; placeholder: string; examples: string[] }
		| { error: string };
};

type IntelWindow = Window & { NewspackNodesData?: IntelData };

/**
 * What the page's PHP localized.
 *
 * @return The page data.
 * @throws {Error} On a page that localized none.
 */
export function pageData(): IntelData {
	const data = ( window as IntelWindow ).NewspackNodesData;
	if ( ! data ) {
		throw new Error( 'pageData: NewspackNodesData missing' );
	}
	return data;
}

/**
 * One of the vocabulary's word maps or lists, as the server sends it.
 *
 * @param map The map, such as `kindWords`.
 * @return Each key's word, or the list.
 */
export function words< K extends keyof Vocabulary >( map: K ): Vocabulary[ K ] {
	const shown = pageData().vocabulary[ map ];
	if ( ! shown ) {
		throw new Error( `words: vocabulary ${ map } missing` );
	}
	return shown;
}

/**
 * The word for `key` in the vocabulary's `map`. A key the map does not word
 * throws, since the server words every value of each list it sends.
 *
 * @param map The map, such as `kindWords`.
 * @param key The stored key.
 * @return The word.
 */
export function word( map: WordMap, key: string ): string {
	const shown = words( map );
	if ( ! Object.prototype.hasOwnProperty.call( shown, key ) ) {
		throw new Error( `word: ${ map } word for "${ key }" missing` );
	}
	return shown[ key ];
}
