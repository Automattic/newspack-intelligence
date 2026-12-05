import { __, sprintf } from '@wordpress/i18n';
import { TextControl } from '@wordpress/components';
import type { ComponentProps, ReactElement } from 'react';

/**
 * A field holding several values, entered separated by commas, with the
 * values a closed list allows named beneath it.
 *
 * @param props The values a closed list allows, null for free text, and the
 *              field's own props.
 * @return The field.
 */
export default function ListField( {
	choices,
	...field
}: { choices?: string[] | null } & ComponentProps<
	typeof TextControl
> ): ReactElement {
	return (
		<TextControl
			__next40pxDefaultSize
			help={
				choices
					? sprintf(
							/* translators: %s: the values allowed, comma-separated. */
							__(
								'Separate values with commas, from: %s',
								'newspack-intelligence'
							),
							choices.join( ', ' )
					  )
					: __(
							'Separate values with commas.',
							'newspack-intelligence'
					  )
			}
			{ ...field }
		/>
	);
}
