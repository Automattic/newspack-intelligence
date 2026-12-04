/**
 * The words the page shows for the keys it reads: the maps the server sends
 * in `vocabulary` (`screen_words()`), one per closed list, each value the
 * word a reader sees for its key, already translated and already naming the
 * operator where a word does. Every view reads a word through `word()`, so
 * no view spells one of its own.
 */

/**
 * A word map `screen_words()` sends, each key of one closed list worded.
 *
 * @typedef {'kindWords' | 'roleWords' | 'typeWords' | 'stateWords' | 'nameKindWords' | 'identifierWords' | 'predicateWords' | 'sourceWords' | 'signalWords' | 'healthWords' | 'tierWords' | 'spanWords' | 'axisWords' | 'linkRoleWords' | 'methodWords' | 'markWords'} WordMap
 */

/**
 * A list a lens filters by (`Graph_Query::LENS_LISTS`): the lens's field,
 * the option `search` takes, and its closed values, null when free.
 *
 * @typedef {{field: string, option: string, values: ?string[]}} LensList
 */

/**
 * The page's `vocabulary`: the ontology's closed lists, each lens list, and
 * every word map.
 *
 * @typedef {{[map in WordMap]: Object<string, string>} & {roles: string[], nameKinds: string[], identifierKinds: string[], itemKinds: string[], tiers: string[], trendAxes: string[], buckets: string[], lensLists: LensList[]}} Vocabulary
 */

/**
 * What the page's PHP localizes as `NewspackNodesData`, each flag '1' or ''.
 *
 * @typedef {Object} IntelData
 * @property {string}                                                                                      canTune      Whether the caller may curate.
 * @property {string}                                                                                      canManage    Whether the caller is an operator.
 * @property {string}                                                                                      userId       The reader's user id.
 * @property {Vocabulary}                                                                                  vocabulary   The closed lists and their words.
 * @property {Object<string, import('@newspack-nodes/shared/composition/page/ComposedLayout').PageLayout>} compositions Context => its layout, or its refusal.
 * @property {{label: string, placeholder: string, examples: string[]} | {error: string}}                  askDefaults  The ask block's defaults, or why they were refused.
 */

/** @typedef {Window & {NewspackNodesData?: IntelData}} IntelWindow */

/**
 * One of the vocabulary's word maps or lists, as the server sends it.
 *
 * @template {keyof Vocabulary} K
 * @param {K} map The map, such as `kindWords`.
 * @return {Vocabulary[K]} Each key's word, or the list.
 */
export function words( map ) {
	const shown = /** @type {IntelWindow} */ ( window ).NewspackNodesData
		.vocabulary[ map ];
	if ( ! shown ) {
		throw new Error( `no ${ map } in the vocabulary` );
	}
	return shown;
}

/**
 * The word for `key` in the vocabulary's `map`. A key the map does not word
 * throws, since the server words every value of each list it sends.
 *
 * @param {WordMap} map The map, such as `kindWords`.
 * @param {string}  key The stored key.
 * @return {string} The word.
 */
export function word( map, key ) {
	const shown = words( map );
	if ( ! Object.prototype.hasOwnProperty.call( shown, key ) ) {
		throw new Error( `no ${ map } word for "${ key }"` );
	}
	return shown[ key ];
}
