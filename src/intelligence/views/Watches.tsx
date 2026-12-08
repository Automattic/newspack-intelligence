import { useContext, useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	Button,
	CheckboxControl,
	ComboboxControl,
	DropdownMenu,
	RadioControl,
	TextControl,
} from '@wordpress/components';
import { moreHorizontal } from '@wordpress/icons';
import DataViewsList from '@newspack-nodes/shared/components/DataViewsList';
import Modal, { ModalHeader } from '@newspack-nodes/shared/components/Modal';
import useNarrow from '@newspack-nodes/shared/hooks/useNarrow';
import { primaryButtonClass } from '@newspack-nodes/shared/utils/buttonClass';
import { submitProps } from '@newspack-nodes/shared/utils/submitProps';
import {
	WATCH_READS,
	commandArgs,
	useIntelRead,
	refusalOfSend,
	useIntelWrite,
} from '../hooks/useIntelCommand';
import { useHeld } from '../hooks/useHeld';
import { usePageRead } from '../hooks/usePageRead';
import { useDeferredWrite } from '../hooks/useDeferredWrite';
import { useReturnFocus } from '../hooks/useReturnFocus';
import { AnswerBody, CanManage } from '../components/Answer';
import Unread from '@newspack-nodes/shared/components/Unread';
import EntityPicker from '../components/EntityPicker';
import PickerEscape from '@newspack-nodes/shared/components/PickerEscape';
import ItemRow, { ItemRows, isItem } from '../components/ItemRow';
import {
	arrayOf,
	both,
	isBoolean,
	isNumber,
	isString,
	oneOf,
	shaped,
} from '@newspack-nodes/runtime/guards';
import ListKeys, { LEAVES } from '../components/ListKeys';
import Refusal from '../components/Refusal';
import Section, {
	SectionHeader,
} from '@newspack-nodes/shared/components/Section';
import Invitation from '@newspack-nodes/shared/components/Invitation';
import UndoSnackbar from '../components/UndoSnackbar';
import { argsOf, isSend, itemKey } from '../components/format';
import type { MutableRefObject, ReactElement } from 'react';
import type { View } from '@wordpress/dataviews';
import type { DialogHandle } from '@newspack-nodes/shared/hooks/useDialog';
import type {
	Item,
	ItemRowProps,
	ItemsAnswer,
	SaveItem,
} from '../components/ItemRow';
import type { AnswerRead } from '../hooks/useIntelCommand';
import type { Watch, WatchTarget } from '../hooks/usePageRead';

/** The watch opened, null for none, and the page of its matches shown. */
type OpenedWatch = { key: string | null; page: number };

/** No watch open, its matches on their first page. */
export const CLOSED_WATCH: OpenedWatch = { key: null, page: 1 };

/** The matches one page reads, which `watch_matches` is asked for by name. */
const MATCH_PAGE = 50;

/** The three things a watch may follow, in the order the form offers them. */
const KINDS: Array< WatchTarget[ 'kind' ] > = [
	'lens',
	'entity',
	'collection',
];

/** Whether a radio's value is one of `KINDS`. */
const isKind = oneOf( ...KINDS );

/** The three ways a watch delivers its matches, in the order rows name them. */
const DELIVERIES: Array< keyof Deliveries > = [ 'inbox', 'digest', 'instant' ];

/** Each match row's focusable element inside the list layout. */
const MATCH_ROWS = '.dataviews-view-list__item';

/**
 * The watch form's draft: the key of the watch it edits, '' for a new one;
 * its name; the kind of target it follows and each kind's key, '' for the
 * kinds it does not; and its deliveries.
 */
export type WatchDraft = {
	/** The watch edited. */
	key: string;
	/** Its name. */
	name: string;
	/** What it follows. */
	kind: WatchTarget[ 'kind' ];
	/** The team view followed. */
	lens: string;
	/** The entity followed. */
	entity: string;
	/** The folder followed. */
	collection: string;
	/** Whether it lists new items here. */
	inbox: boolean;
	/** Whether it emails a daily digest. */
	digest: boolean;
	/** Whether it emails each new item. */
	instant: boolean;
};

type Match = Item & { matched_ts: number };

/**
 * A watch's unseen matches as `watch_matches` answers them
 * (`Graph_Watches::matches()`), each item as `search` answers it.
 */
type MatchesAnswer = Omit< ItemsAnswer, 'items' > & { items: Match[] };

