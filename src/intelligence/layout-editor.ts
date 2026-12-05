/**
 * The layout editor's bundle, which `Composition::enqueue_editor()` loads
 * for a `tune` caller alone: the localized context's blocks and its editor.
 */

import type { CompositionWindow } from '@newspack-nodes/shared/composition/page/mountComposedEditor';
import { BLOCK_VIEWS } from './blocks';
import { mountLayoutEditor } from './layout/LayoutEditor';

mountLayoutEditor(
	( window as CompositionWindow ).NewspackNodesComposition,
	BLOCK_VIEWS
);
