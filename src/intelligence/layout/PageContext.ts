/**
 * What a block on a composed page reads besides its attributes: the page,
 * its subject, the reader's last look and the page's actions a block's rows
 * open. The page stands in the substrate's `ComposedPage`, read through
 * `usePage()`.
 */

import { usePage } from '@newspack-nodes/shared/composition/page';
import type { CompositionAnswer } from '@newspack-nodes/shared/composition/useComposition';
import type { HeldAsk } from '../components/AskBox';
import type { SaveItem } from '../components/ItemRow';

/** The page a block stands on, as the substrate's frame carries it. */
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
	/** The surface the page's commands are sent for. */
	group: string;
	/** Whether the reader may curate the layout. */
	canTune: boolean;
	/** Takes the default a curator's restore answers. */
	onRestored: ( layout: CompositionAnswer ) => void;
	/** Whether the reader may read why a layout was refused. */
	operator?: boolean;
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

/**
 * The page a block stands on.
 *
 * @return The page.
 */
export const useIntelPage = (): IntelPage => usePage() as IntelPage;

/**
 * The page's actions, each doing nothing where the page offers none.
 *
 * @return The actions.
 */
export function useIntelActions(): IntelActions {
	return { ...NO_ACTIONS, ...useIntelPage().actions };
}
