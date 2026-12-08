import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	CheckboxControl,
	DropdownMenu,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { moreHorizontal } from '@wordpress/icons';
import Modal, { ModalHeader } from '@newspack-nodes/shared/components/Modal';
import useNarrow from '@newspack-nodes/shared/hooks/useNarrow';
import { primaryButtonClass } from '@newspack-nodes/shared/utils/buttonClass';
import {
	LENS_READS,
	refusalOfSend,
	useIntelWrite,
} from '../hooks/useIntelCommand';
import { useHeld } from '../hooks/useHeld';
import { usePageRead } from '../hooks/usePageRead';
import { useReturnFocus } from '../hooks/useReturnFocus';
import { AnswerBody } from '../components/Answer';
import ListField from '../components/ListField';
import ListPicker from '../components/ListPicker';
import { SectionHeader } from '@newspack-nodes/shared/components/Section';
import Invitation from '@newspack-nodes/shared/components/Invitation';
import { word } from '../components/words';
import Refusal from '../components/Refusal';
import { isSend } from '../components/format';
import {
	draftArgs,
	draftLens,
	lensDraft,
	listOf,
	newLens,
} from '../components/lensDraft';
import { editLayoutControl } from '@newspack-nodes/shared/composition/page';
import { PAGES } from '../layout/editMode';
import IntelligenceLayout from '../layout/IntelligenceLayout';
import type { MutableRefObject, ReactElement } from 'react';
import type { PageLayout } from '@newspack-nodes/shared/composition/page/ComposedLayout';
import type { CompositionAnswer } from '@newspack-nodes/shared/composition/useComposition';
import type { DialogHandle } from '@newspack-nodes/shared/hooks/useDialog';
import type { DraftLens } from '../components/lensDraft';
import type { Vocabulary, WordMap } from '../components/words';
import type { AnswerRead } from '../hooks/useIntelCommand';
import type { Lens as SavedLens, WatchTarget } from '../hooks/usePageRead';
import type { IntelActions } from '../layout/PageContext';

/**
 * A view held from its save until a read lists it: its draft, which counts
 * nothing, and its listed text before the save, null for a new view.
 */
type HeldLens = DraftLens & { before: string | null };

/** A view listed or held. */
type ShownLens = SavedLens | HeldLens;

/** The views shown: each one `lenses` lists, and each one held. */
type ShownLenses = { lenses: ShownLens[]; available: boolean };

/** The view chosen, null for the first listed. */
type Opened = { key: string | null };

/** A select's option. */
type Option = { label: string; value: string };

/** No view chosen, so the first listed opens. */
export const CLOSED_LENS: Opened = { key: null };

/** The look-back spans the form offers, in days. */
const LOOK_BACK_DAYS = [ 7, 14, 30, 60, 90, 180, 365 ];

/**
 * A listed lens's key.
 *
 * @param lens The lens.
 * @return Its key.
 */
const lensKey = ( lens: ShownLens ): string => lens.lens_key;

/**
 * A select's options over a closed list, each by its word, led by the
 * choice setting none.
 *
 * @param values The list.
 * @param map    The vocabulary map wording it.
 * @return The options.
 */
const choicesOf = ( values: string[], map: WordMap ): Option[] => [
	{ label: __( 'Not set', 'newspack-intelligence' ), value: '' },
	...values.map( ( value ) => ( { label: word( map, value ), value } ) ),
];

/**
 * The look-back options, "%d days" each, the draft's own among them.
 *
 * @param days The draft's days, '' for none.
 * @return The options.
 */
const lookBackOf = ( days: string ): Option[] => [
	{ label: __( 'Not set', 'newspack-intelligence' ), value: '' },
	...[
		...new Set( [
			...LOOK_BACK_DAYS,
			...( days ? [ Number( days ) ] : [] ),
		] ),
	]
		.sort( ( a, b ) => a - b )
		.map( ( n ) => ( {
			label: sprintf(
				/* translators: %d: how many days a view looks back. */
				_n( '%d day', '%d days', n, 'newspack-intelligence' ),
				n
			),
			value: String( n ),
		} ) ),
];

