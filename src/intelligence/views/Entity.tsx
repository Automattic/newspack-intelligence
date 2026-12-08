import { useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Button, DropdownMenu, TextControl } from '@wordpress/components';
import { chevronLeft, moreHorizontal } from '@wordpress/icons';
import { submitProps } from '@newspack-nodes/shared/utils/submitProps';
import {
	CLIENT_READS,
	ENTITY_READS,
	useIntelRead,
	useIntelWrite,
} from '../hooks/useIntelCommand';
import { unrecordedText, useEndClient } from '../hooks/useEndClient';
import { useDeferredWrite } from '../hooks/useDeferredWrite';
import { useHeld } from '../hooks/useHeld';
import { AnswerBody } from '../components/Answer';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import EditDrawer from '../components/EditDrawer';
import EndClientDialog from '../components/EndClientDialog';
import ChurnNote from '../components/ChurnNote';
import Refusal from '../components/Refusal';
import { SectionHeader } from '@newspack-nodes/shared/components/Section';
import UndoSnackbar from '../components/UndoSnackbar';
import { entityName, itemKey, shownDay, utcDay } from '../components/format';
import { word } from '../components/words';
import { EntityRecord, isEntityAnswer } from '../blocks/record';
import { editLayoutControl } from '@newspack-nodes/shared/composition/page';
import { PAGES } from '../layout/editMode';
import IntelligenceLayout from '../layout/IntelligenceLayout';
import type { ReactElement } from 'react';
import type { PageLayout } from '@newspack-nodes/shared/composition/page/ComposedLayout';
import type { CompositionAnswer } from '@newspack-nodes/shared/composition/useComposition';
import type { EntityAnswer } from '../blocks/record';
import type { ChurnNoteRecord } from '../components/ChurnNote';
import type { Vocabulary } from '../components/words';
import type { WatchTarget } from '../hooks/usePageRead';
import type { IntelActions } from '../layout/PageContext';

/** Names the view that opened the profile and returns to it. */
type Back = { label: string; onBack: () => void };

/**
 * The UTC year of a Unix time.
 *
 * @param ts Seconds since the epoch.
 * @return The year.
 */
const yearOf = ( ts: number ): string => utcDay( ts ).slice( 0, 4 );

/**
 * What an entity is, in words: a client since the year it became one, a
 * former client over the years it was one, else its type's word, and null
 * for an entity the graph holds no record of, which names no type.
 *
 * @param entity The record.
 * @return The type line.
 */
function typeLine( entity: EntityAnswer ): string | null {
	if ( entity.status ) {
		return sprintf(
			/* translators: 1: the client role's word, 2: the year it began. */
			__( '%1$s since %2$s', 'newspack-intelligence' ),
			word( 'roleWords', 'client' ),
			yearOf( entity.status.client_since )
		);
	}
	const former = entity.roles.some(
		( role ) => 'former_client' === role.role && 0 === role.to_ts
	);
	if ( ! former ) {
		return entity.type && word( 'typeWords', entity.type );
	}
	const held = entity.roles.filter(
		( role ) =>
			'client' === role.role &&
			0 !== role.to_ts &&
			role.from_ts !== role.to_ts
	);
	if ( 0 === held.length ) {
		return word( 'roleWords', 'former_client' );
	}
	return sprintf(
		/* translators: 1: the former client role's word, 2: the year it became a client, 3: the year it stopped. */
		__( '%1$s, %2$s to %3$s', 'newspack-intelligence' ),
		word( 'roleWords', 'former_client' ),
		yearOf( Math.min( ...held.map( ( role ) => role.from_ts ) ) ),
		yearOf( Math.max( ...held.map( ( role ) => role.to_ts ) ) )
	);
}

/**
 * The form keeping a client's churn-risk note: what puts it at risk, who
 * owns it, the next step and its day. Saving an empty text clears the note.
 *
 * @param props The note and the form's two answers.
 * @return The form.
 */
function NoteForm( {
	note,
	onSave,
	onCancel,
}: {
	/** The note it edits, or null. */
	note: ChurnNoteRecord | null;
	/** Sends the note. */
	onSave: ( note: ChurnNoteRecord ) => void;
	/** Closes the form. */
	onCancel: () => void;
} ): ReactElement {
	const [ draft, setDraft ] = useState( () => ( {
		text: note?.text ?? '',
		owner: note?.owner ?? '',
		next_step: note?.next_step ?? '',
		day: note?.day ?? '',
	} ) );
	/**
	 * One of the note's fields.
	 *
	 * @param name  The field.
	 * @param label Its label.
	 * @param type  Its input type.
	 * @return The control.
	 */
	const field = (
		name: keyof typeof draft,
		label: string,
		type: 'text' | 'date'
	): ReactElement => (
		<TextControl
			__next40pxDefaultSize
			__nextHasNoMarginBottom
			type={ type }
			label={ label }
			value={ draft[ name ] }
			onChange={ ( value ) => setDraft( { ...draft, [ name ]: value } ) }
		/>
	);
	const legend = __( 'Churn-risk note', 'newspack-intelligence' );
	return (
		<form
			className="newspack-intelligence__edit"
			role="group"
			aria-label={ legend }
			{ ...submitProps( () => onSave( draft ) ) }
		>
			<strong>{ legend }</strong>
			{ field(
				'text',
				__( 'What puts it at risk', 'newspack-intelligence' ),
				'text'
			) }
			{ field( 'owner', __( 'Owner', 'newspack-intelligence' ), 'text' ) }
			{ field(
				'next_step',
				__( 'Next step', 'newspack-intelligence' ),
				'text'
			) }
			{ field( 'day', __( 'By', 'newspack-intelligence' ), 'date' ) }
			<div className="newspack-intelligence__actions">
				<Button variant="primary" type="submit">
					{ __( 'Save note', 'newspack-intelligence' ) }
				</Button>
				<Button variant="tertiary" onClick={ onCancel }>
					{ __( 'Cancel', 'newspack-intelligence' ) }
				</Button>
			</div>
		</form>
	);
}

