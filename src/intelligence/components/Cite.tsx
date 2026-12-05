import { Icon, closeSmall } from '@wordpress/icons';
import type { ReactElement } from 'react';
import { safeHref } from './format';

/**
 * One item cited by an answer: its title linking to its URL when that URL
 * is http or https, else the title as text.
 *
 * @param props The item's URL and title.
 * @return The citation.
 */
export default function Cite( {
	url,
	title,
}: {
	/** The item's URL. */
	url: string | null;
	/** The item's title; the URL stands in without one. */
	title: string | null;
} ): ReactElement {
	const href = safeHref( url );
	const text = title || url || '';
	return href ? (
		<a href={ href } target="_blank" rel="noopener noreferrer">
			{ text }
		</a>
	) : (
		<span>{ text }</span>
	);
}

/**
 * One entity an answer names, as the pill opening it: the shared status
 * badge's `is-pill is-info` rather than a button's box, its name, or its key
 * where the graph holds no name, cut short by its width alone, so its
 * accessible name stays whole. Given `onRemove`, the pill holds two buttons,
 * the name opening the entity and an × beside it, named `removeLabel`,
 * removing it.
 *
 * @param props The entity, its name, and what opening and removing it do.
 * @return The chip.
 */
export function EntityChip( {
	entityKey,
	name,
	onOpen,
	onRemove,
	removeLabel,
}: {
	/** The entity's key. */
	entityKey: string;
	/** Its name. */
	name: string | null;
	/** Opens it. */
	onOpen: ( key: string ) => void;
	/** Removes it; absent for a pill that only opens. */
	onRemove?: ( key: string ) => void;
	/** What the × says it removes. */
	removeLabel?: string;
} ): ReactElement {
	const pill =
		'newspack-nodes-status-badge is-pill is-info newspack-intelligence__pill';
	const label = (
		<span className="newspack-intelligence__pill-name">
			{ name || entityKey }
		</span>
	);
	if ( ! onRemove ) {
		return (
			<button
				type="button"
				className={ pill }
				onClick={ () => onOpen( entityKey ) }
			>
				{ label }
			</button>
		);
	}
	return (
		<span className={ `${ pill } is-removable` }>
			<button
				type="button"
				className="newspack-intelligence__pill-open"
				onClick={ () => onOpen( entityKey ) }
			>
				{ label }
			</button>
			<button
				type="button"
				className="newspack-intelligence__pill-remove"
				aria-label={ removeLabel }
				title={ removeLabel }
				onClick={ () => onRemove( entityKey ) }
			>
				<Icon icon={ closeSmall } size={ 16 } />
			</button>
		</span>
	);
}