/**
 * What a view's rail entry says of its week: the items it admits from the
 * last seven days, or nothing for a view held until it saves, which counts
 * nothing.
 *
 * @param lens The view.
 * @return The count, null for a held view.
 */
const newCount = ( lens: ShownLens ): string | null =>
	'week_items' in lens
		? sprintf(
				/* translators: %d: items the view admits from the last seven days. */
				__( '%d new', 'newspack-intelligence' ),
				lens.week_items
		  )
		: null;

/**
 * The one dialog a curator saves a view with, a new one or the one open:
 * its name and what it is for, then every filter. A filter left blank is
 * left out, so the view does not set it; the key derives from the name and
 * is never shown. Cancel, and Escape in a list picker once its list is
 * closed, close it through `handleRef`, as Lens does once the save lands,
 * each playing the dialog's exit.
 *
 * @param props The draft, the vocabulary, the last refusal and the dialog's
 *              handlers.
 * @return The dialog.
 */
function LensForm( {
	initial,
	vocabulary,
	refusal,
	onSave,
	onCancel,
	handleRef,
}: {
	/** The draft it opens on. */
	initial: Record< string, string >;
	/** The ontology's closed lists. */
	vocabulary: Vocabulary;
	/** Why the last save was refused. */
	refusal: string | null;
	/** Sends the draft. */
	onSave: ( draft: Record< string, string > ) => void;
	/** Closes the dialog unsent. */
	onCancel: () => void;
	/** Takes the dialog's animated close. */
	handleRef: MutableRefObject< DialogHandle | null >;
} ): ReactElement {
	const close = () => handleRef.current?.close();
	const [ draft, setDraft ] = useState( initial );
	const field = ( name: string ) => ( {
		value: draft[ name ],
		onChange: ( value: string ) =>
			setDraft( { ...draft, [ name ]: value } ),
		__next40pxDefaultSize: true,
	} );
	const tiers = listOf( draft.tier );
	return (
		<Modal
			className="newspack-intelligence__edit"
			onClose={ onCancel }
			handleRef={ handleRef }
			onSubmit={ () => onSave( draft ) }
		>
			<ModalHeader
				title={
					initial.key
						? sprintf(
								/* translators: %s: the view's name. */
								__( 'Edit %s', 'newspack-intelligence' ),
								initial.name
						  )
						: __( 'New team view', 'newspack-intelligence' )
				}
				closeLabel={ __( 'Close', 'newspack-intelligence' ) }
			/>
			<Refusal error={ refusal } />
			<TextControl
				label={ __( 'Name', 'newspack-intelligence' ) }
				{ ...field( 'name' ) }
			/>
			<TextControl
				label={ __( 'What it is for', 'newspack-intelligence' ) }
				{ ...field( 'description' ) }
			/>
			<ListPicker
				onEscape={ close }
				label={ __( 'Kinds of news', 'newspack-intelligence' ) }
				map="kindWords"
				values={ vocabulary.itemKinds }
				{ ...field( 'kind' ) }
			/>
			<ListField
				label={ __( 'Topics', 'newspack-intelligence' ) }
				placeholder="topic:local-news"
				{ ...field( 'topic' ) }
			/>
			<ListPicker
				onEscape={ close }
				label={ __( 'About', 'newspack-intelligence' ) }
				map="roleWords"
				values={ vocabulary.roles }
				{ ...field( 'role' ) }
			/>
			<ListPicker
				onEscape={ close }
				label={ __( 'Sources', 'newspack-intelligence' ) }
				map="sourceWords"
				values={ null }
				{ ...field( 'source' ) }
			/>
			<TextControl
				label={ __( 'Client or company', 'newspack-intelligence' ) }
				{ ...field( 'entity' ) }
			/>
			<SelectControl
				label={ __( 'Look back', 'newspack-intelligence' ) }
				options={ lookBackOf( draft.days ) }
				{ ...field( 'days' ) }
			/>
			<SelectControl
				label={ __( 'Chart by', 'newspack-intelligence' ) }
				options={ choicesOf( vocabulary.trendAxes, 'axisWords' ) }
				{ ...field( 'by' ) }
			/>
			<SelectControl
				label={ __( 'Group by', 'newspack-intelligence' ) }
				options={ choicesOf( vocabulary.buckets, 'spanWords' ) }
				{ ...field( 'bucket' ) }
			/>
			<fieldset className="newspack-intelligence__choices">
				<legend>
					{ __( 'Include items that are', 'newspack-intelligence' ) }
				</legend>
				{ vocabulary.tiers.map( ( tier ) => (
					<CheckboxControl
						key={ tier }
						label={ word( 'tierWords', tier ) }
						checked={ tiers.includes( tier ) }
						onChange={ ( on ) =>
							setDraft( {
								...draft,
								tier: vocabulary.tiers
									.filter( ( one ) =>
										one === tier
											? on
											: tiers.includes( one )
									)
									.join( ', ' ),
							} )
						}
					/>
				) ) }
			</fieldset>
			<div className="newspack-nodes-modal__actions">
				<button type="button" className="button" onClick={ close }>
					{ __( 'Cancel', 'newspack-intelligence' ) }
				</button>
				<button type="submit" className={ primaryButtonClass() }>
					{ __( 'Save view', 'newspack-intelligence' ) }
				</button>
			</div>
		</Modal>
	);
}

