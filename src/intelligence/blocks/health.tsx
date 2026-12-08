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
import { oneOf, shaped } from '@newspack-nodes/runtime/guards';
import type { ReactElement } from 'react';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';

/** Whether a value is a detail the block shows. */
const isDetail = oneOf( 'summary', 'sources' );

type HealthAttributes = {
	/** Its summary rows, or every source too. */
	detail: 'summary' | 'sources';
};

/**
 * @param props The block's attributes.
 * @return The panel.
 */
function View( {
	attributes: { detail },
}: ViewProps< HealthAttributes > ): ReactElement {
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
}: ControlsProps< Partial< HealthAttributes > > ): ReactElement {
	return (
		<SelectControl
			__next40pxDefaultSize
			__nextHasNoMarginBottom
			label={ __( 'Show', 'newspack-intelligence' ) }
			value={ attributes.detail }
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
				isDetail( value ) && setAttributes( { detail: value } )
			}
		/>
	);
}

export default {
	attributes: shaped< HealthAttributes >( { detail: isDetail } ),
	View,
	Controls,
} satisfies CompositionBlockView< HealthAttributes >;