/** Whether `save_watch` answered the event its save wrote. */
const isSaved = shaped< { event_id: string } >( { event_id: isString } );

const isMatchesAnswer = shaped< MatchesAnswer >( {
	items: arrayOf(
		both(
			isItem,
			shaped< { matched_ts: number } >( { matched_ts: isNumber } )
		)
	),
	total: isNumber,
	available: isBoolean,
} );

type Deliveries = Pick< Watch, 'inbox' | 'digest' | 'instant' >;

/** A listed watch, or one held while it saves, its new count unknown. */
type ShownWatch = Omit< Watch, 'unseen' > & { unseen: number | null };

/** What a column of the watches table draws a watch from. */
type WatchCell = { item: ShownWatch };

/**
 * What each target kind is called: as a watch follows it, and as the field
 * and the column naming the one it follows.
 *
 * @return The words, by kind.
 */
const kindWords = (): Record<
	string,
	{ watched: string; field: string }
> => ( {
	lens: {
		watched: __( 'A team view', 'newspack-intelligence' ),
		field: __( 'Team view', 'newspack-intelligence' ),
	},
	entity: {
		watched: __( 'A client or company', 'newspack-intelligence' ),
		field: __( 'Client or company', 'newspack-intelligence' ),
	},
	collection: {
		watched: __( 'A folder', 'newspack-intelligence' ),
		field: __( 'Folder', 'newspack-intelligence' ),
	},
} );

/**
 * What each delivery checkbox does, and how a row names it: first in a row,
 * then after another.
 *
 * @return The words, by delivery.
 */
const deliveryWords = (): Record<
	string,
	{ box: string; first: string; after: string }
> => ( {
	inbox: {
		box: __( 'List new items here', 'newspack-intelligence' ),
		first: __( 'Here', 'newspack-intelligence' ),
		after: __( 'here', 'newspack-intelligence' ),
	},
	digest: {
		box: __( 'Email me a daily digest', 'newspack-intelligence' ),
		first: __( 'Daily email', 'newspack-intelligence' ),
		after: __( 'daily email', 'newspack-intelligence' ),
	},
	instant: {
		box: __( 'Email me each new item', 'newspack-intelligence' ),
		first: __( 'Each new item', 'newspack-intelligence' ),
		after: __( 'each new item', 'newspack-intelligence' ),
	},
} );

/**
 * How a listed watch delivers, its deliveries in order: "Here, daily email".
 *
 * @param watch The listed watch.
 * @return The words.
 */
function deliveryText( watch: ShownWatch ): string {
	const words = deliveryWords();
	return DELIVERIES.filter( ( one ) => watch[ one ] )
		.map( ( one, at ) => words[ one ][ 0 === at ? 'first' : 'after' ] )
		.join( ', ' );
}

/**
 * What a listed watch's inbox holds: that it is off, its new count, or
 * nothing while a save of it awaits a read.
 *
 * @param watch The listed watch.
 * @return The words, or the count.
 */
function newText( watch: ShownWatch ): string | number | null {
	if ( ! watch.inbox ) {
		return __( 'Not listed here; email only', 'newspack-intelligence' );
	}
	return watch.unseen;
}

/**
 * A listed watch as the form's draft: its key, name and target kind, the
 * target's key under that kind and '' under the others, and its deliveries.
 *
 * @param watch A watch as `watches` answers it.
 * @return The draft.
 */
function watchDraft( watch: Omit< Watch, 'unseen' > ): WatchDraft {
	return {
		key: watch.watch_key,
		name: watch.name,
		kind: watch.target.kind,
		lens: targetKey( watch.target, 'lens' ),
		entity: targetKey( watch.target, 'entity' ),
		collection: targetKey( watch.target, 'collection' ),
		...deliveriesOf( watch ),
	};
}

/**
 * @param target A watch's target.
 * @param kind   A target kind.
 * @return The target's key when it is of that kind, else ''.
 */
const targetKey = (
	target: WatchTarget,
	kind: WatchTarget[ 'kind' ]
): string => ( kind === target.kind ? target.key : '' );

/**
 * @param watch A watch or a draft.
 * @return Its deliveries alone.
 */
const deliveriesOf = ( {
	inbox,
	digest,
	instant,
}: Deliveries ): Deliveries => ( {
	inbox,
	digest,
	instant,
} );

