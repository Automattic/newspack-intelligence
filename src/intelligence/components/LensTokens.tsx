/**
 * A layout control picking saved team views by name, holding their keys.
 */

import { FormTokenField } from '@wordpress/components';
import type { ReactElement } from 'react';
import { usePageRead } from '../hooks/usePageRead';

/**
 * @param props The label, the keys picked, the most it holds and the change.
 * @return The field.
 */
export default function LensTokens( {
	label,
	value,
	max,
	onChange,
}: {
	/** The field's label. */
	label: string;
	/** The keys picked. */
	value: string[];
	/** The most it holds. */
	max?: number;
	/** Takes the keys picked. */
	onChange: ( keys: string[] ) => void;
} ): ReactElement {
	const answer = usePageRead( 'lenses' ).answer;
	const lenses = answer?.lenses ?? [];
	const nameOf = Object.fromEntries(
		lenses.map( ( lens ) => [ lens.lens_key, lens.name ] )
	);
	const keyOf = Object.fromEntries(
		lenses.map( ( lens ) => [ lens.name, lens.lens_key ] )
	);
	return (
		<FormTokenField
			__next40pxDefaultSize
			__nextHasNoMarginBottom
			label={ label }
			value={ value.map( ( key ) => nameOf[ key ] ?? key ) }
			suggestions={ lenses.map( ( lens ) => lens.name ) }
			maxLength={ max }
			__experimentalValidateInput={ ( name ) => name in keyOf }
			__experimentalExpandOnFocus
			onChange={ ( names ) =>
				onChange(
					names
						.map( ( one ) =>
							'string' === typeof one ? one : one.value
						)
						.map( ( name ) => keyOf[ name ] ?? name )
				)
			}
		/>
	);
}
