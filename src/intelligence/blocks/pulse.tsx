/**
 * The `pulse` block: the pulse line of the page's subject, the profile's
 * entity or the team view's lens, and on the Briefing of the lens it names.
 */

import { formatCommandArgs } from '@newspack-nodes/runtime';
import { isString, shaped } from '@newspack-nodes/runtime/guards';
import { useId } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { AnswerBody } from '../components/Answer';
import LensTokens from '../components/LensTokens';
import PulseLine from '../components/PulseLine';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import { isSignalsAnswer, pulseOf } from '../components/TrendTable';
import { useIntelRead } from '../hooks/useIntelCommand';
import { useIntelPage } from '../layout/PageContext';
import type { IntelPage } from '../layout/PageContext';
import type { ReactElement } from 'react';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';

type PulseAttributes = {
	/** The team view read on the Briefing. */
	lens: string;
};

/**
 * The `signals` tokens the page's subject reads, or null for none.
 *
 * @param page The page.
 * @param lens The block's lens.
 * @return The tokens.
 */
function signalsArgs( page: IntelPage, lens: string ): string[] | null {
	if ( 'entity' === page.page ) {
		return page.entity_key
			? formatCommandArgs( [], { entity: page.entity_key } )
			: null;
	}
	const key = 'lens' === page.page ? page.lens_key : lens;
	return key ? formatCommandArgs( [], { lens: key } ) : null;
}

/**
 * @param props The block's attributes.
 * @return The block.
 */
function View( {
	attributes: { lens },
}: ViewProps< PulseAttributes > ): ReactElement | null {
	const args = signalsArgs( useIntelPage(), lens );
	const read = useIntelRead(
		`block:pulse:${ useId() }`,
		'signals',
		args,
		isSignalsAnswer
	);
	if ( null === args ) {
		return null;
	}
	return (
		<AnswerBody
			read={ read }
			skeleton={ <Skeleton shape="line" count={ 1 } /> }
		>
			{ ( answer ) => {
				const props = pulseOf( answer );
				return props && <PulseLine { ...props } />;
			} }
		</AnswerBody>
	);
}

/**
 * @param props The block's attributes and their setter.
 * @return The controls.
 */
function Controls( {
	attributes,
	setAttributes,
}: ControlsProps< Partial< PulseAttributes > > ): ReactElement {
	const { lens: picked } = attributes;
	return (
		<LensTokens
			label={ __(
				'Team view (on the Briefing)',
				'newspack-intelligence'
			) }
			value={ picked ? [ picked ] : [] }
			max={ 1 }
			onChange={ ( [ lens = '' ] ) => setAttributes( { lens } ) }
		/>
	);
}

export default {
	attributes: shaped< PulseAttributes >( { lens: isString } ),
	View,
	Controls,
} satisfies CompositionBlockView< PulseAttributes >;