/**
 * The draft of a watch not yet saved, following `target`, delivering to the
 * page alone.
 *
 * @param target What it follows.
 * @param name   Its name.
 * @return The draft.
 */
export function newWatch( target: WatchTarget, name: string ): WatchDraft {
	return watchDraft( {
		watch_key: '',
		name,
		target,
		digest: false,
		instant: false,
		inbox: true,
	} );
}

/**
 * A draft as the watch it saves, shaped as `watches` answers one; its new
 * count is unknown until a read answers it.
 *
 * @param draft The form's draft.
 * @return The watch.
 */
const draftWatch = ( draft: WatchDraft ): ShownWatch => ( {
	watch_key: draft.key,
	name: draft.name,
	target: { kind: draft.kind, key: draft[ draft.kind ] },
	...deliveriesOf( draft ),
	unseen: null,
} );

/**
 * A draft as the options `save_watch` takes: its key when it edits one, its
 * name, the one target its kind names, and every delivery as true or false.
 *
 * @param draft The form's draft.
 * @return The options.
 */
const watchArgs = ( draft: WatchDraft ): Record< string, string > => ( {
	key: draft.key,
	name: draft.name,
	[ draft.kind ]: draft[ draft.kind ],
	digest: String( draft.digest ),
	instant: String( draft.instant ),
	inbox: String( draft.inbox ),
} );

/**
 * A listed watch's key, '' for one still saving.
 *
 * @param watch The watch.
 * @return Its key.
 */
const watchKey = ( watch: ShownWatch ): string => watch.watch_key;

/**
 * Whether a listed watch reflects a held one: the same watch, by the key a
 * save of one carries, any listed watch for a new one, holding the name,
 * target kind and deliveries the save sent. The target's key is not
 * compared, because the server stores an entity as its merge survivor; the
 * saved fields are, because the re-read a landed edit runs still answers
 * the watch as it was.
 *
 * @param listed The listed watch.
 * @param held   The watch held.
 * @return Whether the listed watch reflects it.
 */
const sameWatch = ( listed: ShownWatch, held: ShownWatch ): boolean =>
	( '' === held.watch_key || listed.watch_key === held.watch_key ) &&
	listed.name === held.name &&
	listed.target.kind === held.target.kind &&
	DELIVERIES.every( ( one ) => listed[ one ] === held[ one ] );

/**
 * Watches: under the shared header, whose end holds **New watch**, the
 * caller's own watches as a table, a list under 600 px, each with what it
 * follows, how it delivers and how many of its items are new; the one
 * opened, a section of the page with its new matches; the form saving a new watch or the
 * one opened; and the dialog stopping it, for every reader. A save shows its
 * watch and a stop takes it out from the moment each is sent, until a read
 * of `watches` reflects it; a refusal puts it back. A save says so once it
 * lands, naming the watch its reply echoes. The page holds the watch
 * opened, its page and the form's draft, so a team view's "Watch this" opens
 * the form here, and the view returns as it was left.
 *
 * @param props The watch opened, the form's draft and the rows' handlers.
 * @return The view.
 */
