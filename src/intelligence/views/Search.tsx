import { Button, SelectControl } from '@wordpress/components';
import { DataViews } from '@wordpress/dataviews';
import { useContext, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import useNarrow from '@newspack-nodes/shared/hooks/useNarrow';
import { useIntelRead } from '../hooks/useIntelCommand';
import { usePageRead } from '../hooks/usePageRead';
import { CanManage } from '../components/Answer';
import Unread from '@newspack-nodes/shared/components/Unread';
import AskBox from '../components/AskBox';
import EntityPicker from '../components/EntityPicker';
import ItemList from '../components/ItemList';
import type { ItemField } from '../components/ItemList';
import Section, {
	SectionHeader,
} from '@newspack-nodes/shared/components/Section';
import Invitation from '@newspack-nodes/shared/components/Invitation';
import Sheet from '../components/Sheet';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import { daysSince, lensDraft, listOf } from '../components/lensDraft';
import { pageFormat } from '../components/format';
import { word, words } from '../components/words';
import { namedView, searchViewOf, viewToArgs } from './searchView';
import { isItem } from '../components/ItemRow';
import {
	arrayOf,
	isBoolean,
	isNumber,
	oneOf,
	shaped,
} from '@newspack-nodes/runtime/guards';
import type { ReactElement } from 'react';
import type { Filter } from '@wordpress/dataviews';
import type { DialogHandle } from '@newspack-nodes/shared/hooks/useDialog';
import type { HeldAsk } from '../components/AskBox';
import type { ItemsAnswer, SaveItem } from '../components/ItemRow';
import type {
	IntelData,
	LensList,
	Vocabulary,
	WordMap,
} from '../components/words';
import type { Lens } from '../hooks/usePageRead';
import type { SearchView } from './searchView';

/**
 * What `search` answers ungrouped (`Graph_Query::search()`): a page of
 * items, every match's count, and the order it read them in.
 */
type SearchAnswer = ItemsAnswer & { sort: 'importance' | 'time' };

const isSearchAnswer = shaped< SearchAnswer >( {
	items: arrayOf( isItem ),
	total: isNumber,
	available: isBoolean,
	sort: oneOf( 'importance', 'time' ),
} );

/** The list filters picked from a closed list, by option, each by the map wording it. */
const PICKED: Record< string, WordMap > = {
	kind: 'kindWords',
	role: 'roleWords',
	source: 'sourceWords',
};

/** The list filters DataViews shows beside the words, never behind "Add filter". */
const PRIMARY = [ 'lens', 'kind' ];

/** The skeleton rows that stand in for a first page still owed. */
const SKELETON_ROWS = 5;

/**
 * What each list filter is called, by option.
 *
 * @return The labels.
 */
const listLabels = (): Record< string, string > => ( {
	kind: __( 'Kind of news', 'newspack-intelligence' ),
	topic: __( 'Topics', 'newspack-intelligence' ),
	role: __( 'About', 'newspack-intelligence' ),
	source: __( 'Sources', 'newspack-intelligence' ),
} );

/**
 * A list filter's comma-separated values as shown: each picked one by its
 * word, a typed one as given.
 *
 * @param option The filter.
 * @param text   Its values, comma-separated.
 * @return The values shown.
 */
const shownList = ( option: string, text: string ): string =>
	PICKED[ option ]
		? listOf( text )
				.map( ( one ) => word( PICKED[ option ], one ) )
				.join( ', ' )
		: text;

/**
 * The value a view's filter on `field` holds, or undefined.
 *
 * @param view  The view.
 * @param field The filter's field.
 * @return The value.
 */
const filterValue = ( view: SearchView, field: string ) =>
	view.filters.find( ( one ) => one.field === field )?.value;

/**
 * Whether a filter holds a value that narrows the search.
 *
 * @param filter The filter.
 * @return Whether it does.
 */
const narrows = ( {
	value,
}: {
	/** Its value. */
	value?: unknown;
} ): boolean =>
	undefined !== value &&
	'' !== value &&
	! ( Array.isArray( value ) && 0 === value.length );

/**
 * The view on its first page with `field`'s filter an `is` of `value`, or
 * without it for a blank one.
 *
 * @param view  The view.
 * @param field The filter's field.
 * @param value The value.
 * @return The view.
 */
const withIs = (
	view: SearchView,
	field: string,
	value: string
): SearchView => ( {
	...view,
	page: 1,
	filters: [
		...view.filters.filter( ( one ) => one.field !== field ),
		...( value
			? [ { field, operator: 'is', value } satisfies Filter ]
			: [] ),
	],
} );

/**
 * The fields DataViews filters by: the team view, each list, a closed one
 * offering its words and a free one typed, and the days.
 *
 * @param lists  The lens's list filters.
 * @param lenses The team views.
 * @return The fields.
 */
function filterFields( lists: LensList[], lenses: Lens[] ): ItemField[] {
	const labels = listLabels();
	const elements = ( option: string, values: string[] | null ) => {
		const shown = words( PICKED[ option ] );
		return ( values ?? Object.keys( shown ) ).map( ( value ) => ( {
			value,
			label: shown[ value ],
		} ) );
	};
	return (
		[
			{
				id: 'lens',
				label: __( 'Team view', 'newspack-intelligence' ),
				elements: lenses.map( ( lens ) => ( {
					value: lens.lens_key,
					label: lens.name,
				} ) ),
				filterBy: { operators: [ 'is' ] },
			},
			...lists.map(
				( { option, values } ): ItemField =>
					PICKED[ option ]
						? {
								id: option,
								label: labels[ option ],
								elements: elements( option, values ),
								filterBy: { operators: [ 'isAny' ] },
						  }
						: {
								id: option,
								label: labels[ option ],
								type: 'text',
								filterBy: { operators: [ 'is' ] },
						  }
			),
			{
				id: 'day',
				label: __( 'Dates', 'newspack-intelligence' ),
				type: 'date',
				filterBy: { operators: [ 'between', 'afterInc', 'beforeInc' ] },
			},
		] satisfies ItemField[]
	 ).map(
		( field ): ItemField => ( {
			...field,
			filterBy: {
				...field.filterBy,
				isPrimary: PRIMARY.includes( field.id ),
			},
			enableHiding: false,
			enableSorting: false,
		} )
	);
}

/**
 * Every filter a lens searches with, read-only: each list, its entity, its
 * rolling days and its tiers, a filter it leaves unset reading as any; and,
 * when it names tiers, that editing it as one's own search drops them.
 *
 * @param props The lens and its list filters.
 * @return The filters.
 */
function LensRuns( {
	lens,
	lists,
}: {
	/** The lens picked. */
	lens: Lens;
	/** The lens's list filters. */
	lists: LensList[];
} ): ReactElement {
	const text = lensDraft( lens, lists );
	const labels = listLabels();
	const days = Number( text.days );
	const rows = [
		...lists.map( ( { option } ) => [
			labels[ option ],
			shownList( option, text[ option ] ),
		] ),
		[ __( 'Client or company', 'newspack-intelligence' ), text.entity ],
		[
			__( 'Look back', 'newspack-intelligence' ),
			'' === text.days
				? ''
				: sprintf(
						/* translators: %d: how many days the team view reads. */
						_n(
							'%d day',
							'%d days',
							days,
							'newspack-intelligence'
						),
						days
				  ),
		],
		[
			__( 'Include items that are', 'newspack-intelligence' ),
			listOf( text.tier )
				.map( ( tier ) => word( 'tierWords', tier ) )
				.join( ', ' ),
		],
	];
	return (
		<div
			className="newspack-intelligence__runs"
			role="group"
			aria-label={ sprintf(
				/* translators: %s: the lens's name. */
				__( '%s searches with', 'newspack-intelligence' ),
				lens.name
			) }
		>
			<dl>
				{ rows.map( ( [ label, value ] ) => (
					<div key={ label }>
						<dt className="newspack-nodes-status is-muted">
							{ label }
						</dt>
						<dd>
							{ value || __( 'Any', 'newspack-intelligence' ) }
						</dd>
					</div>
				) ) }
			</dl>
			{ '' !== text.tier && (
				<p className="newspack-nodes-status is-muted">
					{ __(
						'A search reads every tier you may read, so editing drops this team view’s tiers.',
						'newspack-intelligence'
					) }
				</p>
			) }
		</div>
	);
}

/**
 * The client or company, picked by name: a name picked searches its key at
 * once, and typed text alone searches nothing. The box shows the view's
 * entity, so a filter removed elsewhere empties it. Escape while its list is
 * closed goes to `onEscape`.
 *
 * @param props The view and its handlers.
 * @return The field.
 */
function EntityFilter( {
	view,
	onChangeView,
	onEscape,
}: {
	/** The view. */
	view: SearchView;
	/** Moves the view. */
	onChangeView: ( view: SearchView ) => void;
	/** Takes Escape while the list is closed. */
	onEscape: () => void;
} ): ReactElement {
	return (
		<EntityPicker
			label={ __( 'Client or company', 'newspack-intelligence' ) }
			value={ filterValue( view, 'entity' ) ?? '' }
			onChange={ ( key ) =>
				onChangeView( withIs( view, 'entity', key ) )
			}
			onEscape={ onEscape }
		/>
	);
}

/**
 * How many items the answer counts, in the order it read them, and the
 * order to read them in.
 *
 * @param props The answer and the view it moves.
 * @return The count and the order.
 */
function Count( {
	answer,
	view,
	onChangeView,
}: {
	/** The `search` answer. */
	answer: SearchAnswer;
	/** The view. */
	view: SearchView;
	/** Moves the view. */
	onChangeView: ( view: SearchView ) => void;
} ): ReactElement {
	const total = pageFormat( Intl.NumberFormat ).format( answer.total );
	return (
		<div className="newspack-intelligence__count-row">
			<p className="newspack-intelligence__count">
				{ 'time' === answer.sort
					? sprintf(
							/* translators: %s: how many items match. */
							_n(
								'%s item, newest first',
								'%s items, newest first',
								answer.total,
								'newspack-intelligence'
							),
							total
					  )
					: sprintf(
							/* translators: %s: how many items match. */
							_n(
								'%s item, most important first',
								'%s items, most important first',
								answer.total,
								'newspack-intelligence'
							),
							total
					  ) }
			</p>
			<SelectControl< string >
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				labelPosition="side"
				label={ __( 'Sort', 'newspack-intelligence' ) }
				value={ view.sort?.field ?? answer.sort }
				options={ [
					{
						label: __( 'Importance', 'newspack-intelligence' ),
						value: 'importance',
					},
					{
						label: __( 'Newest', 'newspack-intelligence' ),
						value: 'time',
					},
				] }
				onChange={ ( field ) =>
					onChangeView( {
						...view,
						page: 1,
						sort: { field, direction: 'desc' },
					} )
				}
			/>
		</div>
	);
}

/**
 * Search: the Ask box, then "Find items", the readable items matching the
 * view a page at a time, through DataViews. Its words are DataViews'
 * search; Team view and Kind of news stand beside them and every other list
 * and the days wait behind "Add filter", with "Reset" clearing them; the
 * client or company is picked by name beside the filters; and when the page
 * is narrow every filter sits in a sheet that "Filters (%d)" opens. The
 * count reads the server's total in the order it read, which Sort switches.
 * A team view picked shows every filter it searches with, read-only, and
 * "Edit as my own search" copies them into the view, its days as the day
 * they start from and without its tiers, and drops the team view. While a
 * page is owed, the answer the read remembers for it stands in, dimmed, else
 * placeholder rows; a refused read shows none. The page holds the view, so it
 * outlives a visit to another view.
 *
 * It stands under the shared header, its Ask box a plain part of the page
 * under it and "Find items" its first section. The Ask box is the `ask`
 * block's component at the block's declared defaults, which the page data
 * carries, whatever any layout holds, and the refusal of a declaration set
 * Composition refuses in its place; it
 * plans its own searches and never reads the view, and its "Search for
 * these words" and "Show the items" open these results on the filters they
 * name.
 *
 * @param props The view searched, the Ask box's copy and ask, the vocabulary
 *              and the rows' handlers.
 * @return The view.
 */
export default function Search( {
	ask,
	view,
	onChangeView,
	vocabulary,
	onOpenEntity,
	onSave,
	canTune,
	asked,
	onAsked,
}: {
	/**
	 * The ask block's declared defaults, its Ask box's copy, or the refusal of
	 * the declaration set that stands where the box would.
	 */
	ask: IntelData[ 'askDefaults' ];
	/** The DataViews view searched. */
	view: SearchView;
	/** Replaces the view. */
	onChangeView: ( view: SearchView ) => void;
	/** The ontology's closed lists. */
	vocabulary: Vocabulary;
	/** Opens an entity. */
	onOpenEntity: ( key: string ) => void;
	/** Saves an item; absent for a reader. */
	onSave?: SaveItem;
	/** Whether the reader holds tune, which offers each item's exclusion. */
	canTune?: boolean;
	/** The ask the page holds, which its AskBox shows. */
	asked: HeldAsk | null;
	/** Holds a new one. */
	onAsked: ( asked: HeldAsk | null ) => void;
} ): ReactElement {
	const operator = useContext( CanManage );
	const lists = vocabulary.lensLists;
	const narrow = useNarrow();
	const [ sheet, setSheet ] = useState( false );
	const filterSheet = useRef< DialogHandle >( null );
	const read = useIntelRead(
		'search:items',
		'search',
		viewToArgs( view ),
		isSearchAnswer
	);
	const lenses = usePageRead( 'lenses' );
	const answer = read.error ? null : read.answer;
	const found = true === answer?.available;
	const listed = lenses.answer;
	const lens = listed?.lenses.find(
		( one ) => one.lens_key === filterValue( view, 'lens' )
	);
	const editAsOwn = ( from: Lens ) => {
		const text = lensDraft( from, lists );
		onChangeView( {
			...namedView( {
				q: view.search,
				...Object.fromEntries(
					lists.map( ( { option } ) => [ option, text[ option ] ] )
				),
				entity: text.entity,
				since:
					'' === text.days
						? ''
						: daysSince( Number( text.days ), Date.now() ),
			} ),
			type: view.type,
			...( view.sort ? { sort: view.sort } : {} ),
		} );
	};
	const removeFilters = () =>
		onChangeView( { ...view, search: '', filters: [], page: 1 } );
	// Inside the narrow filter sheet, Escape closes the sheet; wide, nothing.
	const entity = (
		<EntityFilter
			view={ view }
			onChangeView={ onChangeView }
			onEscape={ () => filterSheet.current?.close() }
		/>
	);
	const filters = (
		<>
			<DataViews.Filters />
			{ entity }
		</>
	);

	return (
		<div className="newspack-intelligence__view">
			<SectionHeader
				title={ __( 'Search', 'newspack-intelligence' ) }
				description={ __(
					'Ask a question the graph answers, or find items by their words and filters.',
					'newspack-intelligence'
				) }
			/>
			{ 'error' in ask ? (
				<Unread error={ ask.error } />
			) : (
				<AskBox
					{ ...ask }
					asked={ asked }
					onAsked={ onAsked }
					onSearchFor={ ( named ) =>
						onChangeView( {
							...namedView( named ),
							type: view.type,
						} )
					}
					onOpenEntity={ onOpenEntity }
					onSave={ onSave }
					canTune={ canTune }
				/>
			) }
			<Section heading={ __( 'Find items', 'newspack-intelligence' ) }>
				<ItemList
					items={ found ? answer.items : [] }
					view={ view }
					onChangeView={ ( next ) =>
						onChangeView( searchViewOf( next ) )
					}
					layout={ [ 'list', 'table' ] }
					isLoading={ read.loading }
					empty={
						found && (
							<Invitation
								text={ __(
									'Nothing matches these filters.',
									'newspack-intelligence'
								) }
								label={ __(
									'Remove filters',
									'newspack-intelligence'
								) }
								onClick={ removeFilters }
							/>
						)
					}
					paginationInfo={ {
						totalItems: found ? answer.total : 0,
						totalPages: found
							? Math.max(
									1,
									Math.ceil( answer.total / view.perPage )
							  )
							: 1,
					} }
					fields={ filterFields( lists, listed?.lenses ?? [] ) }
					rowProps={ { onOpenEntity, onSave, canTune } }
					header={
						<>
							<div className="newspack-intelligence__find-bar">
								<DataViews.Search
									label={ __(
										'Search words',
										'newspack-intelligence'
									) }
								/>
								{ narrow && (
									<Button
										variant="secondary"
										onClick={ () => setSheet( true ) }
									>
										{ sprintf(
											/* translators: %d: how many filters narrow the search. */
											__(
												'Filters (%d)',
												'newspack-intelligence'
											),
											view.filters.filter( narrows )
												.length
										) }
									</Button>
								) }
								{ ! narrow && <DataViews.Filters /> }
								<DataViews.LayoutSwitcher />
							</div>
							{ ! narrow && entity }
							{ narrow && sheet && (
								<Sheet
									title={ __(
										'Filters',
										'newspack-intelligence'
									) }
									closeLabel={ __(
										'Close',
										'newspack-intelligence'
									) }
									onClose={ () => setSheet( false ) }
									handleRef={ filterSheet }
								>
									{ filters }
									<Button
										variant="primary"
										onClick={ () => {
											if ( ! filterSheet.current ) {
												throw new Error(
													'Search: filter sheet missing'
												);
											}
											filterSheet.current.close();
										} }
									>
										{ sprintf(
											/* translators: %d: how many items match. */
											_n(
												'Show %d item',
												'Show %d items',
												answer?.total ?? 0,
												'newspack-intelligence'
											),
											answer?.total ?? 0
										) }
									</Button>
								</Sheet>
							) }
							{ lens && (
								<>
									<LensRuns lens={ lens } lists={ lists } />
									<Button
										variant="secondary"
										onClick={ () => editAsOwn( lens ) }
									>
										{ __(
											'Edit as my own search',
											'newspack-intelligence'
										) }
									</Button>
								</>
							) }
							<Unread
								operator={ operator }
								error={ lenses.error }
								refresh={ lenses.refresh }
							/>
							<Unread
								operator={ operator }
								error={ read.error }
								refresh={ read.refresh }
							/>
							{ false === answer?.available && (
								<p className="newspack-nodes-banner is-warning">
									{ __(
										'The intelligence store did not open, so this was not read. An administrator can check the status above.',
										'newspack-intelligence'
									) }
								</p>
							) }
							{ found && (
								<Count
									answer={ answer }
									view={ view }
									onChangeView={ onChangeView }
								/>
							) }
							{ ! answer && read.loading && (
								<Skeleton count={ SKELETON_ROWS } />
							) }
						</>
					}
				/>
			</Section>
		</div>
	);
}
