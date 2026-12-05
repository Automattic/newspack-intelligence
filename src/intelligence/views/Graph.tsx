import { DropdownMenu } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { moreHorizontal } from '@wordpress/icons';
import { SectionHeader } from '@newspack-nodes/shared/components/Section';
import { editLayoutControl } from '@newspack-nodes/shared/composition/page';
import { PAGES } from '../layout/editMode';
import IntelligenceLayout from '../layout/IntelligenceLayout';
import type { ReactElement } from 'react';
import type { PageLayout } from '@newspack-nodes/shared/composition/page/ComposedLayout';
import type { CompositionAnswer } from '@newspack-nodes/shared/composition/useComposition';
import type { IntelActions } from '../layout/PageContext';

/**
 * The Graph tab: the page data's graph layout under the shared header, whose
 * ⋯ menu offers a curator **Edit layout**.
 *
 * @param props The layout, the curation flag, the actions and the restore.
 * @return The view.
 */
export default function Graph( {
	layout,
	canTune,
	actions,
	onRestored,
}: {
	/** What the page data answered for the graph's context. */
	layout: PageLayout;
	/** Whether the reader may curate, which offers Edit layout. */
	canTune: boolean;
	/** What the blocks open. */
	actions: Partial< IntelActions >;
	/** Takes the default a curator restored. */
	onRestored: ( layout: CompositionAnswer ) => void;
} ): ReactElement {
	return (
		<div className="newspack-intelligence__view">
			<SectionHeader
				title={ __( 'Graph', 'newspack-intelligence' ) }
				description={ __(
					'Everyone and everything the collected items are about, each joined to what its profile lists as related.',
					'newspack-intelligence'
				) }
				actions={
					canTune && (
						<DropdownMenu
							icon={ moreHorizontal }
							label={ __(
								'Graph actions',
								'newspack-intelligence'
							) }
							toggleProps={ { size: 'small' } }
							controls={ [
								editLayoutControl( { page: 'graph' }, PAGES ),
							] }
						/>
					)
				}
			/>
			<IntelligenceLayout
				layout={ layout }
				onRestored={ onRestored }
				page={ {
					page: 'graph',
					lens_key: null,
					entity_key: null,
					since: null,
					actions,
				} }
			/>
		</div>
	);
}
