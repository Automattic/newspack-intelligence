import type { ReactElement, ReactNode } from 'react';

/**
 * A refused write as the alert every view shows it in; nothing when there is
 * none. A read that failed is `Unread`'s, a polite status instead.
 *
 * @param props The refusal to show.
 * @return The alert.
 */
export default function Refusal( {
	error,
}: {
	/** The refusal. */
	error?: ReactNode | null;
} ): ReactElement | null {
	return error ? (
		<div className="newspack-nodes-error-banner" role="alert">
			{ error }
		</div>
	) : null;
}