export default function Watches( {
	opened,
	onOpen,
	draft,
	onDraft,
	onOpenEntity,
	onSave,
	canTune,
}: {
	/** The watch opened and its page. */
	opened: OpenedWatch;
	/** Opens a watch, or a page of it. */
	onOpen: ( opened: OpenedWatch ) => void;
	/** The form's draft, or null when closed. */
	draft: WatchDraft | null;
	/** Replaces the draft; null closes the form. */
	onDraft: ( draft: WatchDraft | null ) => void;
	/** Opens an entity. */
	onOpenEntity: ( key: string ) => void;
	/** Saves an item; absent for a reader. */
	onSave?: SaveItem;
	/** Whether the reader holds tune, which offers each item's exclusion. */
	canTune?: boolean;
} ): ReactElement {
	const [ stopping, setStopping ] = useState< ShownWatch | null >( null );
	// The event the last landed save wrote, which its snackbar is keyed by.
	const [ saved, setSaved ] = useState< string | null >( null );
	const list: AnswerRead< { watches: ShownWatch[]; available: boolean } > =
		usePageRead( 'watches' );
	const watches = useHeld( list, 'watches', watchKey, sameWatch );
	const watchForm = useRef< DialogHandle >( null );
	const save = useIntelWrite( 'save_watch', {
		dirties: WATCH_READS,
		guard: isSaved,
		refresh: ( answer, tokens ) => {
			setSaved( answer.event_id );
			if ( isSend( tokens, sent ) ) {
				watchForm.current?.close();
			}
		},
		onRefused: watches.refused,
	} );
	const remove = useIntelWrite( 'remove_watch', {
		dirties: WATCH_READS,
		onRefused: watches.refused,
	} );
	const watch = watches.read.answer?.watches.find(
		( one ) => one.watch_key === opened.key
	);
	const startNew = () => onDraft( newWatch( { kind: 'lens', key: '' }, '' ) );
	// The tokens the open form's last save answered; a closed one forgets.
	const [ sent, setSent ] = useState< string[] | null >( null );
	useEffect( () => {
		if ( null === draft ) {
			setSent( null );
		}
	}, [ draft ] );
	const newWatchButton = useRef< HTMLButtonElement >( null );
	useReturnFocus( null !== draft, newWatchButton );

	return (
		<div className="newspack-intelligence__view">
			<SectionHeader
				title={ __( 'Watches', 'newspack-intelligence' ) }
				description={ __(
					'Clients, team views and folders you follow, with what is new in each.',
					'newspack-intelligence'
				) }
				actions={
					<button
						type="button"
						className="button"
						ref={ newWatchButton }
						onClick={ startNew }
					>
						{ __( 'New watch', 'newspack-intelligence' ) }
					</button>
				}
			/>
			<Refusal error={ remove.refusal } />
			<AnswerBody
				read={ watches.read }
				rows="watches"
				empty={
					<Invitation
						text={ __(
							'You are not watching anything yet. Watch a client, a team view or a folder to collect its new items here.',
							'newspack-intelligence'
						) }
						label={ __( 'New watch', 'newspack-intelligence' ) }
						onClick={ startNew }
					/>
				}
			>
				{ ( answer ) => (
					<WatchList
						watches={ answer.watches }
						opened={ opened.key }
						onOpen={ ( key ) => onOpen( { key, page: 1 } ) }
					/>
				) }
			</AnswerBody>
			{ watch && (
				<Opened
					key={ watch.watch_key }
					watch={ watch }
					page={ opened.page }
					onPage={ ( page ) =>
						onOpen( { key: watch.watch_key, page } )
					}
					onSeen={ list.refresh }
					onEdit={ () => onDraft( watchDraft( watch ) ) }
					onStop={ () => setStopping( watch ) }
					onOpenEntity={ onOpenEntity }
					onSave={ onSave }
					canTune={ canTune }
				/>
			) }
			{ draft && (
				<WatchForm
					draft={ draft }
					onDraft={ onDraft }
					refusal={ refusalOfSend( save, sent ) }
					onSave={ () => {
						watches.hold( draft.key, draftWatch( draft ), () => {
							const tokens = save.run( watchArgs( draft ) );
							setSent( tokens );
							return tokens;
						} );
					} }
					onCancel={ () => onDraft( null ) }
					handleRef={ watchForm }
				/>
			) }
			{ stopping && (
				<StopDialog
					name={ stopping.name }
					onStop={ () => {
						setStopping( null );
						onOpen( CLOSED_WATCH );
						watches.hold( stopping.watch_key, null, () =>
							remove.run( { key: stopping.watch_key } )
						);
					} }
					onClose={ () => setStopping( null ) }
				/>
			) }
			<UndoSnackbar
				latest={
					saved && ! save.refusal
						? {
								id: saved,
								message: sprintf(
									/* translators: %s: the watch's name. */
									__( '%s saved.', 'newspack-intelligence' ),
									argsOf( save.answeredArgs ).name
								),
						  }
						: null
				}
			/>
		</div>
	);
}

/**
 * The watches as a table naming what each watches, how it delivers and how
 * many items are new, or under 600 px as a list whose rows say how many and
 * open their watch when picked.
 *
 * @param props The watches, the one opened and how to open another.
 * @return The list.
 */
