import { FormTokenField } from '@wordpress/components';
import { listOf } from './lensDraft';
import PickerEscape from '@newspack-nodes/shared/components/PickerEscape';
import { words } from './words';
import type { WordMap } from './words';
import type { ReactElement } from 'react';

/**
 * A field holding several values of one closed list, each picked as a token
 * shown by its word: the list's values when it is given, else every key its
 * word map words; any other token is refused. The values travel as the
 * comma-separated text the lens and search forms hold. Escape while its
 * list is closed goes to `onEscape`.
 *
 * @param props The label, the vocabulary, the list, the values and handlers.
 * @return The field.
 */
export default function ListPicker( {
	label,
	map,
	values,
	value,
	onChange,
	onEscape,
}: {
	/** The field's label. */
	label: string;
	/** The vocabulary map wording the values. */
	map: WordMap;
	/** The list, or null for every key the map words. */
	values: string[] | null;
	/** The values picked, comma-separated. */
	value: string;
	/** Takes the values picked, comma-separated. */
	onChange: ( value: string ) => void;
	/** Takes Escape while the list is closed. */
	onEscape?: () => void;
} ): ReactElement {
	const shown = words( map );
	const offered = values ?? Object.keys( shown );
	const allowed = ( token: string ) => offered.includes( token );
	return (
		<PickerEscape onEscape={ onEscape }>
			<FormTokenField
				label={ label }
				value={ listOf( value ) }
				suggestions={ offered }
				displayTransform={ ( token ) => shown[ token ] ?? token }
				__experimentalValidateInput={ allowed }
				__experimentalExpandOnFocus
				tokenizeOnBlur
				// A token typed with a comma skips the field's own validation.
				onChange={ ( picked ) =>
					onChange(
						picked
							.filter(
								( one ): one is string =>
									'string' === typeof one && allowed( one )
							)
							.join( ', ' )
					)
				}
				__next40pxDefaultSize
			/>
		</PickerEscape>
	);
}
