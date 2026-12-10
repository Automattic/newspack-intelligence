/**
 * The `graph` block: every entity the items a reader may read are about, on
 * the shared force graph, each the rect of its name, its items in its tooltip,
 * and a line for each one and what its Related list holds, sharing at least
 * the slider's count of items. The slider filters what it holds, and so does
 * a checkbox for each type, organizations alone at first, which lays the
 * graph out afresh. Both fold shut atop the column beside the canvas.
 *
 * A press on the canvas selects an entity and lights what it reaches, and a
 * double press or Enter opens its profile. The list beside it, each entity a
 * chip, selects without a pointer. While an entity is selected an inspector
 * stands in the list's place, read from the answer the block holds.
 */

import {
	CheckboxControl,
	RangeControl,
	SearchControl,
} from '@wordpress/components';
import {
	memo,
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import Section from '@newspack-nodes/shared/components/Section';
import { ForceGraph, lightGraph } from '@newspack-nodes/shared/forceGraph';
import { primaryButtonClass } from '@newspack-nodes/shared/utils/buttonClass';
import { AnswerBody } from '../components/Answer';
import CappedList from '../components/CappedList';
import { EntityChip } from '../components/Cite';
import {
	aboutLine,
	isGraphAnswer,
	labelOf,
	ofTypes,
	toEntityGraph,
} from '../components/entityGraph';
import { pageFormat } from '../components/format';
import { words } from '../components/words';
import { useIntelRead } from '../hooks/useIntelCommand';
import { useIntelActions } from '../layout/PageContext';
import { isNumber, shaped } from '@newspack-nodes/runtime/guards';
import type {
	KeyboardEvent,
	MouseEvent,
	MutableRefObject,
	ReactElement,
} from 'react';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';
import type { EntityGraph, TypedEntity } from '../components/entityGraph';

/** The fewest and the most items the slider asks a pair to share. */
const LEAST_SHARED = 1;
const MOST_SHARED = 50;

/** The types shown until another's checkbox is checked. */
const CHECKED = [ 'organization' ];

/** The entities listed before the rest are asked for. */
const LISTED = 30;

type GraphAttributes = {
	/** The fewest items a line stands for at first. */
	shared: number;
};

/**
 * The slider over how many items a pair must share.
 *
 * @param props The count and its setter.
 * @return The slider.
 */
function SharedControl( {
	value,
	onChange,
}: {
	/** The count, while set. */
	value?: number;
	/** Takes another. */
	onChange: ( value: number ) => void;
} ): ReactElement {
	return (
		<RangeControl
			__next40pxDefaultSize
			__nextHasNoMarginBottom
			label={ __( 'Items shared, at least', 'newspack-intelligence' ) }
			min={ LEAST_SHARED }
			max={ MOST_SHARED }
			value={ value }
			onChange={ ( next ) => undefined !== next && onChange( next ) }
		/>
	);
}

/**
 * A checkbox for each type an entity may be.
 *
 * @param props The types checked and their setter.
 * @return The checkboxes.
 */
function TypesControl( {
	value,
	onChange,
}: {
	/** The types checked. */
	value: string[];
	/** Takes another set. */
	onChange: ( types: string[] ) => void;
} ): ReactElement[] {
	const typeWords = words( 'typeWords' );
	const types = Object.keys( typeWords );
	return types.map( ( type ) => (
		<CheckboxControl
			key={ type }
			__nextHasNoMarginBottom
			label={ typeWords[ type ] }
			checked={ value.includes( type ) }
			onChange={ ( on ) =>
				onChange(
					types.filter( ( one ) =>
						one === type ? on : value.includes( one )
					)
				)
			}
		/>
	) );
}

/**
 * The canvas.
 *
 * @param props The graph, its selection and how to select.
 * @return The canvas.
 */
function Canvas( {
	graph,
	selected,
	onSelect,
}: {
	/** The graph it draws. */
	graph: EntityGraph;
	/** The selected entity's key. */
	selected: string | null;
	/** Selects an entity, or none. */
	onSelect: ( key: string | null ) => void;
} ): ReactElement {
	const { onOpenEntity } = useIntelActions();
	// An entity picked from the list that the graph does not draw lights none.
	const drawnPick = graph.nodes.some( ( { id } ) => id === selected )
		? selected
		: null;
	// ForceGraph reads a new array as new data.
	const lit = useMemo(
		() => lightGraph( graph, drawnPick ),
		[ graph, drawnPick ]
	);

	const openPressed = ( e: MouseEvent< HTMLDivElement > ) => {
		const key =
			e.target instanceof Element
				? e.target.closest< HTMLElement >( '[data-id]' )?.dataset.id
				: undefined;
		if ( key ) {
			onOpenEntity( key );
		}
	};
	const openSelected = ( e: KeyboardEvent< HTMLDivElement > ) => {
		if ( 'Enter' === e.key && null !== selected ) {
			onOpenEntity( selected );
		}
	};

	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions -- keys and presses reach it from the canvas inside.
		<div
			className="newspack-intelligence__graph-canvas"
			onDoubleClick={ openPressed }
			onKeyDown={ openSelected }
		>
			<ForceGraph
				nodes={ lit.nodes }
				links={ lit.links }
				selectedId={ drawnPick }
				onSelect={ onSelect }
				onDeselect={ () => onSelect( null ) }
				ariaLabel={ __( 'Entity graph', 'newspack-intelligence' ) }
			/>
		</div>
	);
}