function WatchList( {
	watches,
	opened,
	onOpen,
}: {
	/** The watches, any still saving among them. */
	watches: ShownWatch[];
	/** The watch opened. */
	opened: string | null;
	/** Opens one. */
	onOpen: ( key: string ) => void;
} ): ReactElement {
	const narrow = useNarrow();
	const kinds = kindWords();
	const layout = narrow ? 'list' : 'table';
	const fields = narrow
		? []
		: [
				{
					id: 'watching',
					label: __( 'Watching', 'newspack-intelligence' ),
					render: ( { item }: WatchCell ) =>
						kinds[ item.target.kind ].field,
				},
				{
					id: 'delivery',
					label: __( 'Delivery', 'newspack-intelligence' ),
					render: ( { item }: WatchCell ) => deliveryText( item ),
				},
				{
					id: 'new',
					label: __( 'New', 'newspack-intelligence' ),
					render: ( { item }: WatchCell ) => (
						<span className="newspack-intelligence__count">
							{ newText( item ) }
						</span>
					),
				},
		  ].map( ( field ) => ( {
				...field,
				enableSorting: false,
				enableHiding: false,
		  } ) );
	const page = {
		page: 1,
		perPage: Math.max( watches.length, 1 ),
		fields: fields.map( ( field ) => field.id ),
	};
	const view: View = narrow
		? { type: 'list', ...page }
		: // Its columns stay put, so a header offers no menu.
		  { type: 'table', layout: { enableMoving: false }, ...page };
	return (
		<DataViewsList
			items={ watches }
			getItemId={ ( one ) => one.watch_key || `saving:${ one.name }` }
			view={ view }
			onChangeView={ () => {} }
			layout={ layout }
			empty={ null }
			paginationInfo={ { totalItems: watches.length, totalPages: 1 } }
			render={ narrow ? NarrowWatch : WatchName }
			rowProps={ { opened, onOpen } }
			label={ __( 'Name', 'newspack-intelligence' ) }
			fields={ fields }
			selection={ opened ? [ opened ] : [] }
			onChangeSelection={ ( [ key ] ) => key && onOpen( key ) }
		/>
	);
}

/**
 * A watch's name in its table row: the button opening it, or, while a save
 * of it awaits a read, its name as saving.
 *
 * @param props The watch, the one opened and how to open it.
 * @return The name.
 */
function WatchName( {
	item,
	opened,
	onOpen,
}: {
	/** The watch. */
	item: ShownWatch;
	/** The watch opened. */
	opened: string | null;
	/** Opens it. */
	onOpen: ( key: string ) => void;
} ): ReactElement {
	if ( ! item.watch_key ) {
		return (
			<>
				<span>{ item.name }</span>{ ' ' }
				<span className="newspack-nodes-status is-muted">
					{ __( 'Saving…', 'newspack-intelligence' ) }
				</span>
			</>
		);
	}
	return (
		<Button
			variant="link"
			aria-current={ opened === item.watch_key || undefined }
			onClick={ () => onOpen( item.watch_key ) }
		>
			{ item.name }
		</Button>
	);
}

/**
 * A watch in the narrow list: its name and how many of its items are new,
 * the row itself opening it.
 *
 * @param props The watch shown.
 * @return The row.
 */
function NarrowWatch( {
	item,
}: {
	/** The watch. */
	item: ShownWatch;
} ): ReactElement {
	const count = newText( item );
	return (
		<span className="newspack-intelligence__watch-row">
			<span>{ item.name }</span>
			<span className="newspack-intelligence__count">
				{ 'number' === typeof count
					? sprintf(
							/* translators: %d: the watch's new items. */
							__( '%d new', 'newspack-intelligence' ),
							count
					  )
					: count }
			</span>
		</span>
	);
}

/**
 * The watch opened: its new matches, newest first, a page at a time, each
 * with **Mark seen**, and **Mark %d as seen** over the page shown; **Edit**,
 * and "Stop watching…" under its ⋯ menu. A mark hides its rows at once and
 * sends after the undo window, which **Undo** or `z` cancels; once sent its
 * rows stay hidden until a read no longer lists them, a refusal puts them
 * back, and a mark that lands returns to the first page. `j` and `k` walk
 * the matches while the list has focus. A watch whose inbox is off says so.
 *
 * @param props The watch, its page and the matches' handlers.
 * @return The matches.
 */
