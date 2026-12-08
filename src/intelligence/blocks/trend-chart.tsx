/**
 * The `trend-chart` block: the page's subject, the team view or the
 * profile's entity, counted per bucket over the last weeks, the bucket still
 * running hatched, by the axis and span the block names, else those the view
 * sets, the view read as `lenses` lists it. A page naming no subject yet, as
 * the editor's preview before one is picked, reads nothing and says that no
 * team view or subject is picked.
 */

import { SelectControl, TextControl } from '@wordpress/components';
import { useId } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { AnswerBody } from '../components/Answer';
import Section from '@newspack-nodes/shared/components/Section';
import {
	TrendChart,
	chartTitle,
	isTrendsAnswer,
} from '../components/TrendTable';
import { words } from '../components/words';
import { commandArgs, useIntelRead } from '../hooks/useIntelCommand';
import { useIntelPage } from '../layout/PageContext';
import { useSavedLens } from './lens';
import { isString, oneOf, shaped } from '@newspack-nodes/runtime/guards';
import type { ReactElement } from 'react';
import type {
	CompositionBlockView,
	ControlsProps,
	ViewProps,
} from '@newspack-nodes/shared/composition/CompositionView';
import type { WordMap } from '../components/words';
import type { IntelPage } from '../layout/PageContext';

/** The chart's skeleton height in pixels, the chart's own. */
const SKELETON_PX = 180;

type TrendChartAttributes = {
	/** The title, `%s` the axis. */
	heading: string;
	/** The axis; '' for the axis the view sets. */
	by: string;
	/** The span; '' for the span the view sets. */
	bucket: string;
	/** How the series draw at first. */
	style: 'stack' | 'lines';
};

/**
 * What the chart reads through: the profile's entity, else the team view;
 * null while the page names neither.
 *
 * @param page The page.
 * @return The subject's option.
 */
function subjectOf( page: IntelPage ): Record< string, string > | null {
	if ( 'entity' === page.page ) {
		return page.entity_key ? { entity: page.entity_key } : null;
	}
	return page.lens_key ? { lens: page.lens_key } : null;
}

/**
 * What an empty chart says: nothing over the days the view looks back, or
 * nothing yet where it looks back over everything.
 *
 * @param days The view's days, or null.
 * @return The sentence.
 */
const emptySentence = ( days: number | null ): string =>
	days
		? sprintf(
				/* translators: %d: how many days the view looks back. */
				__(
					'Nothing in this view in the last %d days.',
					'newspack-intelligence'
				),
				days
		  )
		: __( 'Nothing in this view yet.', 'newspack-intelligence' );

/**
 * @param props The block's attributes.
 * @return The block.
 */
function View( {
	attributes,
}: ViewProps< TrendChartAttributes > ): ReactElement {
	const { heading, by, bucket, style } = attributes;
	const page = useIntelPage();
	const lens = useSavedLens( 'lens' === page.page ? page.lens_key : null );
	const subject = subjectOf( page );
	const read = useIntelRead(
		`trend-chart:${ useId() }`,
		'trends',
		subject && commandArgs( { ...subject, by, bucket } ),
		isTrendsAnswer
	);
	const counted = read.answer && 'by' in read.answer ? read.answer : null;
	if ( ! read.error && counted && 0 < counted.rows.length ) {
		return (
			<div className="newspack-intelligence__section">
				<TrendChart
					answer={ counted }
					heading={ heading }
					style={ style }
				/>
			</div>
		);
	}
	const axis = counted?.by || by || lens?.filters.by;
	const skeleton = (
		<div
			role="status"
			aria-label={ __( 'Loading', 'newspack-intelligence' ) }
		>
			<div
				className="newspack-nodes-skeleton"
				style={ { height: `${ SKELETON_PX }px` } }
				aria-hidden="true"
			/>
		</div>
	);
	const empty = emptySentence( lens?.filters.days ?? null );
	const body = subject ? (
		<AnswerBody
			read={ read }
			rows="rows"
			empty={ empty }
			skeleton={ skeleton }
		>
			{ () => null }
		</AnswerBody>
	) : (
		<p className="newspack-nodes-empty-state is-quiet">
			{ __(
				'No team view or subject is picked yet.',
				'newspack-intelligence'
			) }
		</p>
	);
	return axis ? (
		<Section heading={ chartTitle( heading, axis ) }>{ body }</Section>
	) : (
		<div className="newspack-intelligence__section">{ body }</div>
	);
}

/**
 * A select's options over a vocabulary map, led by the view's own.
 *
 * @param map The vocabulary map.
 * @return The options.
 */
const choicesOf = (
	map: WordMap
): Array< { label: string; value: string } > => [
	{ label: __( 'As the view sets it', 'newspack-intelligence' ), value: '' },
	...Object.entries( words( map ) ).map( ( [ value, label ] ) => ( {
		label,
		value,
	} ) ),
];

/**
 * @param props The block's attributes and their setter.
 * @return The controls.
 */
function Controls( {
	attributes,
	setAttributes,
}: ControlsProps< Partial< TrendChartAttributes > > ): ReactElement {
	const shared = {
		__next40pxDefaultSize: true,
		__nextHasNoMarginBottom: true,
	};
	return (
		<>
			<TextControl
				{ ...shared }
				label={ __( 'Heading', 'newspack-intelligence' ) }
				value={ attributes.heading ?? '' }
				onChange={ ( heading ) => setAttributes( { heading } ) }
			/>
			<SelectControl
				{ ...shared }
				label={ __( 'Chart by', 'newspack-intelligence' ) }
				options={ choicesOf( 'axisWords' ) }
				value={ attributes.by }
				onChange={ ( value ) => setAttributes( { by: value } ) }
			/>
			<SelectControl
				{ ...shared }
				label={ __( 'Group by', 'newspack-intelligence' ) }
				options={ choicesOf( 'spanWords' ) }
				value={ attributes.bucket }
				onChange={ ( bucket ) => setAttributes( { bucket } ) }
			/>
			<SelectControl
				{ ...shared }
				label={ __( 'Draw as', 'newspack-intelligence' ) }
				options={ [
					{
						label: __( 'Stacked', 'newspack-intelligence' ),
						value: 'stack',
					},
					{
						label: __( 'Lines', 'newspack-intelligence' ),
						value: 'lines',
					},
				] }
				value={ attributes.style }
				onChange={ ( style ) => setAttributes( { style } ) }
			/>
		</>
	);
}

export default {
	attributes: shaped< TrendChartAttributes >( {
		heading: isString,
		by: isString,
		bucket: isString,
		style: oneOf( 'stack', 'lines' ),
	} ),
	View,
	Controls,
} satisfies CompositionBlockView< TrendChartAttributes >;
