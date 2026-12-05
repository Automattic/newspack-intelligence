/**
 * The `health` block: collection's details panel drawn inline, its summary
 * rows or every source too, with the fixes for an operator alone, each
 * inert while its layout is edited.
 */

import { useContext } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { SelectControl } from '@wordpress/components';
import { CanManage } from '../components/Answer';
import { HealthBlock } from '../components/HealthStrip';
import type { ReactElement } from 'react';
import type {
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';

type HealthAttributes = {
	/** Its summary rows, or every source too. */
	detail: 'summary' | 'sources';
};

/**
 * @param props The block's attributes.
 * @return The panel.
 */
function View( { attributes }: ViewProps ): ReactElement {
	const { detail } = attributes as HealthAttributes;
	return (
		<HealthBlock operator={ useContext( CanManage ) } detail={ detail } />
	);
}

/**
 * @param props The block's attributes and their setter.
 * @return The control.
 */
function Controls( {
	attributes,
	setAttributes,
}: ControlsProps ): ReactElement {
	const { detail } = attributes as HealthAttributes;
	return (
		<SelectControl
			__next40pxDefaultSize
			__nextHasNoMarginBottom
			label={ __( 'Show', 'newspack-intelligence' ) }
			value={ detail }
			options={ [
				{
					label: __( 'A summary', 'newspack-intelligence' ),
					value: 'summary',
				},
				{
					label: __( 'Every source', 'newspack-intelligence' ),
					value: 'sources',
				},
			] }
			onChange={ ( value ) =>
				setAttributes( {
					detail: value as HealthAttributes[ 'detail' ],
				} )
			}
		/>
	);
}

export default { View, Controls };
