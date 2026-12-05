/**
 * The saved team view a block reads through, as `lenses` lists it, wherever
 * the block stands: on its own page, another view's, the Briefing, a profile
 * or the layout editor's preview, through the page's one `lenses` read.
 */

import { usePageRead } from '../hooks/usePageRead';
import type { Lens } from '../hooks/usePageRead';

/**
 * The saved view `key` names: undefined while `lenses` is owed, null for a
 * key it does not list or a read it refused, so the read through it answers
 * the server's own refusal.
 *
 * @param key The view's key, '' or null for none.
 * @return The view.
 */
export function useSavedLens( key: string | null ): Lens | null | undefined {
	const read = usePageRead( 'lenses' );
	if ( ! key ) {
		return null;
	}
	if ( read.error ) {
		return null;
	}
	const listed = read.answer?.lenses;
	return listed
		? listed.find( ( lens ) => key === lens.lens_key ) ?? null
		: undefined;
}
