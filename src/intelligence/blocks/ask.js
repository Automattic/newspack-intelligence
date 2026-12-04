/**
 * The `ask` block: the Ask box under the block's own label, placeholder and
 * examples, holding the ask the page holds.
 */

import { __ } from '@wordpress/i18n';
import { FormTokenField, TextControl } from '@wordpress/components';
import AskBox from '../components/AskBox';
import { useIntelActions } from '../layout/PageContext';

/** The most examples a block offers, as its row bounds them. */
const MAX_EXAMPLES = 4;

/**
 * @typedef {Object} AskAttributes
 * @property {string}   label       The field's label.
 * @property {string}   placeholder Its placeholder.
 * @property {string[]} examples    The questions offered before a first ask.
 */

/**
 * @param {import('@newspack-nodes/shared/composition/CompositionView').ViewProps} props
 * @return {import('react').ReactElement} The box.
 */
function View( { attributes } ) {
	const { asked, onAsked, onSearchFor, onOpenEntity, onSave, canTune } =
		useIntelActions();
	const box = /** @type {AskAttributes} */ ( attributes );
	return (
		<AskBox
			{ ...box }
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
 * @param {import('@newspack-nodes/shared/composition/CompositionView').ControlsProps} props
 * @return {import('react').ReactElement} The controls.
 */
function Controls( { attributes: given, setAttributes } ) {
	const attributes = /** @type {AskAttributes} */ ( given );
	return (
		<>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Label', 'newspack-intelligence' ) }
				value={ attributes.label }
				onChange={ ( label ) => setAttributes( { label } ) }
			/>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Placeholder', 'newspack-intelligence' ) }
				value={ attributes.placeholder }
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

export default { View, Controls };
