import { useContext, useId, useMemo, useState } from '@wordpress/element';
import { ComboboxControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { commandArgs, useIntelRead } from '../hooks/useIntelCommand';
import Unread from '@newspack-nodes/shared/components/Unread';
import { CanManage } from './Answer';
import PickerEscape, {
	composing,
} from '@newspack-nodes/shared/components/PickerEscape';
import {
	arrayOf,
	isBoolean,
	isString,
	shaped,
} from '@newspack-nodes/runtime/guards';
import type { ReactElement } from 'react';

/**
 * What `names` answers (`Graph_Query::names()`): the entities whose names
 * the prefix leads, each by the name it shows.
 */
type NamesAnswer = {
	entities: Array< { entity_key: string; name: string } >;
	available: boolean;
};

const isNamesAnswer = shaped< NamesAnswer >( {
	entities: arrayOf(
		shaped< NamesAnswer[ 'entities' ][ number ] >( {
			entity_key: isString,
			name: isString,
		} )
	),
	available: isBoolean,
} );

/** An entity as the box offers it, keyed by the entity. */
type NameOption = { value: string; label: string; name: string };

/** An option as the box lists it, with the words its row shows. */
type ShownOption = Omit< NameOption, 'name' > & {
	name?: string;
	shown: string;
};

/**
 * The fewest letters, marks or digits a prefix `names` is asked about holds.
 *
 * @testonly Tests hold the threshold to its value; the box reads it itself.
 */
export const MIN_PREFIX = 2;

/**
 * How many letters, marks or digits a text holds as `Entity_Index::norm()`
 * reads it: punctuation and spaces aside, and a leading "the" dropped.
 *
 * @param text Any text.
 * @return The count `names` holds to MIN_PREFIX.
 */
const significant = ( text: string ): number =>
	text
		.toLowerCase()
		.replace( /[^\p{L}\p{M}\p{N}]+/gu, ' ' )
		.trim()
		.replace( /^the /, '' )
		.replace( / /g, '' ).length;

/**
 * The entities `names` answers for the text an entity box holds, each as an
 * option keyed by its entity, labelled by its name, and a name two of them
 * share labelled with each key beside it. Only an answer to this text is
 * offered, a remembered one until the fresh one lands, and none while it is
 * owed. A text holding fewer than MIN_PREFIX letters, marks or digits asks
 * nothing.
 *
 * @testonly Tests drive the hook alone; the box calls it itself.
 *
 * @param    text The text the box holds.
 * @return The options, the same array while the answer is; the refusal of
 *   the latest ask; and `refresh()`, which asks it again.
 */
export function useEntityNames( text: string ): {
	options: NameOption[];
	error: string | null;
	refresh: () => void;
} {
	const prefix = text.trim();
	const names = useIntelRead(
		`names:${ useId() }`,
		'names',
		significant( prefix ) < MIN_PREFIX ? null : commandArgs( { prefix } ),
		isNamesAnswer
	);
	const entities = names.answer?.entities;
	const options = useMemo( () => optionsOf( entities ?? [] ), [ entities ] );
	return { options, error: names.error, refresh: names.refresh };
}

/**
 * An answer's options, a name two entities share labelled with each key.
 *
 * @param entities The answer.
 * @return The options.
 */
function optionsOf( entities: NamesAnswer[ 'entities' ] ): NameOption[] {
	const counts = new Map< string, number >();
	entities.forEach( ( { name } ) =>
		counts.set( name, ( counts.get( name ) ?? 0 ) + 1 )
	);
	return entities.map( ( { entity_key: key, name } ) => ( {
		value: key,
		label: 1 < ( counts.get( name ) ?? 0 ) ? `${ name } (${ key })` : name,
		name,
	} ) );
}

/** Joins the typed text to a key; uncased, so it lowercases nothing near it. */
const JOIN = '\uE000';

/**
 * An entity box: the stock ComboboxControl picking one of the options
 * `useEntityNames()` offers for the text typed, with the refusal of its
 * latest ask beneath it. Every option the read answers is listed. A click,
 * or the arrow keys and Enter, hands the owner the key picked and its name
 * at once; typed text alone picks nothing. Reset, deleting the text typed
 * over a pick, or Backspace or Delete in an empty box hands on '' and null.
 * Escape in a box whose list is closed goes to `onEscape`. The box shows the
 * name of what it last picked while the owner holds that key, and any other
 * key as itself.
 *
 * @param props The field's label, the key it holds and its handlers.
 * @return The field and its refusal.
 */
export default function EntityPicker( {
	label,
	value,
	onChange,
	exclude = '',
	onEscape,
}: {
	/** The field's label. */
	label: string;
	/** The key the owner holds, '' for none. */
	value: string;
	/** Takes each pick. */
	onChange: ( key: string, name: string | null ) => void;
	/** A key never offered. */
	exclude?: string;
	/** Takes Escape while the list is closed. */
	onEscape?: () => void;
} ): ReactElement {
	const operator = useContext( CanManage );
	const [ text, setText ] = useState( '' );
	const [ held, setHeld ] = useState< ShownOption | null >( null );
	const names = useEntityNames( text );
	const clear = () => {
		setHeld( null );
		onChange( '', null );
	};
	const options = useMemo( (): ShownOption[] => {
		const current: Omit< ShownOption, 'label' > =
			held?.value === value ? held : { value, shown: value };
		// The held one keeps its name, which the closed box shows.
		const listed = names.options
			.filter( ( one ) => exclude !== one.value && value !== one.value )
			.map( ( one ) => ( {
				...one,
				shown: one.label,
				// Leading with the text, the stock filter lists every one.
				label: `${ text }${ JOIN }${ one.value }`,
			} ) );
		return value
			? [ { ...current, label: current.shown }, ...listed ]
			: listed;
	}, [ names.options, exclude, value, held, text ] );

	return (
		<>
			{ /* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- the combobox inside takes the keys; this only listens. */ }
			<div
				onKeyDownCapture={ ( event ) => {
					const input = event.currentTarget.querySelector( 'input' );
					if (
						( 'Backspace' === event.key ||
							'Delete' === event.key ) &&
						! composing( event ) &&
						value &&
						event.target === input &&
						'' === input.value
					) {
						clear();
					}
				} }
				// Stock clears the box on focus without an input event.
				onChangeCapture={ ( event ) => {
					const input = event.currentTarget.querySelector( 'input' );
					if (
						value &&
						event.target === input &&
						'' === input.value
					) {
						clear();
					}
				} }
			>
				<PickerEscape onEscape={ onEscape }>
					<ComboboxControl
						__next40pxDefaultSize
						__nextHasNoMarginBottom
						label={ label }
						value={ value || null }
						options={ options }
						onFilterValueChange={ setText }
						__experimentalRenderItem={ ( { item } ) => item.shown }
						onChange={ ( key ) => {
							const option = options.find(
								( one ) => key === one.value
							);
							setText( '' );
							// Stock Enter re-picks a dropped highlight.
							if ( key && ! option ) {
								return;
							}
							setHeld( option ?? null );
							onChange( key ?? '', option?.name ?? null );
						} }
						placeholder={ __(
							'Start typing a client or company name',
							'newspack-intelligence'
						) }
					/>
				</PickerEscape>
			</div>
			<Unread
				operator={ operator }
				error={ names.error }
				refresh={ names.refresh }
			/>
		</>
	);
}