function Opened( {
	watch,
	page,
	onPage,
	onSeen,
	onEdit,
	onStop,
	onOpenEntity,
	onSave,
	canTune,
}: {
	/** The listed watch opened. */
	watch: ShownWatch;
	/** The page of matches shown. */
	page: number;
	/** Shows another page. */
	onPage: ( page: number ) => void;
	/** Runs once a mark lands. */
	onSeen: () => void;
	/** Opens the form on it. */
	onEdit: () => void;
	/** Asks to stop watching it. */
	onStop: () => void;
	/** Opens an entity. */
	onOpenEntity: ( key: string ) => void;
	/** Saves an item; absent for a reader. */
	onSave?: SaveItem;
	/** Whether the reader holds tune, which offers each item's exclusion. */
	canTune?: boolean;
} ): ReactElement {
	const key = watch.watch_key;
	const offset = ( page - 1 ) * MATCH_PAGE;
	const read = useIntelRead(
		'watch:matches',
		'watch_matches',
		commandArgs( {
			key,
			limit: MATCH_PAGE,
			...( 0 < offset ? { offset } : {} ),
		} ),
		isMatchesAnswer
	);
	const matches = useHeld( read, 'items', itemKey );
	const markSeen = useIntelWrite( 'mark_seen', {
		dirties: WATCH_READS,
		refresh: () => {
			// A mark shortens the new list, so a later page would skip some.
			if ( 1 < page ) {
				onPage( 1 );
			}
			onSeen();
		},
		onRefused: matches.refused,
	} );
	const deferred = useDeferredWrite();
	// Each pending mark's key => the matches it marks.
	const marking = useRef( new Map< string, string[] >() );
	const hidden = new Set(
		[ ...deferred.hidden ].flatMap( ( id ) => marking.current.get( id ) )
	);
	const shown = ( matches.read.answer?.items ?? [] ).filter(
		( item ) => ! hidden.has( item.item_key )
	);
	const mark = ( items: Item[] ) => {
		const keys = items.map( itemKey );
		const id = `seen:${ keys.join( ' ' ) }`;
		marking.current.set( id, keys );
		deferred.defer(
			id,
			() => {
				const tokens = markSeen.run( { key, item: keys } );
				// The rows hold on one send, so its refusal puts them all back.
				keys.forEach( ( one ) =>
					matches.hold( one, null, () => tokens )
				);
			},
			sprintf(
				/* translators: %d: the matches marked seen. */
				_n(
					'Marked %d as seen.',
					'Marked %d as seen.',
					keys.length,
					'newspack-intelligence'
				),
				keys.length
			)
		);
	};
	const total = matches.read.answer?.total ?? 0;
	const heading = useRef< HTMLHeadingElement >( null );
	return (
		<Section
			ref={ heading }
			heading={ watch.name }
			actions={
				<>
					{ 0 < shown.length && (
						<button
							type="button"
							className="button"
							onClick={ () => mark( shown ) }
						>
							{ sprintf(
								/* translators: %d: the matches shown. */
								__(
									'Mark %d as seen',
									'newspack-intelligence'
								),
								shown.length
							) }
						</button>
					) }
					<button type="button" className="button" onClick={ onEdit }>
						{ __( 'Edit', 'newspack-intelligence' ) }
					</button>
					<DropdownMenu
						icon={ moreHorizontal }
						label={ sprintf(
							/* translators: %s: the watch's name. */
							__(
								'More actions for %s',
								'newspack-intelligence'
							),
							watch.name
						) }
						toggleProps={ { size: 'small' } }
						controls={ [
							{
								title: __(
									'Stop watching…',
									'newspack-intelligence'
								),
								onClick: onStop,
							},
						] }
					/>
				</>
			}
		>
			<Refusal error={ markSeen.refusal } />
			{ watch.inbox && 0 < total && (
				<p className="newspack-nodes-status is-muted">
					{ sprintf(
						/* translators: %d: the watch's new matches. */
						_n(
							'%d new item since you last marked them seen.',
							'%d new items since you last marked them seen.',
							total,
							'newspack-intelligence'
						),
						total
					) }
				</p>
			) }
			<AnswerBody
				read={ matches.read }
				rows="items"
				empty={
					watch.inbox
						? __(
								'Nothing new. Items appear here as they arrive.',
								'newspack-intelligence'
						  )
						: __(
								'Not listed here; email only',
								'newspack-intelligence'
						  )
				}
			>
				{ () => (
					<ListKeys
						rows={ MATCH_ROWS }
						onUndo={ deferred.undo }
						heading={ () => heading.current }
					>
						<ItemRows items={ shown } deferred={ deferred }>
							<DataViewsList
								items={ shown }
								getItemId={ itemKey }
								view={ {
									type: 'list',
									page,
									perPage: MATCH_PAGE,
								} }
								onChangeView={ ( next ) =>
									onPage( next.page ?? 1 )
								}
								empty={ __(
									'Nothing new. Items appear here as they arrive.',
									'newspack-intelligence'
								) }
								paginationInfo={ {
									totalItems: total,
									totalPages: Math.ceil( total / MATCH_PAGE ),
								} }
								render={ MatchRow }
								rowProps={ {
									onSeen: ( item: Match ) => mark( [ item ] ),
									onOpenEntity,
									onSave,
									canTune,
								} }
							/>
						</ItemRows>
					</ListKeys>
				) }
			</AnswerBody>
			<UndoSnackbar latest={ deferred.latest } onUndo={ deferred.undo } />
		</Section>
	);
}

