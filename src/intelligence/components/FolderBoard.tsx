import {
	useCallback,
	useEffect,
	useId,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import {
	Card,
	CardBody,
	CardHeader,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { Core } from '@newspack-nodes/runtime';
import useNarrow from '@newspack-nodes/shared/hooks/useNarrow';
import Modal, { ModalHeader } from '@newspack-nodes/shared/components/Modal';
import { primaryButtonClass } from '@newspack-nodes/shared/utils/buttonClass';
import {
	FOLDER_READS,
	WATCH_READS,
	refusalOfSend,
	useIntelRead,
	useIntelWrite,
} from '../hooks/useIntelCommand';
import { useHeld } from '../hooks/useHeld';
import { isFolderAnswer, isKeyed, usePageRead } from '../hooks/usePageRead';
import { useDeferredWrite } from '../hooks/useDeferredWrite';
import { useReturnFocus } from '../hooks/useReturnFocus';
import { AnswerBody } from './Answer';
import FolderCard from './FolderCard';
import Refusal from './Refusal';
import Section from '@newspack-nodes/shared/components/Section';
import Invitation from '@newspack-nodes/shared/components/Invitation';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import UndoSnackbar from './UndoSnackbar';
import { collectionKey, dayLabel, isSend, utcDay } from './format';
import { words } from './words';
import type {
	ComponentProps,
	DragEvent,
	DragEventHandler,
	MutableRefObject,
	ReactElement,
} from 'react';
import type { DialogHandle } from '@newspack-nodes/shared/hooks/useDialog';
import type { AnswerRead } from '../hooks/useIntelCommand';
import type {
	Folder,
	HeldFolder,
	KeyedFolder,
	SavedItem,
	ShownFolders,
} from '../hooks/usePageRead';

/** The filter showing every item a folder holds. */
const ALL = 'all';

/** The filter showing the items a folder holds that carry no mark. */
const UNUSED = 'unused';

/** The most items a folder holds before its count warns. */
const CROWDED = 20;

/**
 * What a board holding no folder says.
 *
 * @return The words.
 */
const noFolders = (): string =>
	__(
		'No folders yet. Create one, then use Save on any item to file it here.',
		'newspack-intelligence'
	);

/** The skeleton columns a wide board stands in while it loads. */
const SKELETON_COLUMNS = 3;

/** A folder listed, or one created and held until a read lists it. */
type BoardFolder = Folder | HeldFolder;

/** A place an item was used, and the day. */
type Mark = { mark: string; day: string };

/**
 * What the board lends each column: its writes, the drag's handlers and
 * each card's props.
 */
type Board = {
	/** The writes held. */
	writes: BoardWrite[];
	/** Takes a folder's items as read. */
	onListed: ( key: string, items: SavedItem[] ) => void;
	/** Announces a drag over a folder. */
	over: ( folder: BoardFolder ) => void;
	/** Lets a drag drop. */
	allowDrop: DragEventHandler;
	/** Drops a card into a folder. */
	drop: ( event: DragEvent, into: string ) => void;
	/** A card's props. */
	cardProps: (
		item: SavedItem,
		from: string
	) => ComponentProps< typeof FolderCard >;
};

/**
 * A write held on the board from the moment it is deferred until a read
 * reflects it: a move, a mark or a removal of one item, `tokens` the JSON of
 * what it sent, null until it is sent.
 */
type BoardWrite = BoardEdit & {
	/** Its key in the undo window. */
	id: string;
	/** What it sent, as JSON, or null. */
	tokens: string | null;
};

/** A write as it is made, before the undo window keys it. */
type BoardEdit = BoardChange & {
	/** The item, as its card showed it. */
	item: SavedItem;
	/** The folder it is in. */
	from: string;
	/** The snackbar's words while it can be undone. */
	snack: string;
};

/**
 * What a write does: a move names the folder it takes the item into, a mark
 * the place and the day, Y-m-d, it names.
 */
type BoardChange =
	| { kind: 'move'; into: string }
	| { kind: 'mark'; mark: string; day: string }
	| { kind: 'remove' };

/**
 * Whether a listed folder is one created by name.
 *
 * @param listed  The listed folder.
 * @param created The folder created, held.
 * @return Whether they share a name.
 */
const sameName = ( listed: BoardFolder, created: BoardFolder ): boolean =>
	listed.name === created.name;

/**
 * Whether a saved item shows under a filter.
 *
 * @param show The filter: ALL, UNUSED or a place.
 * @return The test.
 */
const showing =
	( show: string ) =>
	( item: SavedItem ): boolean => {
		if ( ALL === show ) {
			return true;
		}
		if ( UNUSED === show ) {
			return 0 === item.marks.length;
		}
		return item.marks.some( ( one ) => one.mark === show );
	};

/**
 * The filters a board shows its cards under: every item, those not yet
 * used, and those used in each place, in the vocabulary's words.
 *
 * @return The options.
 */
export function showOptions(): Array< { label: string; value: string } > {
	return [
		{ label: __( 'All', 'newspack-intelligence' ), value: ALL },
		{ label: __( 'Not yet used', 'newspack-intelligence' ), value: UNUSED },
		...Object.entries( words( 'markWords' ) ).map(
			( [ value, place ] ) => ( {
				label: sprintf(
					/* translators: %s: where an item was used. */
					__( 'Used in %s', 'newspack-intelligence' ),
					place
				),
				value,
			} )
		),
	];
}

/**
 * A saved item's marks with one made, replacing the day of the same place.
 *
 * @param marks The marks it carries.
 * @param mark  The place.
 * @param day   Its day.
 * @return The marks.
 */
const withMark = ( marks: Mark[], mark: string, day: string ): Mark[] => [
	...marks.filter( ( one ) => one.mark !== mark ),
	{ mark, day },
];

/**
 * A folder's items with the board's writes shown: each item a move or a
 * removal has taken stands where the last of them put it, the items moved in
 * first, and each carries the marks made on it.
 *
 * @param key    The folder.
 * @param listed The items its read lists.
 * @param writes The writes held.
 * @return The items it shows.
 */
function shown(
	key: string,
	listed: SavedItem[],
	writes: BoardWrite[]
): SavedItem[] {
	const placed = new Map< string, BoardWrite >();
	for ( const write of writes ) {
		if ( 'mark' !== write.kind ) {
			placed.set( write.item.item_key, write );
		}
	}
	const arrived = [ ...placed.values() ]
		.filter( ( write ) => 'move' === write.kind && write.into === key )
		.map( ( write ) => write.item );
	const stayed = listed.filter( ( item ) => ! placed.has( item.item_key ) );
	return [ ...arrived, ...stayed ].map( ( item ) =>
		writes
			.filter(
				( write ): write is Extract< BoardWrite, { kind: 'mark' } > =>
					'mark' === write.kind &&
					write.item.item_key === item.item_key
			)
			.reduce(
				( one, write ) => ( {
					...one,
					marks: withMark( one.marks, write.mark, write.day ),
				} ),
				item
			)
	);
}

/**
 * Whether the folders' reads reflect a sent write.
 *
 * @param write  The write.
 * @param listed Each folder's items, as last read.
 * @return Whether a read shows it.
 */
function reflected(
	write: BoardWrite,
	listed: Map< string, SavedItem[] >
): boolean {
	const has = ( key: string ) =>
		listed
			.get( key )
			?.find( ( item ) => item.item_key === write.item.item_key );
	if ( 'move' === write.kind ) {
		return Boolean( has( write.into ) ) && ! has( write.from );
	}
	if ( 'remove' === write.kind ) {
		return listed.has( write.from ) && ! has( write.from );
	}
	return Boolean(
		has( write.from )?.marks.some(
			( one ) => one.mark === write.mark && one.day === write.day
		)
	);
}

/**
 * The dialog naming a new folder: "Folder name", any refusal of the last
 * name sent, then **Cancel** and **Create folder**, which sends a name that
 * is not blank and leaves the dialog standing until the board closes it
 * through `handleRef`, as Cancel does, each playing the dialog's exit.
 *
 * @param props The last refusal and the dialog's handlers.
 * @return The dialog.
 */
function NewFolder( {
	refusal,
	onCreate,
	onClose,
	handleRef,
}: {
	/** Why the last name was refused. */
	refusal: string | null;
	/** Sends the name. */
	onCreate: ( name: string ) => void;
	/** Closes the dialog unsent. */
	onClose: () => void;
	/** Takes the dialog's animated close. */
	handleRef: MutableRefObject< DialogHandle | null >;
} ): ReactElement {
	const [ name, setName ] = useState( '' );
	const blank = '' === name.trim();
	return (
		<Modal
			className="newspack-intelligence__edit"
			onClose={ onClose }
			handleRef={ handleRef }
			initialFocus="field"
			onSubmit={ () => {
				if ( ! blank ) {
					onCreate( name.trim() );
				}
			} }
		>
			<ModalHeader
				title={ __( 'New folder', 'newspack-intelligence' ) }
				closeLabel={ __( 'Close', 'newspack-intelligence' ) }
			/>
			<Refusal error={ refusal } />
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Folder name', 'newspack-intelligence' ) }
				value={ name }
				onChange={ setName }
			/>
			<div className="newspack-nodes-modal__actions">
				<button
					type="button"
					className="button"
					onClick={ () => handleRef.current?.close() }
				>
					{ __( 'Cancel', 'newspack-intelligence' ) }
				</button>
				<button
					type="submit"
					className={ primaryButtonClass( blank ) }
					disabled={ blank }
				>
					{ __( 'Create folder', 'newspack-intelligence' ) }
				</button>
			</div>
		</Modal>
	);
}

/**
 * A folder's count: its items, or "20+" in Warning text past twenty.
 *
 * @param props The folder's count.
 * @return The count.
 */
function FolderCount( {
	count,
}: {
	/** The items it holds. */
	count: number;
} ): ReactElement {
	const crowded = CROWDED < count;
	return (
		<span
			className={ `newspack-nodes-status ${
				crowded ? 'is-warning' : 'is-muted'
			} newspack-intelligence__folder-count` }
		>
			{ crowded ? `${ CROWDED }+` : count }
		</span>
	);
}

/**
 * One folder as a column: its name over its count, then its items' cards
 * under the filter, as its read lists them with the board's writes shown.
 * A card drags onto it whatever it holds.
 *
 * @param props The folder, the filter and what the board lends.
 * @return The column.
 */
function Column( {
	folder,
	show,
	board,
}: {
	/** The listed folder, or one held once its create answered. */
	folder: KeyedFolder;
	/** The filter. */
	show: string;
	/** What the board lends each column. */
	board: Board;
} ): ReactElement {
	const headingId = useId();
	const key = folder.collection_key;
	const read = useIntelRead(
		`collections:${ key }`,
		'collections',
		[ key ],
		isFolderAnswer
	);
	const { answer } = read;
	const { onListed } = board;
	useEffect( () => {
		if ( answer?.items ) {
			onListed( key, answer.items );
		}
	}, [ answer, key, onListed ] );
	const held = answer && {
		...answer,
		items: shown( key, answer.items, board.writes ),
	};
	return (
		<Card
			as="section"
			size="small"
			aria-labelledby={ headingId }
			className="newspack-intelligence__folder-column"
			onDragEnter={ () => board.over( folder ) }
			onDragOver={ board.allowDrop }
			onDrop={ ( event ) => board.drop( event, key ) }
		>
			<CardHeader>
				<h3 id={ headingId }>{ folder.name }</h3>
				<FolderCount
					count={ held ? held.items.length : folder.items }
				/>
			</CardHeader>
			<CardBody>
				<AnswerBody
					read={ { ...read, answer: held } }
					skeleton={ <Skeleton count={ 3 } /> }
				>
					{ ( { items } ) => {
						if ( 0 === items.length ) {
							return (
								<p className="newspack-nodes-empty-state is-quiet">
									{ __(
										'Drag items here, or use Save on any item.',
										'newspack-intelligence'
									) }
								</p>
							);
						}
						const cards = items.filter( showing( show ) );
						if ( 0 === cards.length ) {
							return (
								<p className="newspack-nodes-empty-state is-quiet">
									{ UNUSED === show
										? __(
												'Every item here has been used.',
												'newspack-intelligence'
										  )
										: __(
												'No item here carries this mark.',
												'newspack-intelligence'
										  ) }
								</p>
							);
						}
						return (
							<div className="newspack-intelligence__folder-cards">
								{ cards.map( ( item ) => (
									<FolderCard
										key={ item.item_key }
										{ ...board.cardProps( item, key ) }
									/>
								) ) }
							</div>
						);
					} }
				</AnswerBody>
			</CardBody>
		</Card>
	);
}

/**
 * A folder created and not yet listed, saving.
 *
 * @param props The folder saving.
 * @return The column.
 */
function SavingColumn( {
	name,
}: {
	/** Its name. */
	name: string;
} ): ReactElement {
	const headingId = useId();
	return (
		<Card
			as="section"
			size="small"
			aria-labelledby={ headingId }
			className="newspack-intelligence__folder-column"
		>
			<CardHeader>
				<h3 id={ headingId }>{ name }</h3>
			</CardHeader>
			<CardBody>
				<p className="newspack-nodes-status is-muted">
					{ __( 'Saving…', 'newspack-intelligence' ) }
				</p>
			</CardBody>
		</Card>
	);
}

/**
 * Columns of three skeleton cards while the folders load: three on a wide
 * board, one when narrow.
 *
 * @param props The board's width.
 * @return The columns.
 */
function SkeletonBoard( {
	narrow,
}: {
	/** Whether the board is narrow. */
	narrow: boolean;
} ): ReactElement {
	return (
		<div className="newspack-intelligence__folder-board">
			{ Array.from(
				{ length: narrow ? 1 : SKELETON_COLUMNS },
				( _, n ) => (
					<Card
						key={ n }
						size="small"
						className="newspack-intelligence__folder-column"
					>
						<CardBody>
							<Skeleton count={ 3 } />
						</CardBody>
					</Card>
				)
			) }
		</div>
	);
}

/** Where a move lands a card: its folder and its item. */
type Landing = { key: string; item_key: string };

/** The board's writes, their controls and the snackbar's props. */
type BoardWrites = {
	writes: BoardWrite[];
	focus: Landing | null;
	onListed: Board[ 'onListed' ];
	move: ( item: SavedItem, from: string, into: string ) => void;
	mark: ( item: SavedItem, from: string, place: string, day: string ) => void;
	remove: ( item: SavedItem, from: string ) => void;
	refusalOf: ( key: string ) => string | null;
	snackbar: {
		latest: { id: number; message: string } | null;
		onUndo: () => void;
	};
};

/**
 * The board's writes: each move, mark and removal held on the board from
 * the moment it is made, deferred with Undo (`useDeferredWrite`), sent after
 * the window and held until a read reflects it; a refusal returns the card
 * with the refusal on it.
 *
 * @param nameOf A folder's name by its key.
 * @return The writes held, the controls, and the snackbar's props.
 */
function useBoardWrites( nameOf: ( key: string ) => string ): BoardWrites {
	const deferred = useDeferredWrite();
	const [ writes, setWrites ] = useState< BoardWrite[] >( [] );
	const [ refused, setRefused ] = useState< Array< [ string, string ] > >(
		[]
	);
	const [ focus, setFocus ] = useState< Landing | null >( null );
	const held = useRef( writes );
	held.current = writes;
	const listed = useRef( new Map< string, SavedItem[] >() );
	const sequence = useRef( 0 );

	const refusedBy =
		( kind: BoardWrite[ 'kind' ] ) =>
		( tokens: string[], error: string ) => {
			const sent = JSON.stringify( tokens );
			const gone = held.current.filter(
				( write ) =>
					write.kind === kind &&
					null !== write.tokens &&
					( 0 === tokens.length || write.tokens === sent )
			);
			setWrites( ( was ) =>
				was.filter( ( one ) => ! gone.includes( one ) )
			);
			const keys = gone.map( ( write ) => write.item.item_key );
			setRefused( ( was ) => [
				...was.filter( ( [ key ] ) => ! keys.includes( key ) ),
				...keys.map( ( key ): [ string, string ] => [ key, error ] ),
			] );
		};
	const writers = {
		move: useIntelWrite( 'move_item', {
			dirties: [ ...FOLDER_READS, ...WATCH_READS ],
			onRefused: refusedBy( 'move' ),
		} ),
		mark: useIntelWrite( 'mark_used', {
			dirties: FOLDER_READS,
			onRefused: refusedBy( 'mark' ),
		} ),
		remove: useIntelWrite( 'uncollect', {
			dirties: [ ...FOLDER_READS, ...WATCH_READS ],
			onRefused: refusedBy( 'remove' ),
		} ),
	};
	const runs = useRef( writers );
	runs.current = writers;

	const add = (
		write: BoardEdit,
		announced: string,
		args: Record< string, string >
	) => {
		sequence.current += 1;
		const one = { ...write, id: `${ sequence.current }`, tokens: null };
		setRefused( ( was ) =>
			was.filter( ( [ key ] ) => key !== write.item.item_key )
		);
		setWrites( ( was ) => [ ...was, one ] );
		deferred.defer(
			one.id,
			() => {
				const tokens = JSON.stringify(
					runs.current[ write.kind ].run( args )
				);
				setWrites( ( was ) =>
					was.map( ( each ) =>
						each.id === one.id ? { ...each, tokens } : each
					)
				);
			},
			announced
		);
	};

	const onListed = useCallback( ( key: string, items: SavedItem[] ) => {
		listed.current.set( key, items );
		setWrites( ( was ) => {
			const kept = was.filter(
				( write ) =>
					null === write.tokens ||
					! reflected( write, listed.current )
			);
			return kept.length === was.length ? was : kept;
		} );
	}, [] );

	const move = ( item: SavedItem, from: string, into: string ) => {
		if ( from === into ) {
			return;
		}
		setFocus( { key: into, item_key: item.item_key } );
		add(
			{
				kind: 'move',
				item,
				from,
				into,
				snack: sprintf(
					/* translators: %s: the folder it moved into. */
					__( 'Moved to %s.', 'newspack-intelligence' ),
					nameOf( into )
				),
			},
			sprintf(
				/* translators: 1: the item's title, 2: the folder it left, 3: the folder it entered. */
				__( 'Moved %1$s from %2$s to %3$s.', 'newspack-intelligence' ),
				item.title || item.item_key,
				nameOf( from ),
				nameOf( into )
			),
			{ collection: from, item: item.item_key, into }
		);
	};

	const mark = (
		item: SavedItem,
		from: string,
		place: string,
		day: string
	) => {
		const said = sprintf(
			/* translators: 1: where it was used, 2: the day, as "5 Nov". */
			__( 'Marked as used in %1$s on %2$s.', 'newspack-intelligence' ),
			words( 'markWords' )[ place ] ?? place,
			dayLabel( day, utcDay( Math.floor( Core.now() ) ) )
		);
		add(
			{ kind: 'mark', item, from, mark: place, day, snack: said },
			said,
			{ collection: from, item: item.item_key, mark: place, day }
		);
	};

	const remove = ( item: SavedItem, from: string ) => {
		const said = sprintf(
			/* translators: %s: the folder it left. */
			__( 'Removed from %s.', 'newspack-intelligence' ),
			nameOf( from )
		);
		add( { kind: 'remove', item, from, snack: said }, said, {
			collection: from,
			item: item.item_key,
		} );
	};

	const undo = () => {
		const undone = deferred.undo() ?? [];
		setWrites( ( was ) =>
			was.filter( ( one ) => ! undone.includes( one.id ) )
		);
	};

	const { latest } = deferred;
	const pending =
		latest && writes.find( ( one ) => one.id === latest.keys[ 0 ] );
	const refusalOf = ( key: string ) =>
		refused.find( ( [ item ] ) => item === key )?.[ 1 ] ?? null;
	return {
		writes,
		focus,
		onListed,
		move,
		mark,
		remove,
		refusalOf,
		snackbar: {
			latest:
				latest && pending
					? { id: latest.id, message: pending.snack }
					: null,
			onUndo: undo,
		},
	};
}

/**
 * The Folders board, under the shared header: a column per folder, every
 * one or those `folders` names, each of its saved items a card, the filter
 * "Show" standing over them and opening on `show`. For a curator a card
 * drags into another column, announced in the live region, and its menu
 * moves it in one action, marks it used or removes it; each is deferred
 * with Undo, and a move lands focus on the card in its new column. A folder
 * over twenty items warns and still takes items. When narrow the columns
 * are a select showing one at a time. **New folder**, at the header's end
 * and in the empty board's words, opens a dialog naming one, shown saving
 * until a read lists it.
 *
 * @param props The filter, the folders shown and the caller's role.
 * @return The board.
 */
export default function FolderBoard( {
	show: opensOn,
	folders,
	canTune,
}: {
	/** The filter it opens on: "all", "unused" or a place. */
	show: string;
	/** The folders shown, every one when empty. */
	folders: string[];
	/** Whether to offer the writes. */
	canTune: boolean;
} ): ReactElement {
	const narrow = useNarrow();
	const [ show, setShow ] = useState( opensOn );
	useEffect( () => setShow( opensOn ), [ opensOn ] );
	const [ chosen, setChosen ] = useState( '' );
	const list: AnswerRead< ShownFolders > = usePageRead( 'folders' );
	const listed = useHeld( list, 'collections', collectionKey, sameName );
	const [ naming, setNaming ] = useState( false );
	// The tokens this dialog's last send answered, null until it sends.
	const [ sent, setSent ] = useState< string[] | null >( null );
	const newFolder = useRef< HTMLButtonElement >( null );
	const nameDialog = useRef< DialogHandle >( null );
	useReturnFocus( naming, newFolder );
	const create = useIntelWrite( 'create_collection', {
		dirties: FOLDER_READS,
		refresh: ( answer, tokens ) =>
			isSend( tokens, sent ) && nameDialog.current?.close(),
		onRefused: listed.refused,
	} );
	const every = listed.read.answer?.collections ?? [];
	const nameOf = ( key: string ) =>
		every.find( ( one ) => one.collection_key === key )?.name ?? key;
	const writes = useBoardWrites( nameOf );
	const dragged = useRef< { item: SavedItem; from: string } | null >( null );
	const overFolder = useRef< string | null >( null );

	const onCreate = ( name: string ) =>
		listed.hold(
			name,
			{
				collection_key: null,
				name,
				created_ts: null,
				items: 0,
				recent_ts: null,
			},
			() => {
				const tokens = create.run( { name } );
				setSent( tokens );
				return tokens;
			}
		);
	const board: Board = {
		writes: writes.writes,
		onListed: writes.onListed,
		over: ( folder ) => {
			if (
				dragged.current &&
				overFolder.current !== folder.collection_key
			) {
				overFolder.current = folder.collection_key;
				speak(
					sprintf(
						/* translators: %s: the folder a dragged card is over. */
						__( 'Over %s.', 'newspack-intelligence' ),
						folder.name
					),
					'polite'
				);
			}
		},
		allowDrop: ( event ) => {
			if ( dragged.current ) {
				event.preventDefault();
			}
		},
		drop: ( event, into ) => {
			const was = dragged.current;
			dragged.current = null;
			if ( was ) {
				event.preventDefault();
				writes.move( was.item, was.from, into );
			}
		},
		cardProps: ( item, from ) => ( {
			item,
			others: every.filter(
				( one ): one is KeyedFolder =>
					isKeyed( one ) && one.collection_key !== from
			),
			canTune,
			focused:
				writes.focus?.key === from &&
				writes.focus?.item_key === item.item_key,
			refusal: writes.refusalOf( item.item_key ),
			onPickUp: ( event ) => {
				dragged.current = { item, from };
				overFolder.current = from;
				event.dataTransfer?.setData( 'text/plain', item.item_key );
				if ( event.dataTransfer ) {
					event.dataTransfer.effectAllowed = 'move';
				}
				speak(
					sprintf(
						/* translators: %s: the title of the card picked up. */
						__( 'Picked up %s.', 'newspack-intelligence' ),
						item.title || item.item_key
					),
					'polite'
				);
			},
			onPutDown: () => {
				dragged.current = null;
				overFolder.current = null;
			},
			onMove: ( into ) => writes.move( item, from, into ),
			onMark: ( place, day ) => writes.mark( item, from, place, day ),
			onRemove: () => writes.remove( item, from ),
		} ),
	};

	const column = ( folder: BoardFolder ) =>
		isKeyed( folder ) ? (
			<Column
				key={ folder.collection_key }
				folder={ folder }
				show={ show }
				board={ board }
			/>
		) : (
			<SavingColumn key={ folder.name } name={ folder.name } />
		);

	const startNew = () => {
		setSent( null );
		setNaming( true );
	};
	return (
		<Section
			className="newspack-intelligence__folders"
			heading={ __( 'Folders', 'newspack-intelligence' ) }
			description={ __(
				'Items saved from any view, filed by folder and marked where each was used.',
				'newspack-intelligence'
			) }
			actions={
				canTune && (
					<button
						type="button"
						className="button"
						ref={ newFolder }
						onClick={ startNew }
					>
						{ __( 'New folder', 'newspack-intelligence' ) }
					</button>
				)
			}
		>
			<AnswerBody
				read={ listed.read }
				rows="collections"
				skeleton={ <SkeletonBoard narrow={ narrow } /> }
				empty={
					canTune ? (
						<Invitation
							text={ noFolders() }
							label={ __(
								'New folder',
								'newspack-intelligence'
							) }
							onClick={ startNew }
						/>
					) : (
						noFolders()
					)
				}
			>
				{ () => {
					const shownFolders = every.filter(
						( one ) =>
							0 === folders.length ||
							( isKeyed( one ) &&
								folders.includes( one.collection_key ) )
					);
					const keyed = shownFolders.filter( isKeyed );
					const open =
						keyed.find(
							( one ) => one.collection_key === chosen
						) ?? keyed[ 0 ];
					return (
						<>
							<div className="newspack-intelligence__controls">
								<SelectControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									label={ __(
										'Show',
										'newspack-intelligence'
									) }
									value={ show }
									onChange={ setShow }
									options={ showOptions() }
								/>
								{ narrow && (
									<SelectControl
										__next40pxDefaultSize
										__nextHasNoMarginBottom
										label={ __(
											'Folder',
											'newspack-intelligence'
										) }
										value={ open?.collection_key ?? '' }
										onChange={ setChosen }
										options={ keyed.map( ( one ) => ( {
											label: sprintf(
												/* translators: 1: a folder's name, 2: the items it holds. */
												__(
													'%1$s (%2$d)',
													'newspack-intelligence'
												),
												one.name,
												one.items
											),
											value: one.collection_key,
										} ) ) }
									/>
								) }
							</div>
							{ narrow ? (
								open && column( open )
							) : (
								<div className="newspack-intelligence__folder-board">
									{ shownFolders.map( column ) }
								</div>
							) }
						</>
					);
				} }
			</AnswerBody>
			{ naming && (
				<NewFolder
					refusal={ refusalOfSend( create, sent ) }
					onCreate={ onCreate }
					onClose={ () => setNaming( false ) }
					handleRef={ nameDialog }
				/>
			) }
			<UndoSnackbar { ...writes.snackbar } />
		</Section>
	);
}