/**
 * What holds the canvas's place while the answer is owed.
 *
 * @return The skeleton.
 */
function CanvasSkeleton(): ReactElement {
	return (
		<div
			role="status"
			aria-label={ __( 'Loading', 'newspack-intelligence' ) }
			className="newspack-intelligence__graph"
		>
			<div className="newspack-nodes-skeleton" aria-hidden="true" />
		</div>
	);
}

type EntityListProps = {
	/** The entities. */
	entities: TypedEntity[];
	/** Selects an entity. */
	onSelect: ( key: string ) => void;
	/** The text searched for. */
	text: string;
	/** Takes another. */
	onText: ( text: string ) => void;
	/** Whether the rest were asked for. */
	all: boolean;
	/** Takes the ask for them. */
	onAll: () => void;
	/** The entity the inspector closed on, whose chip takes the focus once. */
	returnTo: MutableRefObject< string | null >;
};

/**
 * Every entity the canvas draws, those whose name holds the text searched
 * for, as chips, each selecting its entity. Enter in a search selects the
 * first. A move of the slider leaves every chip alone. Back from an
 * inspector closed from inside it, the list hands the focus to the chip of
 * the entity it showed, else to the search where the list does not show it.
 */
const EntityList = memo( function EntityList( {
	entities,
	onSelect,
	text,
	onText,
	all,
	onAll,
	returnTo,
}: EntityListProps ): ReactElement {
	const column = useRef< HTMLDivElement >( null );
	const search = useRef< HTMLInputElement >( null );
	useEffect( () => {
		const key = returnTo.current;
		returnTo.current = null;
		if ( null === key ) {
			return;
		}
		if ( ! column.current || ! search.current ) {
			throw new Error( 'graph: entity list missing' );
		}
		const row = [ ...column.current.querySelectorAll( 'li' ) ].find(
			( one ) => key === one.dataset.key
		);
		( row?.querySelector( 'button' ) ?? search.current ).focus();
	}, [ returnTo ] );
	const wanted = text.trim().toLowerCase();
	const found = entities.filter( ( entity ) =>
		labelOf( entity ).toLowerCase().includes( wanted )
	);
	return (
		<div className="newspack-intelligence__graph-pane" ref={ column }>
			<SearchControl
				ref={ search }
				label={ __( 'Find a name', 'newspack-intelligence' ) }
				placeholder={ __( 'Find a name…', 'newspack-intelligence' ) }
				value={ text }
				onChange={ onText }
				onKeyDown={ ( e ) => {
					if ( 'Enter' === e.key && wanted && 0 < found.length ) {
						onSelect( found[ 0 ].key );
					}
				} }
			/>
			{ 0 === found.length ? (
				<p className="newspack-nodes-empty-state is-quiet">
					{ wanted
						? __( 'No name here matches.', 'newspack-intelligence' )
						: __( 'No names to list.', 'newspack-intelligence' ) }
				</p>
			) : (
				<CappedList
					rows={ found }
					limit={ LISTED }
					all={ all }
					onAll={ onAll }
					className="newspack-intelligence__chips"
				>
					{ ( { key, name } ) => (
						<li key={ key } data-key={ key }>
							<EntityChip
								entityKey={ key }
								name={ name }
								onOpen={ onSelect }
							/>
						</li>
					) }
				</CappedList>
			) }
		</div>
	);
} );

