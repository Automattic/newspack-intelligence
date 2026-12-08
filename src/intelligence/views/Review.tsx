import {
	createInterpolateElement,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import { Icon, check, closeSmall } from '@wordpress/icons';
import DataViewsList from '@newspack-nodes/shared/components/DataViewsList';
import Modal, { ModalHeader } from '@newspack-nodes/shared/components/Modal';
import TabBar, {
	tabDomId,
	useTabPanelProps,
} from '@newspack-nodes/shared/tabs/TabBar';
import { primaryButtonClass } from '@newspack-nodes/shared/utils/buttonClass';
import {
	ENTITY_READS,
	JUDGED_READS,
	THEME_READS,
	useIntelRead,
	useIntelWrite,
} from '../hooks/useIntelCommand';
import { REVIEW_PAGE, useQueuePage } from './useQueuePage';
import { useDeferredWrite } from '../hooks/useDeferredWrite';
import { AnswerBody } from '../components/Answer';
import Cite, { EntityChip } from '../components/Cite';
import EntityPicker from '../components/EntityPicker';
import ListKeys, { LEAVES } from '../components/ListKeys';
import Refusal from '../components/Refusal';
import { SectionHeader } from '@newspack-nodes/shared/components/Section';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import UndoSnackbar from '../components/UndoSnackbar';
import {
	argsOf,
	entityKey,
	entityName,
	evidenceText,
	itemKey,
	pageFormat,
} from '../components/format';
import { word } from '../components/words';
import { messageOf } from '@newspack-nodes/runtime';
import {
	arrayOf,
	isBoolean,
	isNumber,
	isString,
	nullable,
	shaped,
} from '@newspack-nodes/runtime/guards';
import type {
	ComponentType,
	MutableRefObject,
	ReactElement,
	ReactNode,
} from 'react';
import type { DataViewsListProps } from '@newspack-nodes/shared/components/DataViewsList';
import type { DialogHandle } from '@newspack-nodes/shared/hooks/useDialog';
import type { AnswerRead } from '../hooks/useIntelCommand';

/** The queues' tab bar's scope on the page, apart from the page's own. */
const SCOPE = 'review';

/** How many placeholder rows stand in for a queue still owed. */
const SKELETON_ROWS = 5;

/** A row the review keys move between, by its attribute. */
const ROW = '[data-review-row]';

/**
 * One proposed link as `review links` answers it
 * (`Graph_Query::proposed_links()`).
 */
type ReviewLink = {
	/** The item. */
	item_key: string;
	/** The entity proposed. */
	entity_key: string;
	/** Its name, null for none. */
	name: string | null;
	/** Its type. */
	type: string | null;
	/** What it is to the item. */
	role: string;
	/** How it was found. */
	method: string;
	/** How sure the finding is, 0 to 1. */
	confidence: number;
	/** The sentence it quotes, '' for none. */
	evidence: string;
	/** The item's title. */
	title: string;
	/** The item's URL. */
	url: string;
	/** Every entity the item proposes. */
	item_links: number;
};

export type LinksAnswer = {
	links: ReviewLink[];
	total: number;
	next: string | null;
	available: boolean;
};

/** One item of the match queue, its links gathered (`byItem()`). */
type LinkItemRow = {
	item_key: string;
	url: string;
	title: string;
	links: ReviewLink[];
	more: number;
};

/**
 * One proposed entity as `review entities` answers it
 * (`Graph_Query::proposed_entities()`), with the items citing it.
 */
type ProposedEntity = {
	/** Its key. */
	entity_key: string;
	/** Its type. */
	type: string | null;
	/** Its name, null for none. */
	name: string | null;
	/** The items citing it. */
	items: Array< {
		item_key: string;
		url: string;
		title: string;
		evidence: string;
	} >;
};

type EntitiesAnswer = {
	entities: ProposedEntity[];
	total: number;
	next: string | null;
	available: boolean;
};

/**
 * Two themes worth merging, as `theme_suggestions` answers them, the one
 * with more stories first.
 */
type ThemeSuggestion = {
	/** The two themes. */
	themes: Array< { theme: string; stories: number } >;
	/** The words both names hold. */
	words: string[];
	/** The entities both themes' stories are about. */
	shared: number;
};

type SuggestionsAnswer = {
	suggestions: ThemeSuggestion[];
	total: number;
	available: boolean;
};

/** A row's judgment while the page holds it. */
const isReviewLink = shaped< ReviewLink >( {
	item_key: isString,
	entity_key: isString,
	name: nullable( isString ),
	type: nullable( isString ),
	role: isString,
	method: isString,
	confidence: isNumber,
	evidence: isString,
	title: isString,
	url: isString,
	item_links: isNumber,
} );

export const isLinksAnswer = shaped< LinksAnswer >( {
	links: arrayOf( isReviewLink ),
	total: isNumber,
	next: nullable( isString ),
	available: isBoolean,
} );

const isEntitiesAnswer = shaped< EntitiesAnswer >( {
	entities: arrayOf(
		shaped< ProposedEntity >( {
			entity_key: isString,
			type: nullable( isString ),
			name: nullable( isString ),
			items: arrayOf(
				shaped< ProposedEntity[ 'items' ][ number ] >( {
					item_key: isString,
					url: isString,
					title: isString,
					evidence: isString,
				} )
			),
		} )
	),
	total: isNumber,
	next: nullable( isString ),
	available: isBoolean,
} );

const isSuggestionsAnswer = shaped< SuggestionsAnswer >( {
	suggestions: arrayOf(
		shaped< ThemeSuggestion >( {
			themes: arrayOf(
				shaped< ThemeSuggestion[ 'themes' ][ number ] >( {
					theme: isString,
					stories: isNumber,
				} )
			),
			words: arrayOf( isString ),
			shared: isNumber,
		} )
	),
	total: isNumber,
	available: isBoolean,
} );

type Judged = {
	/** The row's queue. */
	queue: string;
	/** Its verdict in words, absent on a refused row the page had forgotten. */
	words?: string;
	/** What the row is called, absent as its words are. */
	label?: string;
} & (
	| { state: 'waiting' | 'sent' | 'landed' }
	| {
			state: 'refused';
			/** The refusal. */
			error: string;
	  }
);

/**
 * One row's write as a judgment sends it: the row's key, the send, and the
 * verdict it shows.
 */
type RowWrite = { key: string; run: () => string[]; verdict: string };

/** A DataViews action over a list's rows. */
type ListAction< R > = NonNullable<
	DataViewsListProps< R >[ 'actions' ]
>[ number ];

/** A link's two answers. */
type YesNo = { onYes: () => void; onNo: () => void };

/** A proposed entity's answers: Yes, No, and Same as… */
type EntityAnswers = YesNo & { onSame: () => void };

/** A pair of themes' answers: Keep either one, or Not the same. */
type ThemeAnswers = {
	onKeep: ( from: string, into: string ) => void;
	onApart: () => void;
};

/** The entity "Same as…" merges, and once sent, the entity it merges into. */
type Merging = {
	key: string;
	name: string;
	into: { key: string; name: string } | null;
	sent: boolean;
};

/** The merge owed its answer, and the row that takes its place. */
type Merge = Merging & {
	into: { key: string; name: string };
	after: string | null;
};

/** What the snackbar says of a landed merge. */
type Notice = { id: string; message: string };

/** The judgments a curator sends from Review. */
type LinkVerb = 'confirm_link' | 'reject_link';
type EntityVerb = 'accept_entity' | 'reject_entity';

/**
 * The review keys' legend, in words.
 *
 * @return The legend.
 */
const legendText = (): string =>
	__(
		'Keys: J and K to move, Y yes, N no, M same as…, Z undo.',
		'newspack-intelligence'
	);

/**
 * The empty queue's sentence, which every queue shares.
 *
 * @return The sentence.
 */
const emptyText = (): string =>
	__(
		'Nothing to review. New suggestions arrive as items are read.',
		'newspack-intelligence'
	);

/**
 * Why a link was proposed, in the words the page localizes: what the entity
 * is to the item, how it was found and how sure the finding was, an exact
 * match at full confidence, else the percentage.
 *
 * @param link The proposed link.
 * @return The sentence.
 */
function howFound( link: ReviewLink ): string {
	const percent = Math.round( Number( link.confidence ) * 100 );
	return sprintf(
		/* translators: 1: what the entity is to the item, 2: how it was found, 3: how sure, as "exact match" or "61% match". */
		__( '%1$s by %2$s, %3$s.', 'newspack-intelligence' ),
		word( 'linkRoleWords', link.role ),
		word( 'methodWords', link.method ),
		100 === percent
			? __( 'exact match', 'newspack-intelligence' )
			: sprintf(
					/* translators: %d: confidence, 0 to 99. */
					__( '%d%% match', 'newspack-intelligence' ),
					percent
			  )
	);
}

/**
 * A proposed link's key: its item and entity.
 *
 * @param link The link.
 * @return The key.
 */
const linkKey = ( link: { item_key: string; entity_key: string } ): string =>
	JSON.stringify( [ link.item_key, link.entity_key ] );

/**
 * Two themes' key, the same whichever is named first.
 *
 * @param themes The two themes.
 * @return The key.
 */
const themesKey = ( themes: string[] ): string =>
	JSON.stringify( [ ...themes ].sort() );

/**
 * A suggested pair of themes' key.
 *
 * @param pair The pair.
 * @return The key.
 */
const pairKey = ( pair: ThemeSuggestion ): string =>
	themesKey( pair.themes.map( ( side ) => side.theme ) );

/**
 * The key of the row each queue's write judged, read from the tokens its
 * refusal echoes; null for tokens naming none, as a Router's NOT_AVAILABLE.
 */
const JUDGED_BY: Record<
	string,
	( args: Record< string, string > ) => string | null
> = {
	links: ( { item, entity } ) =>
		item ? linkKey( { item_key: item, entity_key: entity } ) : null,
	entities: ( { key } ) => key ?? null,
	themes: ( { from, into, theme, other } ) => {
		if ( from ) {
			return themesKey( [ from, into ] );
		}
		return theme ? themesKey( [ theme, other ] ) : null;
	},
};

/**
 * Every item the match queue lists, in the order it answers them, counted
 * in one pass: each row the item's key, URL and title, its links, and
 * `more`, how many its `item_links` holds beyond those listed.
 *
 * @param listed The links the queue lists.
 * @return The rows.
 */
function byItem( listed: ReviewLink[] ): LinkItemRow[] {
	const rows = new Map< string, LinkItemRow >();
	for ( const link of listed ) {
		const row = rows.get( link.item_key ) ?? {
			item_key: link.item_key,
			url: link.url,
			title: link.title,
			links: [],
			more: link.item_links,
		};
		row.more -= 1;
		row.links.push( link );
		rows.set( link.item_key, row );
	}
	return [ ...rows.values() ];
}

/**
 * The key of the row that takes the place of those leaving: the first after
 * the last of them that stays, else the last that stays, else null.
 *
 * @param keys    The rows shown, by key, in order.
 * @param leaving The keys leaving.
 * @return The key in their place.
 */
function beside( keys: string[], leaving: Set< string > ): string | null {
	const last = keys.map( ( key ) => leaving.has( key ) ).lastIndexOf( true );
	const staying = ( key: string ) => ! leaving.has( key );
	return (
		keys.slice( last + 1 ).find( staying ) ??
		keys.filter( staying ).at( -1 ) ??
		null
	);
}

/** The keys each queue's answer lists, as its rows are keyed. */
const LISTED: {
	links: ( answer: LinksAnswer ) => string[];
	entities: ( answer: EntitiesAnswer ) => string[];
	themes: ( answer: SuggestionsAnswer ) => string[];
} = {
	links: ( answer ) => answer.links.map( linkKey ),
	entities: ( answer ) => answer.entities.map( entityKey ),
	themes: ( answer ) => answer.suggestions.map( pairKey ),
};

/**
 * Forgets each judged row of a queue whose write went once the keys its
 * queue still lists leave it out, so a row listed again later reads as owed
 * a judgment.
 *
 * @param queue  The queue, a key of `LISTED`.
 * @param listed The keys it lists, null before it answers.
 * @param forget Forgets the judgments `drops` names.
 */
function useForgotten(
	queue: string,
	listed: Set< string > | null,
	forget: ( drops: ( key: string, entry: Judged ) => boolean ) => void
): void {
	useEffect( () => {
		if ( listed ) {
			forget(
				( key, entry ) =>
					queue === entry.queue &&
					[ 'sent', 'landed' ].includes( entry.state ) &&
					! listed.has( key )
			);
		}
	}, [ queue, listed, forget ] );
}

/**
 * A judgment a row shows: its verdict in words and, while the undo window
 * holds its write as the latest, the Undo that takes it back.
 */
type Verdict = {
	words: string;
	undo: { message: string; onUndo: () => void } | null;
};

/** What every queue's row takes beside its item and its answers. */
type SharedRowProps = {
	/** Opens an entity. */
	onOpen: ( key: string ) => void;
	/** A row's judgment. */
	verdictOf: ( key: string ) => Verdict | null;
	/** A row's refusal. */
	refusalOf: ( key: string ) => string | null;
};

/** What a queue's row takes beside its item: `A`, what `J` is answered by. */
type QueueRowProps< J, A > = SharedRowProps & {
	/** A row's answers, or none: false for a reader. */
	judgeOf: false | ( ( row: J ) => A );
};

/**
 * One queue Review lists: its read, its rows, and how a curator judges them,
 * `J` what its Row asks answers for, a row or one link of it, and `A` those
 * answers by name.
 */
type ReviewQueue< R, J, A > = {
	/** The queue. */
	id: string;
	/** Its tab's words. */
	name: string;
	/** The rows the whole queue holds, while answered. */
	count: number | null;
	/**
	 * Its read, its rows in place, a paged queue's naming the cursor after
	 * its page.
	 */
	read: AnswerRead< { next?: string | null } & Record< string, unknown > >;
	/** Whether it is read a page at a time. */
	paged: boolean;
	/** The answer's row list. */
	rows: string;
	/** Its rows. */
	items: R[];
	/** A row's key. */
	getItemId: ( row: R ) => string;
	/** Draws a row. */
	Row: ComponentType< { item: R } & QueueRowProps< J, A > >;
	/** Names a row's checkbox. */
	selectLabel?: ( row: R ) => string;
	/** A row's answers by name, as its Row takes them; false for a reader. */
	judgeOf: QueueRowProps< J, A >[ 'judgeOf' ];
	/** Its bulk judgments. */
	actions: Array< ListAction< R > >;
};

/** Any of Review's three queues, each with its own row types. */
type AnyQueue =
	| DrawnQueue< LinkItemRow, ReviewLink, YesNo >
	| DrawnQueue< ProposedEntity, ProposedEntity, EntityAnswers >
	| DrawnQueue< ThemeSuggestion, ThemeSuggestion, ThemeAnswers >;

/**
 * A review row's frame, keyed for focus: while its judgment is owed, a row
 * the review keys move to; once judged, greyed, out of the keys' reach and
 * showing its verdict and, while it can still be undone, Undo, until a read
 * no longer lists it.
 *
 * @param props The row's class, key, judgment and content.
 * @return The row.
 */
function ReviewRow( {
	className,
	rowKey,
	verdict,
	children,
}: {
	/** The row's class. */
	className: string;
	/** The row's key. */
	rowKey: string;
	/** Its judgment, or null. */
	verdict: Verdict | null;
	/** Its content. */
	children: ReactNode;
} ): ReactElement {
	return (
		<div
			className={
				verdict
					? `${ className } newspack-nodes-status is-muted`
					: className
			}
			{ ...( verdict ? {} : { tabIndex: -1, 'data-review-row': '' } ) }
			data-review-key={ rowKey }
		>
			{ children }
			{ verdict && (
				<p>
					{ verdict.words }{ ' ' }
					{ verdict.undo && (
						<button
							type="button"
							className="button button-small"
							aria-label={ sprintf(
								/* translators: %s: the judgment, as its snackbar says it. */
								__( 'Undo: %s', 'newspack-intelligence' ),
								verdict.undo.message
							) }
							onClick={ verdict.undo.onUndo }
						>
							{ __( 'Undo', 'newspack-intelligence' ) }
						</button>
					) }
				</p>
			) }
		</div>
	);
}

/**
 * One queue's list as a group named for its queue and, while the keys are
 * on, described by the legend naming them.
 *
 * @param props The queue's name, its legend and its list.
 * @return The group.
 */
function ReviewList( {
	label,
	describedBy,
	children,
}: {
	/** The queue's name. */
	label: string;
	/** The legend's id, while the keys are on. */
	describedBy?: string;
	/** Its list. */
	children: ReactNode;
} ): ReactElement {
	return (
		// eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the review keys move between its rows.
		<div
			role="group"
			className="newspack-intelligence__review-list"
			tabIndex={ 0 }
			aria-label={ label }
			aria-describedby={ describedBy }
		>
			{ children }
		</div>
	);
}

/**
 * The sentence a proposal was found in, as plain text quoted, the entity's
 * name marked; nothing for evidence `evidenceText()` answers null for.
 *
 * @param props The evidence, the name it spells and its item's title.
 * @return The quote.
 */
function Evidence( {
	text,
	name,
	title,
}: {
	/** The evidence. */
	text: string;
	/** The entity's name. */
	name: string;
	/** The item's title, shown above it. */
	title: string;
} ): ReactElement | null {
	const quoted = evidenceText( text, name, title );
	return quoted ? (
		<p className="newspack-intelligence__evidence">
			<q>
				{ quoted.before }
				{ quoted.name && <mark>{ quoted.name }</mark> }
				{ quoted.after }
			</q>
		</p>
	) : null;
}

/**
 * A curator's answer to one row: a check that affirms and a cross that
 * rejects, joined in one pill, each named for a screen reader by what it
 * does to the entity and pressed by its key, after any control `children`
 * add.
 *
 * @param props The entity's name, the two answers and controls before them.
 * @return The answers.
 */
function Answers( {
	label,
	yesLabel,
	onYes,
	onNo,
	children,
}: {
	/** The entity's name. */
	label: string;
	/** What the check does, for a screen reader. */
	yesLabel: string;
	/** Affirms. */
	onYes: () => void;
	/** Rejects. */
	onNo: () => void;
	/** Controls ahead of the two. */
	children?: ReactNode;
} ): ReactElement {
	return (
		<div className="newspack-intelligence__judgments">
			{ children }
			<span className="newspack-intelligence__judgment">
				<button
					type="button"
					className="button button-small"
					aria-keyshortcuts="y"
					aria-label={ yesLabel }
					{ ...LEAVES }
					onClick={ onYes }
				>
					<Icon icon={ check } size={ 18 } />
				</button>
				<button
					type="button"
					className="button button-small"
					aria-keyshortcuts="n"
					aria-label={ sprintf(
						/* translators: %s: the entity's name. */
						__( 'Reject %s', 'newspack-intelligence' ),
						label
					) }
					{ ...LEAVES }
					onClick={ onNo }
				>
					<Icon icon={ closeSmall } size={ 18 } />
				</button>
			</span>
		</div>
	);
}

/**
 * One proposed link as a review row: whether the item is about the entity,
 * why it was proposed in muted text, the sentence it was found in, a
 * curator's answers until it is judged, then its verdict, and a refusal of
 * the last answer under them.
 *
 * @param props The link, its answers, its judgment and its last refusal.
 * @return The row.
 */
function LinkRow( {
	link,
	onOpen,
	judge,
	verdict,
	refusal,
}: {
	/** The link. */
	link: ReviewLink;
	/** Opens the entity. */
	onOpen: ( key: string ) => void;
	/** A curator's answers, or none. */
	judge: YesNo | null | false;
	/** Its judgment, or null. */
	verdict: Verdict | null;
	/** The refusal of its last answer. */
	refusal: string | null;
} ): ReactElement {
	const label = entityName( link );
	return (
		<ReviewRow
			className="newspack-intelligence__proposal"
			rowKey={ linkKey( link ) }
			verdict={ verdict }
		>
			<p>
				{ createInterpolateElement(
					/* translators: <entity /> is the entity's name. */
					__( 'Is this about <entity />?', 'newspack-intelligence' ),
					{
						entity: (
							<EntityChip
								entityKey={ link.entity_key }
								name={ link.name }
								onOpen={ onOpen }
							/>
						),
					}
				) }
			</p>
			<p className="newspack-nodes-status is-muted">
				{ howFound( link ) }
			</p>
			<Evidence
				text={ link.evidence }
				name={ label }
				title={ link.title }
			/>
			{ judge && ! verdict && (
				<Answers
					label={ label }
					yesLabel={ sprintf(
						/* translators: %s: the entity's name. */
						__( 'Confirm %s', 'newspack-intelligence' ),
						label
					) }
					onYes={ judge.onYes }
					onNo={ judge.onNo }
				/>
			) }
			<Refusal error={ refusal } />
		</ReviewRow>
	);
}

/**
 * One item of the match queue: its title, citing it, then a review row for
 * each entity proposed for it, and in muted text how many more wait beyond
 * them.
 *
 * @param props The item and what each of its rows answers.
 * @return The item.
 */
function LinkItem( {
	item,
	onOpen,
	judgeOf,
	verdictOf,
	refusalOf,
}: QueueRowProps< ReviewLink, YesNo > & {
	/** The item, holding its `links`. */
	item: LinkItemRow;
} ): ReactElement {
	return (
		<div className="newspack-intelligence__item">
			<div className="newspack-intelligence__item-head">
				<strong>
					<Cite url={ item.url } title={ item.title } />
				</strong>
			</div>
			{ item.links.map( ( link ) => (
				<LinkRow
					key={ link.entity_key }
					link={ link }
					onOpen={ onOpen }
					judge={ judgeOf && judgeOf( link ) }
					verdict={ verdictOf( linkKey( link ) ) }
					refusal={ refusalOf( linkKey( link ) ) }
				/>
			) ) }
			{ 0 !== item.more && (
				<p className="newspack-nodes-status is-muted">
					{ sprintf(
						/* translators: %d: how many more matches the item holds than the queue shows. */
						_n(
							'%d more match waits beyond these.',
							'%d more matches wait beyond these.',
							item.more,
							'newspack-intelligence'
						),
						item.more
					) }
				</p>
			) }
		</div>
	);
}

/**
 * One proposed entity as a review row: its name and type, the items citing
 * it with the sentence each was found in, and a curator's answers, Same
 * as… among them, until it is judged, then its verdict.
 *
 * @param props The entity and what its row answers.
 * @return The row.
 */
function EntityRow( {
	item: entity,
	onOpen,
	judgeOf,
	verdictOf,
	refusalOf,
}: QueueRowProps< ProposedEntity, EntityAnswers > & {
	/** The entity. */
	item: ProposedEntity;
} ): ReactElement {
	const key = entity.entity_key;
	const label = entity.name || key;
	const verdict = verdictOf( key );
	const judge = ! verdict && judgeOf && judgeOf( entity );
	return (
		<ReviewRow
			className="newspack-intelligence__item"
			rowKey={ key }
			verdict={ verdict }
		>
			<p>
				{ createInterpolateElement(
					entity.type
						? sprintf(
								/* translators: <entity /> is the entity's name; %s: its type. */
								__(
									'New name: <entity />, a %s',
									'newspack-intelligence'
								),
								word( 'typeWords', entity.type )
						  )
						: __( 'New name: <entity />', 'newspack-intelligence' ),
					{
						entity: (
							<EntityChip
								entityKey={ key }
								name={ entity.name }
								onOpen={ onOpen }
							/>
						),
					}
				) }
			</p>
			<ul className="newspack-intelligence__facts">
				{ entity.items.map( ( item ) => (
					<li key={ item.item_key }>
						<Cite url={ item.url } title={ item.title } />
						<Evidence
							text={ item.evidence }
							name={ label }
							title={ item.title }
						/>
					</li>
				) ) }
			</ul>
			{ judge && (
				<Answers
					label={ label }
					yesLabel={ sprintf(
						/* translators: %s: the entity's name. */
						__( 'Accept %s', 'newspack-intelligence' ),
						label
					) }
					onYes={ judge.onYes }
					onNo={ judge.onNo }
				>
					<button
						type="button"
						className="button"
						aria-keyshortcuts="m"
						aria-label={ sprintf(
							/* translators: %s: the entity's name. */
							__( '%s is the same as…', 'newspack-intelligence' ),
							label
						) }
						onClick={ judge.onSame }
					>
						{ __( 'Same as…', 'newspack-intelligence' ) }
					</button>
				</Answers>
			) }
			<Refusal error={ refusalOf( key ) } />
		</ReviewRow>
	);
}

/**
 * A theme's story count in words.
 *
 * @param side One theme of a pair.
 * @return The count.
 */
const storiesOf = ( side: { stories: number } ): string =>
	sprintf(
		/* translators: %d: how many stories carry the theme. */
		_n( '%d story', '%d stories', side.stories, 'newspack-intelligence' ),
		side.stories
	);

/**
 * One suggested pair of themes as a review row: both themes on one line,
 * then each one's stories, how many entities their stories share and the
 * words both names hold, and for a curator Keep for either theme, which
 * merges the other into it, and Not the same, until it is judged, then its
 * verdict.
 *
 * @param props The pair and what its row answers.
 * @return The row.
 */
function ThemePair( {
	item: pair,
	judgeOf,
	verdictOf,
	refusalOf,
}: QueueRowProps< ThemeSuggestion, ThemeAnswers > & {
	/** The pair, as `theme_suggestions` answers it. */
	item: ThemeSuggestion;
} ): ReactElement {
	const [ first, second ] = pair.themes;
	const verdict = verdictOf( pairKey( pair ) );
	const judge = ! verdict && judgeOf && judgeOf( pair );
	const words = pageFormat( Intl.ListFormat, {
		type: 'conjunction',
	} ).format(
		pair.words.map( ( one ) =>
			/* translators: %s: a word both themes' names hold, quoted. */
			sprintf( __( '"%s"', 'newspack-intelligence' ), one )
		)
	);
	return (
		<ReviewRow
			className="newspack-intelligence__item"
			rowKey={ pairKey( pair ) }
			verdict={ verdict }
		>
			<p className="newspack-intelligence__pair">
				<strong>{ first.theme }</strong> ↔{ ' ' }
				<strong>{ second.theme }</strong>
			</p>
			<p className="newspack-nodes-status is-muted">
				{ sprintf(
					/* translators: 1: the first theme's stories, 2: the second theme's stories, 3: the entities their stories share, 4: the words their names share, quoted and listed. */
					__(
						'%1$s and %2$s; %3$s in common; both say %4$s',
						'newspack-intelligence'
					),
					storiesOf( first ),
					storiesOf( second ),
					sprintf(
						/* translators: %d: how many entities both themes' stories are about. */
						_n(
							'%d entity',
							'%d entities',
							pair.shared,
							'newspack-intelligence'
						),
						pair.shared
					),
					words
				) }
			</p>
			{ judge && (
				<div className="newspack-intelligence__judgments">
					{ [
						[ second, first ],
						[ first, second ],
					].map( ( [ from, into ] ) => (
						<button
							key={ into.theme }
							type="button"
							className="button"
							{ ...LEAVES }
							onClick={ () =>
								judge.onKeep( from.theme, into.theme )
							}
						>
							{ sprintf(
								/* translators: %s: the theme kept, the other merging into it. */
								__( 'Keep "%s"', 'newspack-intelligence' ),
								into.theme
							) }
						</button>
					) ) }
					<button
						type="button"
						className="button"
						{ ...LEAVES }
						onClick={ judge.onApart }
					>
						{ __( 'Not the same', 'newspack-intelligence' ) }
					</button>
				</div>
			) }
			<Refusal error={ refusalOf( pairKey( pair ) ) } />
		</ReviewRow>
	);
}

/**
 * The merge "Same as…" confirms: an `EntityPicker` offering every entity
 * but the one merging, the consequence, and Merge and Cancel. Merge waits
 * for an offered entity picked and for the last send's answer; a refusal
 * shows here. The field takes focus as the dialog opens. Cancel, and Escape
 * in the picker once its list is closed, close it through `handleRef`, as
 * Review does once the merge lands, each playing the dialog's exit.
 *
 * @param props The merging entity, the merge's state and the dialog's
 *              handlers.
 * @return The dialog.
 */
function MergeDialog( {
	name,
	from,
	pending,
	refusal,
	onMerge,
	onClose,
	handleRef,
}: {
	/** The merging entity's name. */
	name: string;
	/** Its key. */
	from: string;
	/** Whether a merge is owed its answer. */
	pending: boolean;
	/** The refusal of the merge sent. */
	refusal: string | null;
	/** Sends the merge. */
	onMerge: ( into: { key: string; name: string } ) => void;
	/** Closes the dialog. */
	onClose: () => void;
	/** Takes the dialog's animated close. */
	handleRef: MutableRefObject< DialogHandle | null >;
} ): ReactElement {
	const close = () => handleRef.current?.close();
	const [ into, setInto ] = useState< {
		key: string;
		name: string | null;
	} >( { key: '', name: null } );
	const ready = Boolean( into.name ) && ! pending;

	return (
		<Modal onClose={ onClose } handleRef={ handleRef } initialFocus="field">
			<ModalHeader
				title={ sprintf(
					/* translators: %s: the entity's name. */
					__( 'Merge %s into…', 'newspack-intelligence' ),
					name
				) }
				closeLabel={ __( 'Close', 'newspack-intelligence' ) }
				compact
			/>
			<EntityPicker
				label={ __( 'Merge into', 'newspack-intelligence' ) }
				value={ into.key }
				exclude={ from }
				onChange={ ( key, picked ) => setInto( { key, name: picked } ) }
				onEscape={ close }
			/>
			<p>
				{ __(
					'Its names and items move to the record you pick. This cannot be undone.',
					'newspack-intelligence'
				) }
			</p>
			<Refusal error={ refusal } />
			<div className="newspack-nodes-modal__actions">
				<button type="button" className="button" onClick={ close }>
					{ __( 'Cancel', 'newspack-intelligence' ) }
				</button>
				<button
					type="button"
					className={ primaryButtonClass( ! ready ) }
					disabled={ ! ready }
					onClick={ () => {
						if ( ! into.name ) {
							throw new Error( 'Review: merge target missing' );
						}
						onMerge( { key: into.key, name: into.name } );
					} }
				>
					{ __( 'Merge', 'newspack-intelligence' ) }
				</button>
			</div>
		</Modal>
	);
}

/**
 * What a queue's list shares with every queue's: its paging, its selection,
 * its row props and what DataViews takes past them, none of it a row.
 */
type SharedListProps = Omit<
	DataViewsListProps,
	| 'items'
	| 'getItemId'
	| 'render'
	| 'rowProps'
	| 'actions'
	| 'selectLabel'
	| 'fields'
> &
	Record< string, unknown >;

/** A queue with its rows' keys and its list. */
type DrawnQueue< R, J, A > = ReviewQueue< R, J, A > & {
	keys: () => string[];
	list: ( shared: SharedListProps, rows: SharedRowProps ) => ReactElement;
};

/**
 * A queue with its rows' keys and its list drawn from it while its row
 * type is known, so neither loses it once Review holds its queues together.
 *
 * @param queue The queue.
 * @return The queue, drawn.
 */
const drawn = < R, J, A >(
	queue: ReviewQueue< R, J, A >
): DrawnQueue< R, J, A > => ( {
	...queue,
	keys: () => queue.items.map( queue.getItemId ),
	list: ( shared, rows ) => (
		<DataViewsList
			key={ queue.id }
			items={ queue.items }
			getItemId={ queue.getItemId }
			render={ queue.Row }
			actions={ queue.actions }
			{ ...shared }
			rowProps={ { ...rows, judgeOf: queue.judgeOf } }
			{ ...( 0 < queue.actions.length && {
				selectLabel: queue.selectLabel,
			} ) }
		/>
	),
} );

/**
 * Review: under the shared header, which says what the queues are for,
 * three queues behind tabs, each counted by the `total` its read
 * answers — the proposed links, one row per item asking of each entity
 * proposed for it whether the item is about it; the proposed entities,
 * each with the items citing it; and the pairs of themes
 * `theme_suggestions` reads. The match and name queues page by cursor
 * (`useQueuePage()`). Each queue is a `DataViewsList` in the list layout.
 * Each proposal says why it was proposed and quotes the sentence it was
 * found in. A curator's judgment leaves its row in place, greyed and out
 * of the review keys' reach, showing its verdict, with Undo on the row
 * while the judgment waits `UNDO_MS` to be sent, as the snackbar offers
 * it; the row stays until its write has gone and no page its queue still
 * reaches lists it, and a refused one returns to its answers with the
 * refusal under it, focused, every refusal off the page shown listed above
 * the queues. A page or a queue shown in another's place sends every
 * judgment still waiting at once, so an undo only ever takes back rows on
 * the page shown. On the match and name queues a curator also
 * checks rows into a run, which Yes or No in the bulk toolbar judges
 * whole, every row's write deferred under one Undo; a match row's run
 * judges every entity it asks about that is not yet judged. Same as…
 * merges an entity into one the curator picks, confirmed in a dialog
 * because a merge cannot be taken back, and sent on Merge. Not the same
 * keeps a pair of themes apart for every reader after the undo window, so
 * the suggestions never pair them again. A later
 * page whose read answers no rows and names no next page gives way to the
 * one before it, and one that could not be read still offers Previous. On
 * the match and name queues the review keys work from anywhere on the
 * page, unless the reader turned them off or the screen is narrow.
 *
 * @param props The caller's role and how to open an entity.
 * @return The view.
 */
export default function Review( {
	canTune,
	onOpenEntity,
}: {
	/** Whether to offer judgments. */
	canTune: boolean;
	/** Opens an entity. */
	onOpenEntity: ( key: string ) => void;
} ): ReactElement {
	const deferred = useDeferredWrite();
	const [ open, setOpen ] = useState( 'links' );
	const panel = useTabPanelProps( SCOPE, open, true );
	const [ merging, setMerging ] = useState< Merging | null >( null );
	const mergeDialog = useRef< DialogHandle >( null );
	// The merge owed its answer; Merge waits for it, so there is one.
	const sentMerge = useRef< Merge | null >( null );
	const sentOne = (): Merge => {
		if ( ! sentMerge.current ) {
			throw new Error( 'Review: sent merge missing' );
		}
		return sentMerge.current;
	};
	const [ notice, setNotice ] = useState< Notice | null >( null );
	const [ checked, setChecked ] = useState< string[] >( [] );
	const view = useRef< HTMLDivElement >( null );
	const restored = useRef< string | null >( null );
	useLayoutEffect( () => {
		const key = restored.current;
		if ( null === key ) {
			return;
		}
		restored.current = null;
		if ( ! view.current ) {
			throw new Error( 'Review: view missing' );
		}
		[
			...view.current.querySelectorAll< HTMLElement >(
				'[data-review-key]'
			),
		]
			.find( ( row ) => key === row.dataset.reviewKey )
			?.focus();
	} );
	const links = useQueuePage(
		'review:links',
		'links',
		LISTED.links,
		isLinksAnswer
	);
	const entities = useQueuePage(
		'review:entities',
		'entities',
		LISTED.entities,
		isEntitiesAnswer
	);
	const themes = useIntelRead(
		'review:themes',
		'theme_suggestions',
		[],
		isSuggestionsAnswer
	);
	const linksAnswer = links.answer;
	const entitiesAnswer = entities.answer;
	const themesAnswer = themes.answer;
	const themesListed = useMemo(
		() => themes.answer && new Set( LISTED.themes( themes.answer ) ),
		[ themes.answer ]
	);
	const paged = { links, entities }[ open ];
	const page = paged?.page ?? 1;
	const turn = paged?.turn;
	// A page or a queue shown in another's place closes the undo window.
	const { flush } = deferred;
	useEffect( flush, [ flush, open, links.page, entities.page ] );
	const land = useCallback(
		( to: number ) => {
			if ( turn?.( to ) ) {
				setChecked( [] );
			}
		},
		[ turn ]
	);

	// Each judged row by key: its queue, verdict, label, state and refusal.
	const [ judged, setJudged ] = useState( () => new Map< string, Judged >() );
	const mark = ( queue: string, key: string, words: string, label: string ) =>
		setJudged( ( was ) =>
			new Map( was ).set( key, { queue, words, label, state: 'waiting' } )
		);
	const settle = ( key: string | null, state: 'sent' | 'landed' ) => {
		if ( null === key ) {
			return;
		}
		setJudged( ( was ) => {
			const entry = was.get( key );
			return entry ? new Map( was ).set( key, { ...entry, state } ) : was;
		} );
	};
	const went = ( key: string ) => settle( key, 'sent' );
	const landedIn =
		( queue: string ) => ( answer: unknown, tokens: string[] ) =>
			settle( JUDGED_BY[ queue ]( argsOf( tokens ) ), 'landed' );
	const forget = useCallback(
		( drops: ( key: string, entry: Judged ) => boolean ) =>
			setJudged( ( was ) => {
				const kept = [ ...was ].filter(
					( [ key, entry ] ) => ! drops( key, entry )
				);
				return kept.length === was.size ? was : new Map( kept );
			} ),
		[]
	);
	/**
	 * Answers a refusal: its row, or with no row named, every row of the
	 * queue sent and not yet landed, takes it, or is forgotten when it
	 * carries no words to show.
	 *
	 * @param queue The queue.
	 * @param key   The row refused, null when the reply names none.
	 * @param error The refusal.
	 */
	const refuse = (
		queue: string,
		key: string | null,
		error: string | null
	) => {
		setJudged( ( was ) => {
			const owed = ( one: string ) =>
				queue === was.get( one )?.queue &&
				'sent' === was.get( one )?.state;
			const named =
				null === key ? [ ...was.keys() ].filter( owed ) : [ key ];
			const next = new Map( was );
			for ( const one of named ) {
				if ( error ) {
					next.set( one, {
						queue,
						...was.get( one ),
						state: 'refused',
						error,
					} );
				} else {
					next.delete( one );
				}
			}
			return next;
		} );
		restored.current = key;
	};
	const undoWrite = deferred.undo;
	const undo = useCallback( () => {
		const undone = undoWrite();
		if ( undone ) {
			restored.current = undone[ 0 ];
			forget( ( key ) => undone.includes( key ) );
			speak( __( 'Undone.', 'newspack-intelligence' ), 'polite' );
		}
	}, [ undoWrite, forget ] );
	const verdictOf = ( key: string ): Verdict | null => {
		const entry = judged.get( key );
		if ( ! entry?.words || 'refused' === entry.state ) {
			return null;
		}
		const latest = deferred.latest;
		return {
			words: entry.words,
			undo:
				deferred.hidden.has( key ) && latest?.keys.includes( key )
					? { message: latest.message, onUndo: undo }
					: null,
		};
	};
	useForgotten( 'links', links.reached, forget );
	useForgotten( 'entities', entities.reached, forget );
	useForgotten( 'themes', themesListed, forget );

	const refusedIn =
		( queue: string ) => ( tokens: string[], error: string ) =>
			refuse( queue, JUDGED_BY[ queue ]( argsOf( tokens ) ), error );
	const relinked = {
		dirties: ENTITY_READS,
		refresh: landedIn( 'links' ),
		onRefused: refusedIn( 'links' ),
	};
	const rejudged = {
		dirties: JUDGED_READS,
		refresh: landedIn( 'entities' ),
		onRefused: refusedIn( 'entities' ),
	};
	const writes = {
		confirm_link: useIntelWrite( 'confirm_link', relinked ),
		reject_link: useIntelWrite( 'reject_link', relinked ),
		accept_entity: useIntelWrite( 'accept_entity', rejudged ),
		reject_entity: useIntelWrite( 'reject_entity', rejudged ),
		merge_theme: useIntelWrite( 'merge_theme', {
			dirties: THEME_READS,
			refresh: landedIn( 'themes' ),
			onRefused: refusedIn( 'themes' ),
		} ),
		keep_themes_apart: useIntelWrite( 'keep_themes_apart', {
			dirties: [ 'theme_suggestions:' ],
			refresh: landedIn( 'themes' ),
			onRefused: refusedIn( 'themes' ),
		} ),
	};

	const entityRows = entitiesAnswer?.entities ?? [];
	const entityKeys = entityRows
		.map( entityKey )
		.filter( ( key ) => ! verdictOf( key ) );
	const mergeEntities = useIntelWrite( 'merge_entities', {
		dirties: JUDGED_READS,
		onRefused: ( tokens ) =>
			refuse( 'entities', argsOf( tokens ).from ?? null, null ),
		refresh: ( answer, tokens ) => {
			settle( argsOf( tokens ).from, 'landed' );
			const merged = sentOne();
			restored.current = merged.after;
			setNotice( {
				id: `merged:${ merged.key }`,
				message: sprintf(
					/* translators: 1: the entity merged away, 2: the entity it merges into. */
					__( 'Merged %1$s into %2$s.', 'newspack-intelligence' ),
					merged.name,
					merged.into.name
				),
			} );
			if ( argsOf( tokens ).from === merging?.key ) {
				mergeDialog.current?.close();
			}
		},
	} );

	/** The words naming a queue's row, as the answer shown lists it. */
	const labelOf: Record< string, ( key: string ) => string > = {
		links: ( key ) => {
			const link = ( linksAnswer?.links ?? [] ).find(
				( one ) => key === linkKey( one )
			);
			return link
				? sprintf(
						/* translators: 1: the entity's name, 2: the item's title. */
						__( '%1$s in %2$s', 'newspack-intelligence' ),
						entityName( link ),
						link.title
				  )
				: key;
		},
		entities: ( key ) => {
			const entity = entityRows.find(
				( one ) => key === entityKey( one )
			);
			return entity ? entityName( entity ) : key;
		},
		themes: ( key ) => {
			const pair = themesAnswer?.suggestions.find(
				( one ) => key === pairKey( one )
			);
			return pair
				? sprintf(
						/* translators: 1, 2: the two themes. */
						__( '%1$s and %2$s', 'newspack-intelligence' ),
						pair.themes[ 0 ].theme,
						pair.themes[ 1 ].theme
				  )
				: key;
		},
	};

	/**
	 * Records each row's verdict and defers their writes under one message
	 * and one Undo; a row's own refusal goes once it is judged again, a send
	 * that throws is its row's refusal, and a write, once sent, keeps its
	 * verdict showing until a read no longer lists the row.
	 *
	 * @param queue   The rows' queue.
	 * @param run     The rows' writes.
	 * @param message What the snackbar says.
	 */
	const judgeAll = ( queue: string, run: RowWrite[], message: string ) => {
		run.forEach( ( one ) =>
			mark( queue, one.key, one.verdict, labelOf[ queue ]( one.key ) )
		);
		deferred.deferGroup(
			run.map( ( one ) => ( {
				key: one.key,
				send: () => {
					try {
						one.run();
						went( one.key );
					} catch ( error ) {
						refuse( queue, one.key, messageOf( error ) );
					}
				},
			} ) ),
			message
		);
	};
	const judge =
		( queue: string ) =>
		(
			key: string,
			run: () => string[],
			message: string,
			verdict: string
		) =>
			judgeAll( queue, [ { key, run, verdict } ], message );
	const refusalOf = ( key: string ): string | null => {
		const entry = judged.get( key );
		return 'refused' === entry?.state ? entry.error : null;
	};

	/**
	 * A bulk action judging a checked run: every row's write deferred under
	 * one message and one Undo, the run let go, any refusal showing let go,
	 * and focus moved to the row taking the run's place; a row it holds no
	 * write for, every match of it judged, is not eligible.
	 *
	 * @param queue    The rows' queue.
	 * @param id       The action's id.
	 * @param label    Its words.
	 * @param icon     Its glyph, which a narrow toolbar shows.
	 * @param keys     The rows still owed a judgment, by key, in order.
	 * @param writesOf A checked row's writes, its judged rows left out.
	 * @param said     What the snackbar says of so many writes.
	 * @return The DataViews action.
	 */
	const runAction = < R, >(
		queue: string,
		id: string,
		label: string,
		icon: ReactElement,
		keys: string[],
		writesOf: ( row: R ) => RowWrite[],
		said: ( count: number ) => string
	): ListAction< R > => ( {
		id,
		label,
		icon,
		supportsBulk: true,
		isEligible: ( row ) => 0 < writesOf( row ).length,
		callback: ( rows ) => {
			const run = rows.flatMap( writesOf );
			if ( 0 === run.length ) {
				return;
			}
			setChecked( [] );
			restored.current = beside(
				keys,
				new Set( run.map( ( one ) => one.key ) )
			);
			judgeAll( queue, run, said( run.length ) );
		},
	} );

	/**
	 * @param verb The judgment.
	 * @param link The link judged.
	 * @return Its send.
	 */
	const sendLink =
		( verb: LinkVerb, link: ReviewLink ): ( () => string[] ) =>
		() =>
			writes[ verb ].run( {
				item: link.item_key,
				entity: link.entity_key,
			} );
	const VERDICTS = {
		confirm_link: () => __( 'Confirmed.', 'newspack-intelligence' ),
		reject_link: () => __( 'Rejected.', 'newspack-intelligence' ),
		accept_entity: () => __( 'Accepted.', 'newspack-intelligence' ),
		reject_entity: () => __( 'Rejected.', 'newspack-intelligence' ),
	};
	/**
	 * @param verb The judgment.
	 * @return An item's writes, its judged links left out.
	 */
	const linkWrites =
		( verb: LinkVerb ): ( ( row: LinkItemRow ) => RowWrite[] ) =>
		( row ) =>
			row.links
				.filter( ( link ) => ! verdictOf( linkKey( link ) ) )
				.map( ( link ) => ( {
					key: linkKey( link ),
					run: sendLink( verb, link ),
					verdict: VERDICTS[ verb ](),
				} ) );
	/**
	 * @param verb   The judgment.
	 * @param entity The entity judged.
	 * @return Its send.
	 */
	const sendEntity =
		( verb: EntityVerb, entity: ProposedEntity ): ( () => string[] ) =>
		() =>
			writes[ verb ].run( { key: entity.entity_key } );
	/**
	 * @param verb The judgment.
	 * @return An entity's write, none once judged.
	 */
	const entityWrites =
		( verb: EntityVerb ): ( ( entity: ProposedEntity ) => RowWrite[] ) =>
		( entity ) =>
			verdictOf( entity.entity_key )
				? []
				: [
						{
							key: entity.entity_key,
							run: sendEntity( verb, entity ),
							verdict: VERDICTS[ verb ](),
						},
				  ];
	const linkRows = byItem( linksAnswer?.links ?? [] );
	const linkKeys = linkRows
		.flatMap( ( row ) => row.links.map( linkKey ) )
		.filter( ( key ) => ! verdictOf( key ) );
	const selectLabel = ( name: string ) =>
		sprintf(
			/* translators: %s: the item's title, or the entity's name. */
			__( 'Select %s', 'newspack-intelligence' ),
			name
		);

	const queues: AnyQueue[] = [
		drawn< LinkItemRow, ReviewLink, YesNo >( {
			id: 'links',
			name: __( 'Suggested matches', 'newspack-intelligence' ),
			count: linksAnswer ? linksAnswer.total : null,
			read: linksAnswer
				? { ...links, answer: { ...linksAnswer, items: linkRows } }
				: links,
			paged: true,
			rows: 'items',
			items: linkRows,
			getItemId: itemKey,
			Row: LinkItem,
			selectLabel: ( row ) => selectLabel( row.title ),
			judgeOf:
				canTune &&
				( ( link ) => {
					const key = linkKey( link );
					const name = entityName( link );
					return {
						onYes: () =>
							judge( 'links' )(
								key,
								sendLink( 'confirm_link', link ),
								sprintf(
									/* translators: %s: the entity's name. */
									__(
										'Confirmed %s.',
										'newspack-intelligence'
									),
									name
								),
								VERDICTS.confirm_link()
							),
						onNo: () =>
							judge( 'links' )(
								key,
								sendLink( 'reject_link', link ),
								sprintf(
									/* translators: %s: the entity's name. */
									__(
										'Rejected %s.',
										'newspack-intelligence'
									),
									name
								),
								VERDICTS.reject_link()
							),
					};
				} ),
			actions: canTune
				? [
						runAction(
							'links',
							'confirm',
							__( 'Yes, it is', 'newspack-intelligence' ),
							check,
							linkKeys,
							linkWrites( 'confirm_link' ),
							( count ) =>
								sprintf(
									/* translators: %d: how many matches. */
									_n(
										'Confirmed %d match.',
										'Confirmed %d matches.',
										count,
										'newspack-intelligence'
									),
									count
								)
						),
						runAction(
							'links',
							'reject',
							__( 'No', 'newspack-intelligence' ),
							closeSmall,
							linkKeys,
							linkWrites( 'reject_link' ),
							( count ) =>
								sprintf(
									/* translators: %d: how many matches. */
									_n(
										'Rejected %d match.',
										'Rejected %d matches.',
										count,
										'newspack-intelligence'
									),
									count
								)
						),
				  ]
				: [],
		} ),
		drawn< ProposedEntity, ProposedEntity, EntityAnswers >( {
			id: 'entities',
			name: __( 'Suggested names', 'newspack-intelligence' ),
			count: entitiesAnswer ? entitiesAnswer.total : null,
			read: entities,
			paged: true,
			rows: 'entities',
			items: entityRows,
			getItemId: entityKey,
			Row: EntityRow,
			selectLabel: ( entity ) => selectLabel( entityName( entity ) ),
			judgeOf:
				canTune &&
				( ( entity ) => {
					const key = entity.entity_key;
					const name = entityName( entity );
					return {
						onYes: () =>
							judge( 'entities' )(
								key,
								sendEntity( 'accept_entity', entity ),
								sprintf(
									/* translators: %s: the entity's name. */
									__(
										'Accepted %s.',
										'newspack-intelligence'
									),
									name
								),
								VERDICTS.accept_entity()
							),
						onNo: () =>
							judge( 'entities' )(
								key,
								sendEntity( 'reject_entity', entity ),
								sprintf(
									/* translators: %s: the entity's name. */
									__(
										'Rejected %s.',
										'newspack-intelligence'
									),
									name
								),
								VERDICTS.reject_entity()
							),
						onSame: () =>
							setMerging( {
								key,
								name,
								into: null,
								sent: false,
							} ),
					};
				} ),
			actions: canTune
				? [
						runAction(
							'entities',
							'confirm',
							__( 'Add it', 'newspack-intelligence' ),
							check,
							entityKeys,
							entityWrites( 'accept_entity' ),
							( count ) =>
								sprintf(
									/* translators: %d: how many names. */
									_n(
										'Accepted %d name.',
										'Accepted %d names.',
										count,
										'newspack-intelligence'
									),
									count
								)
						),
						runAction(
							'entities',
							'reject',
							__( 'No', 'newspack-intelligence' ),
							closeSmall,
							entityKeys,
							entityWrites( 'reject_entity' ),
							( count ) =>
								sprintf(
									/* translators: %d: how many names. */
									_n(
										'Rejected %d name.',
										'Rejected %d names.',
										count,
										'newspack-intelligence'
									),
									count
								)
						),
				  ]
				: [],
		} ),
		drawn< ThemeSuggestion, ThemeSuggestion, ThemeAnswers >( {
			id: 'themes',
			name: __( 'Similar themes', 'newspack-intelligence' ),
			count: themesAnswer ? themesAnswer.total : null,
			read: themes,
			paged: false,
			rows: 'suggestions',
			items: themesAnswer?.suggestions ?? [],
			getItemId: pairKey,
			Row: ThemePair,
			judgeOf:
				canTune &&
				( ( pair ) => {
					const key = pairKey( pair );
					return {
						onKeep: ( from, into ) =>
							judge( 'themes' )(
								key,
								() =>
									writes.merge_theme.run( {
										from,
										into,
									} ),
								sprintf(
									/* translators: 1: the theme merged away, 2: the theme it merges into. */
									__(
										'Merged %1$s into %2$s.',
										'newspack-intelligence'
									),
									from,
									into
								),
								sprintf(
									/* translators: %s: the theme kept. */
									__( 'Kept "%s".', 'newspack-intelligence' ),
									into
								)
							),
						onApart: () =>
							judge( 'themes' )(
								key,
								() =>
									writes.keep_themes_apart.run( {
										theme: pair.themes[ 0 ].theme,
										other: pair.themes[ 1 ].theme,
									} ),
								sprintf(
									/* translators: 1: one theme, 2: the theme it is kept apart from. */
									__(
										'Kept %1$s and %2$s apart.',
										'newspack-intelligence'
									),
									pair.themes[ 0 ].theme,
									pair.themes[ 1 ].theme
								),
								__( 'Not the same.', 'newspack-intelligence' )
							),
					};
				} ),
			actions: [],
		} ),
	];
	const shown = queues.find( ( queue ) => open === queue.id );
	if ( ! shown ) {
		throw new Error( `Review: queue ${ open } missing` );
	}
	const onPage = new Set(
		'links' === open
			? linkRows.flatMap( ( row ) => row.links.map( linkKey ) )
			: shown.keys()
	);
	const elsewhere = [ ...judged ].filter(
		( pair ): pair is [ string, Extract< Judged, { state: 'refused' } > ] =>
			'refused' === pair[ 1 ].state && ! onPage.has( pair[ 0 ] )
	);
	const totalItems = shown.paged ? shown.count ?? 0 : shown.items.length;
	const shownAnswer = shown.read.answer;
	const pages = shownAnswer?.next
		? Math.max( page + 1, Math.ceil( totalItems / REVIEW_PAGE ) )
		: page;
	const emptied =
		shown.paged &&
		1 < page &&
		! paged?.paging &&
		null !== shownAnswer &&
		0 === shown.items.length &&
		! shownAnswer.next;
	useEffect( () => {
		if ( emptied ) {
			land( page - 1 );
		}
	}, [ emptied, page, land ] );

	return (
		<div ref={ view } className="newspack-intelligence__view">
			<SectionHeader
				title={ __( 'Review', 'newspack-intelligence' ) }
				description={ __(
					'The extractor suggests which client or company each item is about. Confirm the right ones and reject the rest.',
					'newspack-intelligence'
				) }
			/>
			<Refusal
				error={
					0 < elsewhere.length && (
						<ul>
							{ elsewhere.map( ( [ key, entry ] ) => (
								<li key={ key }>
									{ sprintf(
										/* translators: 1: the row refused, 2: the refusal. */
										__(
											'%1$s: %2$s',
											'newspack-intelligence'
										),
										entry.label ?? key,
										entry.error
									) }
								</li>
							) ) }
						</ul>
					)
				}
			/>
			<TabBar
				scope={ SCOPE }
				label={ __( 'Review queues', 'newspack-intelligence' ) }
				tabs={ queues.map( ( queue ) => ( {
					id: queue.id,
					label:
						null === queue.count
							? queue.name
							: sprintf(
									/* translators: 1: the queue's name, 2: how many rows it holds. */
									__( '%1$s %2$d', 'newspack-intelligence' ),
									queue.name,
									queue.count
							  ),
				} ) ) }
				activeId={ open }
				onPick={ ( id ) => {
					setOpen( id );
					setChecked( [] );
				} }
			/>
			<div { ...panel } className="newspack-intelligence__queue">
				<ListKeys
					rows={ ROW }
					onUndo={ undo }
					legend={ shown.paged ? legendText() : null }
					page
					heading={ () => {
						if ( ! view.current ) {
							throw new Error( 'Review: view missing' );
						}
						return view.current.ownerDocument.getElementById(
							tabDomId( SCOPE, open )
						);
					} }
				>
					{ ( describedBy ) => (
						<>
							<AnswerBody
								read={ shown.read }
								rows={ shown.rows }
								empty={ emptyText() }
								skeleton={
									<Skeleton count={ SKELETON_ROWS } />
								}
							>
								{ () => (
									<ReviewList
										label={ shown.name }
										describedBy={ describedBy }
									>
										{ shown.list(
											{
												view: {
													type: 'list',
													page,
													perPage: Math.max(
														shown.items.length,
														1
													),
												},
												onChangeView: ( moved ) => {
													if (
														undefined !==
															moved.page &&
														moved.page !== page
													) {
														land( moved.page );
													}
												},
												isLoading: paged?.paging,
												empty: emptyText(),
												paginationInfo: {
													totalItems,
													totalPages: pages,
												},
												...( 0 <
													shown.actions.length && {
													selection: checked,
													onChangeSelection:
														setChecked,
												} ),
											},
											{
												onOpen: onOpenEntity,
												verdictOf,
												refusalOf,
											}
										) }
									</ReviewList>
								) }
							</AnswerBody>
							{ shown.read.error && 1 < page && (
								<div className="newspack-nodes-dataviews__pager">
									<button
										type="button"
										className="button"
										onClick={ () => land( page - 1 ) }
									>
										{ __(
											'Previous',
											'newspack-intelligence'
										) }
									</button>
								</div>
							) }
						</>
					) }
				</ListKeys>
			</div>
			{ merging && (
				<MergeDialog
					name={ merging.name }
					from={ merging.key }
					pending={ mergeEntities.pending }
					refusal={
						merging.sent && ! mergeEntities.pending
							? mergeEntities.refusal
							: null
					}
					onMerge={ ( into ) => {
						sentMerge.current = {
							...merging,
							into,
							after: beside(
								entityKeys,
								new Set( [ merging.key ] )
							),
						};
						setMerging( { ...merging, into, sent: true } );
						mark(
							'entities',
							merging.key,
							sprintf(
								/* translators: %s: the entity it merges into. */
								__(
									'Merged into %s.',
									'newspack-intelligence'
								),
								into.name
							),
							merging.name
						);
						went( merging.key );
						mergeEntities.run( {
							from: merging.key,
							into: into.key,
						} );
					} }
					onClose={ () => {
						if ( merging.sent ) {
							restored.current = sentOne().after;
						}
						setMerging( null );
					} }
					handleRef={ mergeDialog }
				/>
			) }
			<UndoSnackbar
				latest={ deferred.latest ?? notice }
				onUndo={ deferred.latest ? undo : undefined }
			/>
		</div>
	);
}
