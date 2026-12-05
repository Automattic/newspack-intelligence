/**
 * The `folder-board` block: the Folders board on a composed page, the
 * folders it names or every one, opening on its `show`; its writes are a
 * curator's alone, and none while the layout is edited.
 */

import { FormTokenField, SelectControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import FolderBoard, { showOptions } from '../components/FolderBoard';
import { usePageRead } from '../hooks/usePageRead';
import { useIntelActions } from '../layout/PageContext';
import type { ReactElement } from 'react';
import type {
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';

type FolderBoardAttributes = {
	/** "all", "unused" or a place. */
	show: string;
	/** The folders shown, every one when empty. */
	folders: string[];
};

/**
 * @param props The block's attributes and whether its layout is edited.
 * @return The block.
 */
function View( { attributes, editing }: ViewProps ): ReactElement {
	const { show, folders } = attributes as FolderBoardAttributes;
	const { canTune } = useIntelActions();
	return (
		<FolderBoard
			show={ show }
			folders={ folders }
			canTune={ canTune && ! editing }
		/>
	);
}

/**
 * A field picking folders by name, holding their keys.
 *
 * @param props The keys picked and their setter.
 * @return The field.
 */
function FolderTokens( {
	value,
	onChange,
}: {
	/** The keys picked. */
	value: string[];
	/** Takes the keys picked. */
	onChange: ( keys: string[] ) => void;
} ): ReactElement {
	const answer = usePageRead( 'folders' ).answer;
	const listed = answer?.collections ?? [];
	const nameOf = Object.fromEntries(
		listed.map( ( one ) => [ one.collection_key, one.name ] )
	);
	const keyOf = Object.fromEntries(
		listed.map( ( one ) => [ one.name, one.collection_key ] )
	);
	return (
		<FormTokenField
			__next40pxDefaultSize
			__nextHasNoMarginBottom
			label={ __(
				'Folders (none shows every one)',
				'newspack-intelligence'
			) }
			value={ value.map( ( key ) => nameOf[ key ] ?? key ) }
			suggestions={ listed.map( ( one ) => one.name ) }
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

/**
 * @param props The block's attributes and their setter.
 * @return The controls.
 */
function Controls( {
	attributes: given,
	setAttributes,
}: ControlsProps ): ReactElement {
	const attributes = given as FolderBoardAttributes;
	return (
		<>
			<SelectControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Opens on', 'newspack-intelligence' ) }
				value={ attributes.show }
				options={ showOptions() }
				onChange={ ( show ) => setAttributes( { show } ) }
			/>
			<FolderTokens
				value={ attributes.folders }
				onChange={ ( folders ) => setAttributes( { folders } ) }
			/>
		</>
	);
}

export default { View, Controls };
