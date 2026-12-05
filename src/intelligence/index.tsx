import { createRoot } from '@wordpress/element';
import IntelligencePage from './IntelligencePage';
import type { IntelWindow } from './components/words';

const MOUNT_ID = 'newspack-intelligence-app';

document.addEventListener( 'DOMContentLoaded', () => {
	const el = document.getElementById( MOUNT_ID );
	if ( ! el ) {
		return;
	}
	// wp_localize_script() sends each flag as a string: '1' or ''.
	const {
		canTune,
		canManage,
		userId,
		vocabulary,
		compositions,
		askDefaults,
	} = ( window as IntelWindow ).NewspackNodesData;
	createRoot( el ).render(
		<IntelligencePage
			canTune={ '1' === canTune }
			canManage={ '1' === canManage }
			userId={ userId }
			vocabulary={ vocabulary }
			compositions={ compositions }
			askDefaults={ askDefaults }
		/>
	);
} );
