/**
 * The `watches` block: the head of the reader's watches, each with what is
 * new in it, and **New watch**.
 */

import { RangeControl, TextControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { AnswerBody } from '../components/Answer';
import Section from '@newspack-nodes/shared/components/Section';
import Invitation from '@newspack-nodes/shared/components/Invitation';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import WatchRow from '../components/WatchRow';
import { usePageRead } from '../hooks/usePageRead';
import { useWriteControl } from '@newspack-nodes/shared/composition/page';
import { useIntelActions } from '../layout/PageContext';
import { isNumber, isString, shaped } from '@newspack-nodes/runtime/guards';
import type { ReactElement } from 'react';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';

type WatchesAttributes = {
	/** The heading. */
	heading: string;
	/** The most watches listed. */
	max: number;
};

/**
 * @param props The block's attributes.
 * @return The block.
 */
function View( {
	attributes: { heading, max },
}: ViewProps< WatchesAttributes > ): ReactElement {
	const { onOpenWatch, onNewWatch } = useIntelActions();
	const newWatch = useWriteControl( onNewWatch );
	const read = usePageRead( 'watches' );
	const label = __( 'New watch', 'newspack-intelligence' );
	return (
		<Section
			heading={ heading }
			actions={
				<button type="button" className="button-link" { ...newWatch }>
					{ label }
				</button>
			}
		>
			<AnswerBody
				read={ read }
				rows="watches"
				skeleton={ <Skeleton count={ 3 } /> }
				empty={
					<Invitation
						text={ __(
							'Watch a client, a team view or a folder to see its new items here.',
							'newspack-intelligence'
						) }
						label={ label }
						{ ...newWatch }
					/>
				}
			>
				{ ( answer ) => (
					<ul className="newspack-intelligence__watch-rows">
						{ answer.watches.slice( 0, max ).map( ( watch ) => (
							<WatchRow
								key={ watch.watch_key }
								watch={ watch }
								count
								onOpen={ onOpenWatch }
							/>
						) ) }
					</ul>
				) }
			</AnswerBody>
		</Section>
	);
}

/**
 * @param props The block's attributes and their setter.
 * @return The controls.
 */
function Controls( {
	attributes,
	setAttributes,
}: ControlsProps< Partial< WatchesAttributes > > ): ReactElement {
	return (
		<>
			<TextControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Heading', 'newspack-intelligence' ) }
				value={ attributes.heading ?? '' }
				onChange={ ( heading ) => setAttributes( { heading } ) }
			/>
			<RangeControl
				__next40pxDefaultSize
				__nextHasNoMarginBottom
				label={ __( 'Watches shown', 'newspack-intelligence' ) }
				min={ 1 }
				max={ 20 }
				value={ attributes.max }
				onChange={ ( max ) => setAttributes( { max } ) }
			/>
		</>
	);
}

export default {
	attributes: shaped< WatchesAttributes >( {
		heading: isString,
		max: isNumber,
	} ),
	View,
	Controls,
} satisfies CompositionBlockView< WatchesAttributes >;