/**
 * The dialog asking before a view is removed. Remove view and Cancel each
 * play the dialog's exit first.
 *
 * @param props The view's name and the dialog's two answers.
 * @return The dialog.
 */
function RemoveDialog( {
	name,
	onRemove,
	onCancel,
}: {
	/** The view's name. */
	name: string;
	/** Removes it. */
	onRemove: () => void;
	/** Keeps it. */
	onCancel: () => void;
} ): ReactElement {
	const handle = useRef< DialogHandle >( null );
	const asked = sprintf(
		/* translators: %s: the view's name. */
		__(
			'Remove the %s view? Watches that follow it will stop.',
			'newspack-intelligence'
		),
		name
	);
	return (
		<Modal ariaLabel={ asked } onClose={ onCancel } handleRef={ handle }>
			<p>{ asked }</p>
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
					onClick={ () => handle.current?.closeWith( onRemove ) }
				>
					{ __( 'Remove view', 'newspack-intelligence' ) }
				</button>
			</div>
		</Modal>
	);
}

/**
 * The views to pick from: a rail of each with what is new in it this week,
 * or below 600 px a select.
 *
 * @param props The views, the one open and how to open another.
 * @return The rail.
 */
function Rail( {
	lenses,
	open,
	onPick,
}: {
	/** The views listed, and those held. */
	lenses: ShownLens[];
	/** The key of the view open. */
	open: string;
	/** Opens a view. */
	onPick: ( key: string ) => void;
} ): ReactElement {
	const narrow = useNarrow();
	if ( narrow ) {
		return (
			<SelectControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Team view', 'newspack-intelligence' ) }
				value={ open }
				options={ lenses.map( ( lens ) => {
					const count = newCount( lens );
					return {
						label:
							null === count
								? lens.name
								: sprintf(
										/* translators: 1: the view's name, 2: what is new in it this week. */
										__(
											'%1$s, %2$s',
											'newspack-intelligence'
										),
										lens.name,
										count
								  ),
						value: lens.lens_key,
					};
				} ) }
				onChange={ onPick }
			/>
		);
	}
	return (
		<nav
			className="newspack-intelligence__rail"
			aria-label={ __( 'Team views', 'newspack-intelligence' ) }
		>
			<ul>
				{ lenses.map( ( lens ) => {
					const count = newCount( lens );
					return (
						<li key={ lens.lens_key }>
							<button
								type="button"
								className="newspack-intelligence__rail-item"
								aria-current={
									open === lens.lens_key || undefined
								}
								onClick={ () => onPick( lens.lens_key ) }
							>
								<span>{ lens.name }</span>
								{ null !== count && (
									<>
										{ ' ' }
										<span className="newspack-nodes-status is-muted">
											{ count }
										</span>
									</>
								) }
							</button>
						</li>
					);
				} ) }
			</ul>
		</nav>
	);
}

