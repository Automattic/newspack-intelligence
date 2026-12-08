/**
 * The `ask` block: the Ask box under the block's own label, placeholder and
 * examples, holding the ask the page holds.
 */

import { __ } from '@wordpress/i18n';
import { FormTokenField, TextControl } from '@wordpress/components';
import AskBox from '../components/AskBox';
import { useIntelActions } from '../layout/PageContext';
import { arrayOf, isString, shaped } from '@newspack-nodes/runtime/guards';
import type { ReactElement } from 'react';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';

/** The most examples a block offers, as its row bounds them. */
const MAX_EXAMPLES = 4;

type AskAttributes = {
	/** The field's label. */
	label: string;
	/** Its placeholder. */
	placeholder: string;
	/** The questions offered before a first ask. */
	examples: string[];
};

/**
 * @param props The block's attributes.
 * @return The box.
 */
function View( { attributes }: ViewProps< AskAttributes > ): ReactElement {
	const { asked, onAsked, onSearchFor, onOpenEntity, onSave, canTune } =
		useIntelActions();
	return (
		<AskBox
			{ ...attributes }
			asked={ asked }
			onAsked={ onAsked }
			onSearchFor={ onSearchFor }
			onOpenEntity={ onOpenEntity }
			onSave={ onSave }
			canTune={ canTune }
		/>
	);
}

/**
 * @param props The block's attributes and their setter.
 * @return The controls.
 */
function Controls( {
	attributes,
	setAttributes,
}: ControlsProps< Partial< AskAttributes > > ): ReactElement {
	return (
		<>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Label', 'newspack-intelligence' ) }
				value={ attributes.label ?? '' }
				onChange={ ( label ) => setAttributes( { label } ) }
			/>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Placeholder', 'newspack-intelligence' ) }
				value={ attributes.placeholder ?? '' }
				onChange={ ( placeholder ) => setAttributes( { placeholder } ) }
			/>
			<FormTokenField
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Example questions', 'newspack-intelligence' ) }
				value={ attributes.examples }
				maxLength={ MAX_EXAMPLES }
				onChange={ ( examples ) =>
					setAttributes( {
						examples: examples.map( ( one ) =>
							'string' === typeof one ? one : one.value
						),
					} )
				}
			/>
		</>
	);
}

export default {
	attributes: shaped< AskAttributes >( {
		label: isString,
		placeholder: isString,
		examples: arrayOf( isString ),
	} ),
	View,
	Controls,
} satisfies CompositionBlockView< AskAttributes >;
