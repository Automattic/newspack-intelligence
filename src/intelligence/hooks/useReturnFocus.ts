import { useEffect, useRef } from '@wordpress/element';

/**
 * Once `open` turns false with nothing focused, as when the button that
 * opened a dialog left the page while it stood, focus `stays`, a control
 * that outlives it. Focus the dialog handed back to its opener stays put.
 *
 * @param open  Whether the dialog stands.
 * @param stays The control that stays.
 */
export function useReturnFocus(
	open: boolean,
	stays: { current: HTMLElement | null }
): void {
	const was = useRef( open );
	useEffect( () => {
		const closed = was.current && ! open;
		was.current = open;
		const stayed = stays.current;
		const doc = stayed?.ownerDocument;
		if ( closed && stayed && doc && doc.body === doc.activeElement ) {
			stayed.focus();
		}
	}, [ open, stays ] );
}