/**
 * One match: its item row with **Mark seen**.
 *
 * @param props The match and the row's handlers.
 * @return The row.
 */
function MatchRow( {
	item,
	onSeen,
	onOpenEntity,
	onSave,
	canTune,
}: ItemRowProps & {
	/** The match. */
	item: Match;
	/** Marks it seen. */
	onSeen: ( item: Match ) => void;
} ): ReactElement {
	return (
		<ItemRow
			item={ item }
			onOpenEntity={ onOpenEntity }
			onSave={ onSave }
			canTune={ canTune }
		>
			<Button
				variant="secondary"
				size="small"
				{ ...LEAVES }
				onClick={ () => onSeen( item ) }
			>
				{ __( 'Mark seen', 'newspack-intelligence' ) }
			</Button>
		</ItemRow>
	);
}

/**
 * The form a watch is saved with, a new one or one being edited, in a
 * dialog whose Name takes focus as it opens: its name, the kind it follows
 * and that one target, picked by name
 * from the team views, the folders or the clients and companies `names`
 * offers, and its three deliveries. Cancel, and Escape in the target's
 * picker once its list is closed, close it through `handleRef`, as Watches
 * does once the save lands, each playing the dialog's exit.
 *
 * @param props The draft, the last refusal and the form's handlers.
 * @return The form.
 */
function WatchForm( {
	draft,
	onDraft,
	refusal,
	onSave,
	onCancel,
	handleRef,
}: {
	/** The draft shown. */
	draft: WatchDraft;
	/** Replaces the draft. */
	onDraft: ( draft: WatchDraft ) => void;
	/** The last save's refusal. */
	refusal: string | null;
	/** Sends the draft. */
	onSave: () => void;
	/** Closes the form unsent. */
	onCancel: () => void;
	/** Takes the dialog's animated close. */
	handleRef: MutableRefObject< DialogHandle | null >;
} ): ReactElement {
	const close = () => handleRef.current?.close();
	const kinds = kindWords();
	const deliveries = deliveryWords();
	const set =
		< F extends keyof WatchDraft >( name: F ) =>
		( value: WatchDraft[ F ] ) =>
			onDraft( { ...draft, [ name ]: value } );
	const title = draft.key
		? sprintf(
				/* translators: %s: the watch's name. */
				__( 'Edit %s', 'newspack-intelligence' ),
				draft.name
		  )
		: __( 'New watch', 'newspack-intelligence' );
	return (
		<Modal
			onClose={ onCancel }
			handleRef={ handleRef }
			initialFocus="field"
		>
			<ModalHeader
				title={ title }
				closeLabel={ __( 'Close', 'newspack-intelligence' ) }
			/>
			<form
				className="newspack-intelligence__edit"
				{ ...submitProps( onSave ) }
			>
				<TextControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					label={ __( 'Name', 'newspack-intelligence' ) }
					value={ draft.name }
					onChange={ set( 'name' ) }
				/>
				<RadioControl
					label={ __( 'Watching', 'newspack-intelligence' ) }
					selected={ draft.kind }
					options={ KINDS.map( ( kind ) => ( {
						label: kinds[ kind ].watched,
						value: kind,
					} ) ) }
					onChange={ ( value ) =>
						isKind( value ) && set( 'kind' )( value )
					}
				/>
				{ 'entity' === draft.kind ? (
					<EntityPicker
						label={ kinds.entity.field }
						value={ draft.entity }
						onChange={ set( 'entity' ) }
						onEscape={ close }
					/>
				) : (
					<TargetField
						key={ draft.kind }
						kind={ draft.kind }
						label={ kinds[ draft.kind ].field }
						value={ draft[ draft.kind ] }
						onChange={ set( draft.kind ) }
						onEscape={ close }
					/>
				) }
				<fieldset className="newspack-intelligence__choices">
					<legend>
						{ __( 'Delivery', 'newspack-intelligence' ) }
					</legend>
					{ DELIVERIES.map( ( one ) => (
						<CheckboxControl
							__nextHasNoMarginBottom
							key={ one }
							label={ deliveries[ one ].box }
							checked={ draft[ one ] }
							onChange={ set( one ) }
						/>
					) ) }
				</fieldset>
				<Refusal error={ refusal } />
				<div className="newspack-nodes-modal__actions">
					<button type="button" className="button" onClick={ close }>
						{ __( 'Cancel', 'newspack-intelligence' ) }
					</button>
					<button
						type="submit"
						className={ primaryButtonClass( false ) }
					>
						{ __( 'Save watch', 'newspack-intelligence' ) }
					</button>
				</div>
			</form>
		</Modal>
	);
}