/**
 * The way back to the view that opened the profile.
 *
 * @param props The way back.
 * @return The link.
 */
function BackLink( {
	back,
}: {
	/** Names the view and returns to it. */
	back: Back;
} ): ReactElement {
	return (
		<Button
			variant="link"
			icon={ chevronLeft }
			className="newspack-intelligence__back"
			onClick={ back.onBack }
		>
			{ sprintf(
				/* translators: %s: the view that opened the profile. */
				__( 'Back to %s', 'newspack-intelligence' ),
				back.label
			) }
		</Button>
	);
}

/**
 * Entity: one entity's profile. Its header is fixed, so no layout can hide
 * it: the way back; the shared `SectionHeader`, the name with **Watch**, for a
 * curator **Edit**, the Edit drawer (`EditDrawer`), and ⋯ offering **Edit
 * layout** and, for a client, a churn-risk note at its end; the type line
 * and the entity's website; then the client's churn-risk note. Below the
 * header the page's profile layout renders, its blocks sharing the header's
 * one `entity` read (`EntityRecord`). Ending the client from the drawer asks
 * first (`EndClientDialog`), listing the churn reports the client's status
 * names; **Not about this client** rejects a report's link to the client
 * after the undo window. Every edit that lands
 * re-reads the record. A refused record reads as a profile not available.
 *
 * @param props The entity, the caller's role, the profile's layout and the
 *              page's handlers.
 * @return The view.
 */