/** An entity a drawn line joins another to, with the items they share. */
type Related = { entity: TypedEntity; shared: number };

/**
 * The entities a drawn line joins an entity to, in the order `related`
 * ranks them: the items they share over the items about either, then the
 * items they share, then by key.
 *
 * @param graph    The graph drawn.
 * @param entities The entities it draws.
 * @param own      The entity.
 * @return Each, with the items it shares.
 */
function relatedOf(
	graph: EntityGraph,
	entities: TypedEntity[],
	{ key, items }: TypedEntity
): Array< Related > {
	const byKey = new Map< string, TypedEntity >(
		entities.map( ( one ) => [ one.key, one ] )
	);
	const score = ( { entity, shared }: Related ) =>
		shared / ( items + entity.items - shared );
	return graph.links
		.filter( ( { source, target } ) => key === source || key === target )
		.map( ( { source, target, weight } ) => {
			const other = key === source ? target : source;
			const entity = byKey.get( other );
			if ( ! entity ) {
				throw new Error( `graph: entity ${ other } missing` );
			}
			return { entity, shared: weight };
		} )
		.sort(
			( one, two ) =>
				score( two ) - score( one ) ||
				two.shared - one.shared ||
				Number( one.entity.key > two.entity.key ) -
					Number( one.entity.key < two.entity.key )
		);
}

type InspectorProps = {
	/** The graph drawn. */
	graph: EntityGraph;
	/** The entities it draws. */
	entities: TypedEntity[];
	/** The selected entity. */
	entity: TypedEntity;
	/** Selects an entity. */
	onSelect: ( key: string ) => void;
	/** Clears the selection from inside. */
	onClose: () => void;
};

/**
 * The selected entity in the list's place: its name heading the column, its
 * type and open roles, how many items are about it, Open profile, and each
 * entity a drawn line joins it to, selecting that one. Close or Escape
 * clears the selection. A pick that took the focus with it hands the focus
 * to the heading.
 *
 * @param props The graph, its entities, the selection and its setters.
 * @return The inspector.
 */
function Inspector( {
	graph,
	entities,
	entity,
	onSelect,
	onClose,
}: InspectorProps ): ReactElement {
	const selected = entity.key;
	const { onOpenEntity } = useIntelActions();
	const heading = useRef< HTMLHeadingElement >( null );
	useEffect( () => {
		const shown = heading.current;
		if ( null === shown ) {
			return;
		}
		const { activeElement, body } = shown.ownerDocument;
		if ( ! activeElement || body === activeElement ) {
			shown.focus();
		}
	}, [ selected ] );
	const related = relatedOf( graph, entities, entity );
	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape bubbles up from the controls inside; the column takes no input itself.
		<div
			className="newspack-intelligence__graph-pane"
			onKeyDown={ ( e ) => 'Escape' === e.key && onClose() }
		>
			<Section
				ref={ heading }
				heading={ labelOf( entity ) }
				description={ aboutLine( entity ) }
				actions={
					<button
						type="button"
						className="button button-small"
						onClick={ onClose }
					>
						{ __( 'Close', 'newspack-intelligence' ) }
					</button>
				}
			>
				<p className="newspack-intelligence__counts">
					{ sprintf(
						/* translators: %s: how many items are about the entity. */
						_n(
							'%s item about it',
							'%s items about it',
							entity.items,
							'newspack-intelligence'
						),
						pageFormat( Intl.NumberFormat ).format( entity.items )
					) }
				</p>
				<p>
					<button
						type="button"
						className={ primaryButtonClass() }
						onClick={ () => onOpenEntity( selected ) }
					>
						{ __( 'Open profile', 'newspack-intelligence' ) }
					</button>
				</p>
				<h3>{ __( 'Related', 'newspack-intelligence' ) }</h3>
				{ 0 === related.length ? (
					<p className="newspack-nodes-empty-state is-quiet">
						{ __(
							'No related entity is drawn.',
							'newspack-intelligence'
						) }
					</p>
				) : (
					<CappedList
						key={ selected }
						rows={ related }
						limit={ LISTED }
					>
						{ ( { entity: other, shared } ) => (
							<li
								key={ other.key }
								className="newspack-intelligence__actions"
							>
								<EntityChip
									entityKey={ other.key }
									name={ other.name }
									onOpen={ onSelect }
								/>
								<span className="newspack-intelligence__count">
									{ sprintf(
										/* translators: %d: items both entities are about. */
										__(
											'%d shared',
											'newspack-intelligence'
										),
										shared
									) }
								</span>
							</li>
						) }
					</CappedList>
				) }
			</Section>
		</div>
	);
}