/**
 * The team view or folder a watch follows, picked by name from the list
 * `lenses` or `collections` answers. A key the list leaves out, as an
 * edited watch's target, stands as itself. Escape while its list is closed
 * goes to `onEscape`.
 *
 * @param props The target's kind, the field's label, its value and handlers.
 * @return The field.
 */
function TargetField( {
	kind,
	label,
	value,
	onChange,
	onEscape,
}: {
	/** `lens` or `collection`. */
	kind: string;
	/** The field's label. */
	label: string;
	/** The target's key. */
	value: string;
	/** Takes the key picked. */
	onChange: ( key: string ) => void;
	/** Takes Escape while the list is closed. */
	onEscape: () => void;
} ): ReactElement {
	const operator = useContext( CanManage );
	const lens = 'lens' === kind;
	const lenses = usePageRead( 'lenses' );
	const folders = usePageRead( 'folders' );
	const listed = lens ? lenses : folders;
	const offered = lens
		? ( lenses.answer?.lenses ?? [] ).map( ( one ) => ( {
				value: one.lens_key,
				label: one.name,
		  } ) )
		: ( folders.answer?.collections ?? [] ).map( ( one ) => ( {
				value: one.collection_key,
				label: one.name,
		  } ) );
	const options = [
		...( value && ! offered.some( ( one ) => value === one.value )
			? [ { value, label: value } ]
			: [] ),
		...offered,
	];
	return (
		<>
			<PickerEscape onEscape={ onEscape }>
				<ComboboxControl
					__next40pxDefaultSize
					__nextHasNoMarginBottom
					label={ label }
					value={ value || null }
					options={ options }
					onChange={ ( key ) => onChange( key ?? '' ) }
				/>
			</PickerEscape>
			<Unread
				operator={ operator }
				error={ listed.error }
				refresh={ listed.refresh }
			/>
		</>
	);
}

/**
 * The dialog asking before a watch stops: what it costs, and **Stop
 * watching**, which alone sends, once the dialog's exit has played.
 *
 * @param props The watch's name and the dialog's two answers.
 * @return The dialog.
 */
function StopDialog( {
	name,
	onStop,
	onClose,
}: {
	/** The watch's name. */
	name: string;
	/** Stops it. */
	onStop: () => void;
	/** Closes the dialog unsent. */
	onClose: () => void;
} ): ReactElement {
	const handle = useRef< DialogHandle >( null );
	return (
		<Modal onClose={ onClose } handleRef={ handle }>
			<ModalHeader
				title={ sprintf(
					/* translators: %s: the watch's name. */
					__( 'Stop watching %s?', 'newspack-intelligence' ),
					name
				) }
				closeLabel={ __( 'Close', 'newspack-intelligence' ) }
				compact
			/>
			<p>
				{ __(
					'Its list of new items goes with it.',
					'newspack-intelligence'
				) }
			</p>
			<div className="newspack-nodes-modal__actions">
				<button
					type="button"
					className="button"
					onClick={ () => handle.current?.close() }
				>
					{ __( 'Cancel', 'newspack-intelligence' ) }
				</button>
				<button
					type="button"
					className={ primaryButtonClass( false, 'is-danger' ) }
					onClick={ () => handle.current?.closeWith( onStop ) }
				>
					{ __( 'Stop watching', 'newspack-intelligence' ) }
				</button>
			</div>
		</Modal>
	);
}