export default function Entity( {
	entityKey,
	canTune,
	vocabulary,
	layout,
	back,
	onWatch,
	actions,
	onRestored,
}: {
	/** The entity shown. */
	entityKey: string;
	/** Whether to offer curation. */
	canTune: boolean;
	/** The ontology's closed lists. */
	vocabulary: Vocabulary;
	/** What the page data answered for the profile's context. */
	layout: PageLayout;
	/** Names the view that opened the profile and returns to it. */
	back: Back;
	/** Opens the watch form on a target. */
	onWatch: ( target: WatchTarget, name: string ) => void;
	/** What the blocks' rows open. */
	actions: Partial< IntelActions >;
	/** Takes the default a curator restored. */
	onRestored: ( layout: CompositionAnswer ) => void;
} ): ReactElement {
	const record = useIntelRead(
		'entity:record',
		'entity',
		[ entityKey ],
		isEntityAnswer
	);
	const recorded = record.answer;
	// The record lists its entity as a client while its status answers.
	const clients = useMemo(
		() =>
			recorded && {
				clients: recorded.status ? [ { entity_key: entityKey } ] : [],
			},
		[ recorded, entityKey ]
	);
	const churn = useEndClient(
		'entity:churn',
		{ ...record, answer: clients },
		'clients'
	);
	const { asking } = churn;
	// The record lists its churn reports while its status answers.
	const listed = useMemo(
		() =>
			recorded && {
				items: recorded.status?.churn_open
					? recorded.status.churn_items
					: [],
			},
		[ recorded ]
	);
	const reports = useHeld( { ...record, answer: listed }, 'items', itemKey );
	const deferred = useDeferredWrite();
	const rejectLink = useIntelWrite( 'reject_link', {
		dirties: ENTITY_READS,
		scope: 'entity:churn:reject_link',
		onRefused: reports.refused,
	} );
	const evidence = ( reports.read.answer?.items ?? [] ).filter(
		( item ) =>
			! deferred.hidden.has( item.item_key ) &&
			! deferred.hidden.has( entityKey )
	);
	const notAbout = ( key: string, items: typeof evidence, name: string ) =>
		deferred.defer(
			key,
			() =>
				items.forEach( ( item ) =>
					reports.hold( item.item_key, null, () =>
						rejectLink.run( {
							item: item.item_key,
							entity: entityKey,
						} )
					)
				),
			sprintf(
				/* translators: %s: the client's name. */
				__( 'Removed the link to %s.', 'newspack-intelligence' ),
				name
			)
		);
	const [ noting, setNoting ] = useState( false );
	const noteChurn = useIntelWrite( 'note_churn', {
		dirties: CLIENT_READS,
		refresh: () => setNoting( false ),
	} );
	const addName = useIntelWrite( 'add_name', { dirties: CLIENT_READS } );
	const addIdentifier = useIntelWrite( 'add_identifier', {
		dirties: CLIENT_READS,
	} );
	const assertRole = useIntelWrite( 'assert_role', {
		dirties: CLIENT_READS,
	} );
	const endRole = useIntelWrite( 'end_role', { dirties: CLIENT_READS } );
	const refusals = [
		addName,
		addIdentifier,
		assertRole,
		endRole,
		rejectLink,
		noteChurn,
	]
		.map( ( write ) => write.refusal )
		.concat(
			churn.refused,
			churn.unrecorded && unrecordedText( churn.unrecorded )
		);

	if ( record.error ) {
		return (
			<div className="newspack-intelligence__view">
				<p className="newspack-nodes-empty-state">
					{ __(
						'This profile is not available to you, or it no longer exists.',
						'newspack-intelligence'
					) }{ ' ' }
					<BackLink back={ back } />
				</p>
			</div>
		);
	}

	const ask = ( entity: EntityAnswer ) => () =>
		churn.ask( { entity_key: entityKey, name: entityName( entity ) } );

	return (
		<EntityRecord.Provider value={ record }>
			<div className="newspack-intelligence__view">
				<header className="newspack-intelligence__profile-head">
					<BackLink back={ back } />
					<AnswerBody
						read={ record }
						skeleton={ <Skeleton shape="line" count={ 2 } /> }
					>
						{ ( entity ) => {
							const note = entity.status?.churn_note ?? null;
							const editNote = canTune
								? () => setNoting( true )
								: null;
							const shownNote = note && (
								<ChurnNote note={ note } onEdit={ editNote } />
							);
							const domains = entity.identifiers.filter(
								( id ) => 'domain' === id.kind
							);
							const typed = typeLine( entity );
							return (
								<>
									<SectionHeader
										title={ entityName( entity ) }
										actions={
											<>
												<button
													type="button"
													className="button"
													onClick={ () =>
														onWatch(
															{
																kind: 'entity',
																key: entityKey,
															},
															entityName( entity )
														)
													}
												>
													{ __(
														'Watch',
														'newspack-intelligence'
													) }
												</button>
												{ canTune && (
													<EditDrawer
														entity={ entity }
														vocabulary={
															vocabulary
														}
														writes={ {
															addName,
															addIdentifier,
															assertRole,
															endRole,
														} }
														onEndClient={ ask(
															entity
														) }
													/>
												) }
												{ canTune && (
													<DropdownMenu
														icon={ moreHorizontal }
														label={ __(
															'Profile actions',
															'newspack-intelligence'
														) }
														toggleProps={ {
															size: 'compact',
														} }
														controls={ [
															editLayoutControl(
																{
																	page: 'entity',
																	entity_key:
																		entityKey,
																},
																PAGES
															),
															...( entity.status &&
															! note
																? [
																		{
																			title: __(
																				'Add a churn-risk note',
																				'newspack-intelligence'
																			),
																			onClick:
																				() =>
																					setNoting(
																						true
																					),
																		},
																  ]
																: [] ),
														] }
													/>
												) }
											</>
										}
									/>
									<p className="newspack-intelligence__type-line">
										{ typed && (
											<span className="newspack-nodes-status-badge is-pill">
												{ typed }
											</span>
										) }
										{ domains.map( ( id ) => (
											<span key={ id.value }>
												{ `${ word(
													'identifierWords',
													id.kind
												) } ${ id.value }` }
											</span>
										) ) }
									</p>
									{ shownNote }
									{ noting && (
										<NoteForm
											note={ note }
											onCancel={ () =>
												setNoting( false )
											}
											onSave={ ( draft ) =>
												noteChurn.run( {
													entity: entityKey,
													...draft,
												} )
											}
										/>
									) }
									{ refusals.map( ( refusal, i ) => (
										<Refusal key={ i } error={ refusal } />
									) ) }
								</>
							);
						} }
					</AnswerBody>
				</header>

				{ asking && (
					<EndClientDialog
						name={ asking.name }
						evidence={ evidence.map( ( item ) => ( {
							...item,
							source: word( 'sourceWords', item.source ),
							day: shownDay( item.day ),
							role: 'subject',
						} ) ) }
						onEnd={ churn.end }
						onNotAbout={
							0 < evidence.length
								? () => {
										churn.cancel();
										notAbout(
											entityKey,
											evidence,
											asking.name
										);
								  }
								: undefined
						}
						onClose={ churn.cancel }
					/>
				) }
				{ deferred.latest ? (
					<UndoSnackbar
						latest={ deferred.latest }
						onUndo={ deferred.undo }
					/>
				) : (
					<UndoSnackbar latest={ churn.ended } />
				) }

				<IntelligenceLayout
					layout={ layout }
					onRestored={ onRestored }
					page={ {
						page: 'entity',
						lens_key: null,
						entity_key: entityKey,
						since: null,
						actions,
					} }
				/>
			</div>
		</EntityRecord.Provider>
	);
}