/**
 * @param props The block's attributes.
 * @return The block.
 */
function View( { attributes }: ViewProps< GraphAttributes > ): ReactElement {
	const { shared } = attributes;
	const [ minShared, setMinShared ] = useState( shared );
	useEffect( () => setMinShared( shared ), [ shared ] );
	const [ types, setTypes ] = useState( CHECKED );
	const [ picked, setPicked ] = useState< string | null >( null );
	const [ text, setText ] = useState( '' );
	const [ all, setAll ] = useState( false );
	const showAll = useCallback( () => setAll( true ), [] );
	const read = useIntelRead(
		`block:graph:${ useId() }`,
		'graph',
		[],
		isGraphAnswer
	);
	const { answer } = read;
	const shown = useMemo(
		() => ( answer ? ofTypes( answer, types ) : null ),
		[ answer, types ]
	);
	const graph = useMemo(
		() => ( shown ? toEntityGraph( shown, { minShared } ) : null ),
		[ shown, minShared ]
	);
	const chosen =
		shown?.entities.find( ( { key } ) => key === picked ) ?? null;
	const selected = chosen?.key ?? null;
	const returnTo = useRef< string | null >( null );
	const close = () => {
		returnTo.current = selected;
		setPicked( null );
	};
	const pickTypes = ( next: string[] ) => {
		setTypes( next );
		if ( chosen && ! next.includes( chosen.type ) ) {
			setPicked( null );
		}
	};
	return (
		<div>
			<AnswerBody
				read={ read }
				rows="entities"
				skeleton={ <CanvasSkeleton /> }
				empty={ __(
					'No collected item names anyone yet.',
					'newspack-intelligence'
				) }
			>
				{ () =>
					shown &&
					graph && (
						<div className="newspack-intelligence__graph">
							<Canvas
								key={ types.join( ' ' ) }
								graph={ graph }
								selected={ selected }
								onSelect={ setPicked }
							/>
							<div className="newspack-intelligence__graph-list">
								<details className="newspack-intelligence__graph-filters">
									<summary>
										{ __(
											'Filters',
											'newspack-intelligence'
										) }
									</summary>
									<SharedControl
										value={ minShared }
										onChange={ setMinShared }
									/>
									<TypesControl
										value={ types }
										onChange={ pickTypes }
									/>
								</details>
								{ null === chosen ? (
									<EntityList
										entities={ shown.entities }
										onSelect={ setPicked }
										text={ text }
										onText={ setText }
										all={ all }
										onAll={ showAll }
										returnTo={ returnTo }
									/>
								) : (
									<Inspector
										graph={ graph }
										entities={ shown.entities }
										entity={ chosen }
										onSelect={ setPicked }
										onClose={ close }
									/>
								) }
							</div>
						</div>
					)
				}
			</AnswerBody>
		</div>
	);
}

/**
 * @param props The block's attributes and their setter.
 * @return The controls.
 */
function Controls( {
	attributes,
	setAttributes,
}: ControlsProps< Partial< GraphAttributes > > ): ReactElement {
	const { shared: least } = attributes;
	return (
		<SharedControl
			value={ least }
			onChange={ ( shared ) => setAttributes( { shared } ) }
		/>
	);
}

export default {
	attributes: shaped< GraphAttributes >( { shared: isNumber } ),
	View,
	Controls,
} satisfies CompositionBlockView< GraphAttributes >;
