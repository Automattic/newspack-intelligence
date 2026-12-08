/**
 * What a block on a composed page reads besides its attributes: the page,
 * its subject, the reader's last look and the page's actions a block's rows
 * open. The page stands in the substrate's `ComposedPage`, read through
 * `usePage()`.
 */

import { usePage } from '@newspack-nodes/shared/composition/page';
import {
	isBoolean,
	isNumber,
	isRecord,
	isString,
	nullable,
	oneOf,
	optional,
	shaped,
} from '@newspack-nodes/runtime/guards';
import type { HeldAsk } from '../components/AskBox';
import type { SaveItem } from '../components/ItemRow';

/** The page a block stands on, beside the substrate frame's own fields. */
export type IntelPage = {
	/** The page. */
	page: 'briefing' | 'lens' | 'entity' | 'graph' | null;
	/** The team view it shows, on a team view's page. */
	lens_key: string | null;
	/** The entity it profiles, on a profile. */
	entity_key: string | null;
	/** The reader's last look, UTC seconds, on the Briefing. */
	since: number | null;
	/** Whether the browser keeps the last look; false hides what arrived since. */
	kept?: boolean;
	/** The page's actions; the editor's preview offers none. */
	actions?: Partial< IntelActions >;
};

/** What a block's rows open, and the ask the page holds. */
export type IntelActions = {
	/** Opens a profile. */
	onOpenEntity: ( key: string ) => void;
	/** Opens a team view, or the list for null. */
	onOpenLens: ( key: string | null ) => void;
	/** Opens a watch. */
	onOpenWatch: ( key: string ) => void;
	/** Opens the form for a new watch. */
	onNewWatch: () => void;
	/** Opens Search on filters, by name. */
	onSearchFor: ( filters: Record< string, string > ) => void;
	/** Opens Search. */
	onSearch: () => void;
	/** Saves an item; absent for a reader. */
	onSave?: SaveItem;
	/** Whether the reader may curate. */
	canTune: boolean;
	/** The ask the page holds. */
	asked: HeldAsk | null;
	/** Holds a new one. */
	onAsked: ( asked: HeldAsk | null ) => void;
};

/** Does nothing, as every action does where the page offers none. */
const nothing = () => {};

const NO_ACTIONS: IntelActions = {
	onOpenEntity: nothing,
	onOpenLens: nothing,
	onOpenWatch: nothing,
	onNewWatch: nothing,
	onSearchFor: nothing,
	onSearch: nothing,
	onSave: undefined,
	canTune: false,
	asked: null,
	onAsked: nothing,
};

/** Whether a page is one the Intelligence page frame built. */
const isIntelPage = shaped< IntelPage >( {
	page: nullable( oneOf( 'briefing', 'lens', 'entity', 'graph' ) ),
	lens_key: nullable( isString ),
	entity_key: nullable( isString ),
	since: nullable( isNumber ),
	kept: optional( isBoolean ),
	// The page builds its actions itself, so a record is the whole check.
	actions: optional( ( value ): value is Partial< IntelActions > =>
		isRecord( value )
	),
} );

/**
 * The page a block stands on.
 *
 * @return The page.
 */
export const useIntelPage = () => usePage( isIntelPage );

/**
 * The page's actions, each doing nothing where the page offers none.
 *
 * @return The actions.
 */
export function useIntelActions(): IntelActions {
	return { ...NO_ACTIONS, ...useIntelPage().actions };
}