/**
 * Team views: every view in a rail, the one open under its fixed header,
 * which offers every reader **Watch**, and a curator **Edit** and a menu
 * holding **Remove view…** and **Edit layout**; below it the team view
 * layout, its blocks reading the view open. One dialog saves a new view or
 * the one open, and removing one asks first. A save shows its view and a
 * removal takes its view out from the moment each is sent, until a read of
 * `lenses` reflects it, since the projector records it seconds after it
 * lands; a refusal puts the view back. With none chosen, the first opens.
 *
 * @param props The caller's role, the view chosen, the team view's layout
 *              and the page's handlers.
 * @return The view.
 */
export default function Lens( {
	canTune,
	vocabulary,
	opened,
	onOpen,
	onWatch,
	layout,
	actions,
	onRestored,
}: {
	/** Whether to offer curation. */
	canTune: boolean;
	/** The ontology's closed lists. */
	vocabulary: Vocabulary;
	/** The view chosen. */
	opened: Opened;
	/** Chooses a view. */
	onOpen: ( opened: Opened ) => void;
	/** Opens the watch form on a target. */
	onWatch: ( target: WatchTarget, name: string ) => void;
	/** What the page data answered for the team view's context. */
	layout: PageLayout;
	/** What the blocks' rows open. */
	actions: Partial< IntelActions >;
	/** Takes the default a curator restored. */
	onRestored: ( layout: CompositionAnswer ) => void;
} ): ReactElement {
	const lists = vocabulary.lensLists;
	const [ editing, setEditing ] = useState< Record< string, string > | null >(
		null
	);
	const [ removing, setRemoving ] = useState< ShownLens | null >( null );
	const list: AnswerRead< ShownLenses > = usePageRead( 'lenses' );
	/**
	 * A lens as its form's text, its key aside, since the server slugs a new one.
	 *
	 * @param one A lens, listed or held.
	 * @return The text.
	 */
	const textOf = useCallback(
		( one: ShownLens ): string => {
			const { key, ...draft } = lensDraft( one, lists );
			return JSON.stringify( draft );
		},
		[ lists ]
	);
	// Reflected once listed as sent, or listed changed since the send.
	const matches = useCallback(
		( listed: ShownLens, held: HeldLens ) => {
			const shown = textOf( listed );
			if ( shown === textOf( held ) ) {
				return true;
			}
			return null === held.before
				? listed.name === held.name
				: listed.lens_key === held.lens_key && shown !== held.before;
		},
		[ textOf ]
	);
	const lenses = useHeld( list, 'lenses', lensKey, matches );
	const lensForm = useRef< DialogHandle >( null );
	const save = useIntelWrite( 'save_lens', {
		dirties: LENS_READS,
		refresh: ( answer, tokens ) =>
			isSend( tokens, sent ) && lensForm.current?.close(),
		onRefused: lenses.refused,
	} );
	const remove = useIntelWrite( 'remove_lens', {
		dirties: LENS_READS,
		refresh: () => onOpen( CLOSED_LENS ),
		onRefused: lenses.refused,
	} );
	const newView = () => setEditing( newLens( lists ) );
	// The tokens the open dialog's last save answered; a closed one forgets.
	const [ sent, setSent ] = useState< string[] | null >( null );
	useEffect( () => {
		if ( null === editing ) {
			setSent( null );
		}
	}, [ editing ] );
	const newViewButton = useRef< HTMLButtonElement >( null );
	useReturnFocus( null !== editing, newViewButton );
	const listed = lenses.read.answer?.lenses ?? [];
	const lens =
		listed.find( ( one ) => one.lens_key === opened.key ) ?? listed[ 0 ];

	return (
		<div className="newspack-intelligence__view">
			<SectionHeader
				title={ __( 'Team views', 'newspack-intelligence' ) }
				description={ __(
					'Saved views for each team, with what moved this week.',
					'newspack-intelligence'
				) }
				actions={
					canTune && (
						<button
							type="button"
							className="button"
							ref={ newViewButton }
							onClick={ newView }
						>
							{ __( 'New view', 'newspack-intelligence' ) }
						</button>
					)
				}
			/>
			<Refusal error={ remove.refusal } />
			<AnswerBody
				read={ lenses.read }
				rows="lenses"
				empty={
					canTune ? (
						<Invitation
							text={ __(
								'No team views yet. A view saves a set of filters and charts what moves inside it.',
								'newspack-intelligence'
							) }
							label={ __( 'New view', 'newspack-intelligence' ) }
							onClick={ newView }
						/>
					) : (
						__(
							'No team views yet. A view saves a set of filters and charts what moves inside it.',
							'newspack-intelligence'
						)
					)
				}
			>
				{ ( answer ) => (
					<div className="newspack-intelligence__lens-page">
						<Rail
							lenses={ answer.lenses }
							open={ lens.lens_key }
							onPick={ ( key ) => onOpen( { key } ) }
						/>
						<div className="newspack-intelligence__lens-main">
							<SectionHeader
								title={ lens.name }
								description={ lens.description }
								actions={
									<>
										<button
											type="button"
											className="button"
											onClick={ () =>
												onWatch(
													{
														kind: 'lens',
														key: lens.lens_key,
													},
													lens.name
												)
											}
										>
											{ __(
												'Watch',
												'newspack-intelligence'
											) }
										</button>
										{ canTune && (
											<>
												<button
													type="button"
													className="button"
													onClick={ () =>
														setEditing(
															lensDraft(
																lens,
																lists
															)
														)
													}
												>
													{ __(
														'Edit',
														'newspack-intelligence'
													) }
												</button>
												<DropdownMenu
													icon={ moreHorizontal }
													label={ __(
														'Team view actions',
														'newspack-intelligence'
													) }
													toggleProps={ {
														size: 'small',
													} }
													controls={ [
														{
															title: __(
																'Remove view…',
																'newspack-intelligence'
															),
															onClick: () =>
																setRemoving(
																	lens
																),
														},
														editLayoutControl(
															{
																page: 'lens',
																lens_key:
																	lens.lens_key,
															},
															PAGES
														),
													] }
												/>
											</>
										) }
									</>
								}
							/>
							<IntelligenceLayout
								key={ JSON.stringify( lens.filters ) }
								layout={ layout }
								onRestored={ onRestored }
								page={ {
									page: 'lens',
									lens_key: lens.lens_key,
									entity_key: null,
									since: null,
									actions,
								} }
							/>
						</div>
					</div>
				) }
			</AnswerBody>
			{ editing && (
				<LensForm
					initial={ editing }
					vocabulary={ vocabulary }
					refusal={ refusalOfSend( save, sent ) }
					onSave={ ( draft ) => {
						const was = listed.find(
							( one ) => draft.key && draft.key === one.lens_key
						);
						lenses.hold(
							draft.key || draft.name,
							{
								...draftLens(
									{ ...draft, key: draft.key || draft.name },
									lists
								),
								before: was ? textOf( was ) : null,
							},
							() => {
								const tokens = save.run(
									draftArgs( draft, lists )
								);
								setSent( tokens );
								return tokens;
							}
						);
					} }
					onCancel={ () => setEditing( null ) }
					handleRef={ lensForm }
				/>
			) }
			{ removing && (
				<RemoveDialog
					name={ removing.name }
					onRemove={ () => {
						setRemoving( null );
						lenses.hold( removing.lens_key, null, () =>
							remove.run( { key: removing.lens_key } )
						);
					} }
					onCancel={ () => setRemoving( null ) }
				/>
			) }
		</div>
	);
}
