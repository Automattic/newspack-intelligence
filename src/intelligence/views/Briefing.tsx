import { DropdownMenu } from '@wordpress/components';
import { useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { moreHorizontal } from '@wordpress/icons';
import { useIntelRead } from '../hooks/useIntelCommand';
import { ChangesRead, changesArgs, isChangesAnswer } from '../blocks/changes';
import { isWeekAttributes } from '../blocks/week';
import { SectionHeader } from '@newspack-nodes/shared/components/Section';
import { editLayoutControl } from '@newspack-nodes/shared/composition/page';
import { PAGES } from '../layout/editMode';
import IntelligenceLayout from '../layout/IntelligenceLayout';
import type { ReactElement } from 'react';
import type { PageLayout } from '@newspack-nodes/shared/composition/page/ComposedLayout';
import type { CompositionAnswer } from '@newspack-nodes/shared/composition/useComposition';
import type { CompositionNode } from '@newspack-nodes/shared/composition/CompositionView';
import type { IntelActions } from '../layout/PageContext';

/** The blocks that read the week. */
const READS_WEEK = [
	'newspack-intelligence/since',
	'newspack-intelligence/week',
];

/**
 * The category lenses the layout's `week` blocks file the week under, each
 * once, in order; a block whose attributes do not read names none.
 *
 * @param blocks The layout's top-level blocks.
 * @return The lens keys.
 */
const categoriesOf = ( blocks: CompositionNode[] ): string[] => [
	...new Set(
		blocks
			.filter( ( node ) => 'newspack-intelligence/week' === node.name )
			.flatMap( ( { attributes } ) =>
				isWeekAttributes( attributes ) ? attributes.categories : []
			)
	),
];

/**
 * Briefing: the page data's Briefing layout on the page itself, each block
 * by its view, under the shared header, whose ⋯ menu offers a curator
 * **Edit layout**. The week is read once, since the reader's last look and
 * through the categories every `week` block names, and its `since` and
 * `week` blocks share the answer. It tells the page it is seen while
 * mounted, so the page knows when a leave marks a new look.
 *
 * @param props The layout, the last look, the visibility note, the curation
 *              flag, the actions and the restore.
 * @return The view.
 */
export default function Briefing( {
	layout,
	since,
	kept,
	noteVisible,
	canTune,
	actions,
	onRestored,
}: {
	/** What the page data answered for the Briefing's context. */
	layout: PageLayout;
	/** The last look, UTC seconds, or null for none. */
	since: number | null;
	/** Whether the browser keeps the last look. */
	kept: boolean;
	/** Tells the page whether it is seen. */
	noteVisible: ( visible: boolean ) => void;
	/** Whether the reader may curate, which offers Edit layout. */
	canTune: boolean;
	/** What the blocks' rows open. */
	actions: Partial< IntelActions >;
	/** Takes the default a curator restored. */
	onRestored: ( layout: CompositionAnswer ) => void;
} ): ReactElement {
	useEffect( () => {
		noteVisible( true );
		return () => noteVisible( false );
	}, [ noteVisible ] );
	const blocks = 'blocks' in layout ? layout.blocks : [];
	const changes = useIntelRead(
		'briefing:changes',
		'briefing',
		blocks.some( ( node ) => READS_WEEK.includes( node.name ) )
			? changesArgs( since, categoriesOf( blocks ) )
			: null,
		isChangesAnswer
	);
	return (
		<div className="newspack-intelligence__view">
			<SectionHeader
				title={ __( 'Briefing', 'newspack-intelligence' ) }
				description={ __(
					'What changed since you last looked, and what needs attention.',
					'newspack-intelligence'
				) }
				actions={
					canTune && (
						<DropdownMenu
							icon={ moreHorizontal }
							label={ __(
								'Briefing actions',
								'newspack-intelligence'
							) }
							toggleProps={ { size: 'small' } }
							controls={ [
								editLayoutControl(
									{ page: 'briefing' },
									PAGES
								),
							] }
						/>
					)
				}
			/>
			<ChangesRead.Provider value={ changes }>
				<IntelligenceLayout
					layout={ layout }
					onRestored={ onRestored }
					page={ {
						page: 'briefing',
						lens_key: null,
						entity_key: null,
						since,
						kept,
						actions,
					} }
				/>
			</ChangesRead.Provider>
		</div>
	);
}
