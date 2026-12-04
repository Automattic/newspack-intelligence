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
import { TrendChart, chartTitle } from '../components/TrendTable';
import { words } from '../components/words';
import { commandArgs, useIntelRead } from '../hooks/useIntelCommand';
import { useIntelPage } from '../layout/PageContext';
import { useSavedLens } from './lens';

/** The chart's skeleton height in pixels, the chart's own. */
const SKELETON_PX = 180;

/**
 * @typedef {Object} TrendChartAttributes
 * @property {string}          heading The title, `%s` the axis.
 * @property {string}          by      The axis; '' for the axis the view sets.
 * @property {string}          bucket  The span; '' for the span the view sets.
 * @property {'stack'|'lines'} style   How the series draw at first.
 */

/**
 * What the chart reads through: the profile's entity, else the team view;
 * null while the page names neither.
 *
 * @param {import('../layout/PageContext').IntelPage} page The page.
 * @return {?Object<string, string>} The subject's option.
 */
function subjectOf( page ) {
	if ( 'entity' === page.page ) {
		return page.entity_key ? { entity: page.entity_key } : null;
	}
	return page.lens_key ? { lens: page.lens_key } : null;
}

/**
 * What an empty chart says: nothing over the days the view looks back, or
 * nothing yet where it looks back over everything.
 *
 * @param {?number} days The view's days, or null.
 * @return {string} The sentence.
 */
const emptySentence = ( days ) =>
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
 * @param {import('@newspack-nodes/shared/composition/CompositionView').ViewProps} props
 * @return {import('react').ReactElement} The block.
 */
function View( { attributes } ) {
	const { heading, by, bucket, style } = /** @type {TrendChartAttributes} */ (
		attributes
	);
	const page = useIntelPage();
	const lens = useSavedLens( 'lens' === page.page ? page.lens_key : null );
	const subject = subjectOf( page );
	const read =
		/** @type {import('../hooks/useIntelCommand').AnswerRead<import('../components/TrendTable').TrendsAnswer>} */ (
			useIntelRead(
				`trend-chart:${ useId() }`,
				'trends',
				subject && commandArgs( { ...subject, by, bucket } )
			)
		);
	const { answer } = read;
	if ( ! read.error && 0 < ( answer?.rows?.length ?? 0 ) ) {
		return (
			<div className="newspack-intelligence__section">
				<TrendChart
					answer={ answer }
					heading={ heading }
					style={ style }
				/>
			</div>
		);
	}
	const axis = answer?.by || by || lens?.filters.by;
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
 * @param {import('../components/words').WordMap} map The vocabulary map.
 * @return {{label: string, value: string}[]} The options.
 */
const choicesOf = ( map ) => [
	{ label: __( 'As the view sets it', 'newspack-intelligence' ), value: '' },
	...Object.entries( words( map ) ).map( ( [ value, label ] ) => ( {
		label,
		value,
	} ) ),
];

/**
 * @param {import('@newspack-nodes/shared/composition/CompositionView').ControlsProps} props
 * @return {import('react').ReactElement} The controls.
 */
function Controls( { attributes: given, setAttributes } ) {
	const attributes = /** @type {TrendChartAttributes} */ ( given );
	const shared = {
		__next40pxDefaultSize: true,
		__nextHasNoMarginBottom: true,
	};
	return (
		<>
			<TextControl
				{ ...shared }
				label={ __( 'Heading', 'newspack-intelligence' ) }
				value={ attributes.heading }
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

export default { View, Controls };
