import { useMemo } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { VisuallyHidden } from '@wordpress/components';
import * as d3 from 'd3';
import { Core } from '@newspack-nodes/runtime';
import AreaTimeChart from '@newspack-nodes/shared/components/AreaTimeChart';
import { chartColor } from '@newspack-nodes/shared/hooks/useTimeChart';
import { integerTicks } from '@newspack-nodes/shared/utils/axis-ticks';
import Cite from './Cite';
import { SaveButton } from './ItemRow';
import PulseLine, { spanWords } from './PulseLine';
import { dayLabel, shownDay, usualPhrase, utcDay } from './format';
import { word, words } from './words';
import type { ReactElement } from 'react';
import type { AxisFormatter } from '@newspack-nodes/shared/utils/axis-ticks';
import type { Citation, NamedEntity, SaveItem } from './ItemRow';

/**
 * One bucket of a series `signals` answers, its UTC day, its count and
 * whether it holds a day the view looks back over (`Graph_Query::series()`).
 */
export type TrendPoint = { bucket: string; count: number; in_window: boolean };

/** The bucket holding now. */
export type SoFar = { bucket: string; count: number };

/**
 * A row `trends` counts (`Graph_Query::counts()`): its bucket, its value on
 * the axis and its stories, a theme row naming its open clients, citing its
 * newest items.
 */
type TrendRow = {
	/** Its UTC day. */
	bucket: string;
	/** The kind, topic or theme. */
	value: string;
	/** The stories counted. */
	count: number;
	/** A theme row's open clients. */
	clients?: NamedEntity[];
	/** Its newest items. */
	items: Citation[];
};

export type TrendsAnswer = {
	rows: TrendRow[];
	by: string;
	bucket: string;
	available: boolean;
};

/**
 * A signal `signals` answers (`Graph_Query::signals()`): its axis and
 * rule, its bucket and what it counts, null for a drop or a silence, its
 * count against its usual range, its own series and bucket so far, citing
 * the bucket's newest items.
 */
export type Signal = {
	/** Its axis. */
	axis: 'about' | 'publisher';
	/** Its rule. */
	signal: 'spike' | 'burst' | 'drop' | 'silent';
	/** Its UTC day. */
	bucket: string;
	/** The axis it counts by. */
	by: string | null;
	/** The value it counts. */
	value: string | null;
	/** The bucket's stories. */
	count: number;
	/** Its usual range. */
	usual: { mean: number; low: number; high: number };
	/** Its series, the latest first. */
	trend: TrendPoint[];
	/** Its bucket so far. */
	partial: SoFar;
	/** The bucket's newest items. */
	items: Citation[];
};

/** What `signals` answers: its signals and the pulse beside them. */
export type SignalsAnswer = {
	/** The latest complete bucket's signals. */
	signals: Signal[];
	/** The stories counted per bucket, the latest first. */
	trend: TrendPoint[];
	/** The bucket holding now, null with no window to read. */
	partial: SoFar | null;
	/** Whether any axis held the history its rule judges by. */
	judged: boolean;
	/** The span counted, null with no window to read. */
	bucket: string | null;
	/** The buckets a change is measured against. */
	baseline_buckets: number;
	/** False when the graph would not open. */
	available: boolean;
};

/** The newest buckets a trend chart draws, as many as a signal's history. */
const CHART_BUCKETS = 8;

/** The most values a trend chart draws a series for, the largest first. */
const CHART_VALUES = 5;

/** The trend chart's height in pixels, axis margins included. */
const CHART_HEIGHT = 180;

/** Stories, whole ones, ticked at whole steps. */
const formatStories: AxisFormatter = d3.format( 'd' );
formatStories.tickValues = integerTicks;

/**
 * The axis formatter whatever the peak: every count is whole stories.
 *
 * @return The formatter.
 */
const storiesFor = (): AxisFormatter => formatStories;

/** The most series that skip the third palette slot, which is the accent. */
const FEW_SERIES = 3;

/** Seconds in a UTC day. */
const DAY_SECONDS = 86400;

/**
 * The colour each value takes from its rank in a chart of `count` series:
 * three or fewer take palette slots 1, 2 and 4, so no two are the accent.
 *
 * @testonly Tests hold each rank's slot; the chart reads it itself.
 *
 * @param    count How many series the chart draws.
 * @return A rank's CSS colour value.
 */
export const rankColor =
	( count: number ): ( ( value: string, index: number ) => string ) =>
	( _value, index ) =>
		chartColor( count <= FEW_SERIES && 2 === index ? 3 : index );

/**
 * A signal's count beside what is usual (`usualPhrase()`).
 *
 * @testonly Only `Signals` reads it, and only tests render `Signals`.
 *
 * @param    signal A signal as `signals` answers it.
 * @return The count.
 */
export const againstBaseline = ( signal: Signal ): string =>
	sprintf(
		/* translators: 1: the bucket's count, 2: what is usual, as "usually under 1". */
		__( '%1$d, %2$s', 'newspack-intelligence' ),
		signal.count,
		usualPhrase( signal.usual.mean )
	);

/**
 * A trend or signal value as shown: a kind by its word, any other value, a
 * topic or a theme, as answered, since a theme never names a kind.
 *
 * @param value The value.
 * @return The value shown.
 */
const valueText = ( value: string ): string =>
	words( 'kindWords' )[ value ] ?? value;

/**
 * A trend value as a chart names it: a theme in sentence case, any other as
 * `valueText()` shows it.
 *
 * @param value The value.
 * @param by    The axis it falls on.
 * @return The value shown.
 */
const seriesText = ( value: string, by: string ): string =>
	'theme' === by
		? value.charAt( 0 ).toUpperCase() + value.slice( 1 )
		: valueText( value );

/**
 * A signal in words (`signalWords`): a spike names the value that jumped,
 * and any other signal is its word, then the value it counts when it counts
 * one.
 *
 * @param signal A signal as `signals` answers it.
 * @return The value.
 */
export const signalValue = ( signal: Signal ): string => {
	const said = word( 'signalWords', signal.signal );
	if ( 'spike' === signal.signal ) {
		// The word is a translated template naming one value, `%s` or `%1$s`.
		const value = valueText( String( signal.value ) );
		return said.replace( /%(?:1\$)?s/, () => value );
	}
	return null === signal.value
		? said
		: sprintf(
				/* translators: 1: the signal, 2: the value it counts. */
				__( '%1$s: %2$s', 'newspack-intelligence' ),
				said,
				valueText( signal.value )
		  );
};

/**
 * A table's column headings: the span its rows count, the axis its values
 * fall on, the count and the examples; a span or an axis it is not given
 * reads generically.
 *
 * @param span The span, `day`, `week` or `month`.
 * @param axis The axis, `kind`, `topic` or `theme`.
 * @return The headings.
 */
const headings = ( span: string | null, axis: string | null ): string[] => [
	span ? word( 'spanWords', span ) : __( 'When', 'newspack-intelligence' ),
	axis ? word( 'axisWords', axis ) : __( 'What', 'newspack-intelligence' ),
	__( 'Items', 'newspack-intelligence' ),
	__( 'Examples', 'newspack-intelligence' ),
];

/**
 * Trend rows, or signals: each bucket, a date that does not wrap, and value
 * with its count, citing the newest items the row counts, each with the
 * control saving it to a folder for a curator. A row answering no `items`
 * shows none. The headings name the span and the axis when given.
 *
 * @testonly Only `Signals` renders it, and only tests render `Signals`.
 *
 * @param    props The rows, their span and axis, and how each shows.
 * @return The table.
 */
export default function TrendTable< R extends TrendRow | Signal >( {
	rows,
	span = null,
	axis = null,
	value = ( row ) => valueText( row.value ),
	count = ( row ) => row.count,
	onSave,
}: {
	/** The rows `trends` or `signals` answers. */
	rows: R[];
	/** The span the rows count. */
	span?: string | null;
	/** The axis the values fall on. */
	axis?: string | null;
	/** A row's value as shown. */
	value?: ( row: R ) => string;
	/** A row's count as shown. */
	count?: ( row: R ) => string | number;
	/** Saves a cited item; absent for a reader. */
	onSave?: SaveItem;
} ): ReactElement {
	return (
		<table className="newspack-nodes-table">
			<thead>
				<tr>
					{ headings( span, axis ).map( ( heading ) => (
						<th key={ heading } scope="col">
							{ heading }
						</th>
					) ) }
				</tr>
			</thead>
			<tbody>
				{ rows.map( ( row ) => (
					<tr key={ rowKey( row ) }>
						<td className="newspack-intelligence__date">
							{ row.bucket }
						</td>
						<td className="newspack-intelligence__value">
							{ value( row ) }
						</td>
						<td>{ count( row ) }</td>
						<td>
							<ul className="newspack-intelligence__facts">
								{ ( row.items ?? [] ).map( ( item ) => (
									<li key={ item.item_key }>
										<Cite
											url={ item.url }
											title={ item.title }
										/>{ ' ' }
										<SaveButton
											item={ item }
											onSave={ onSave }
										/>
									</li>
								) ) }
							</ul>
						</td>
					</tr>
				) ) }
			</tbody>
		</table>
	);
}

/**
 * A signals answer as its pulse line (`PulseLine`, its props read by
 * `pulseOf()`), then, when anything signals, the signals as a table, each
 * counted against its usual mean.
 *
 * @testonly No view or block renders it; only its tests do.
 *
 * @param    props The answer and how its rows show.
 * @return The signals.
 */
export function Signals( {
	answer,
	value,
	onSave,
}: {
	/** The answer `signals` gave. */
	answer: SignalsAnswer;
	/** A signal's value as its row shows it. */
	value?: ( row: Signal ) => string;
	/** Saves a cited item; absent for a reader. */
	onSave?: SaveItem;
} ): ReactElement {
	return (
		<>
			<PulseLine { ...pulseOf( answer ) } />
			{ 0 < answer.signals.length && (
				<TrendTable
					rows={ answer.signals }
					span={ answer.bucket }
					value={ value }
					count={ againstBaseline }
					onSave={ onSave }
				/>
			) }
		</>
	);
}

/**
 * A signals answer as a pulse line's props: its first signal, named by the
 * value it counts (`valueText()`), capitalized, else by the signal itself (`signalValue()`),
 * with that signal's own series, its own bucket so far and usual range; with
 * none, its totals and no range, since the rules judge only a signal's own
 * series.
 *
 * @param answer The answer `signals` gave: `signals`, `trend`, `partial`,
 *               `judged`, `bucket` and `baseline_buckets`.
 * @return The props.
 */
export function pulseOf( answer: Omit< SignalsAnswer, 'available' > ): {
	signal: Signal | null;
	subject: string;
	trend: TrendPoint[];
	partial: SoFar | null;
	judged: boolean;
	several: boolean;
	words: ReturnType< typeof spanWords >;
} {
	const [ shown = null ] = answer.signals;
	let subject = '';
	if ( shown ) {
		subject =
			null === shown.value
				? signalValue( shown )
				: valueText( String( shown.value ) );
	}
	const { trend, partial } = shown ?? answer;
	return {
		signal: shown,
		subject: subject.charAt( 0 ).toUpperCase() + subject.slice( 1 ),
		trend: counted( trend, partial ) ? trend : [],
		partial,
		judged: answer.judged,
		several: 1 < answer.signals.length,
		words: spanWords( answer.bucket, answer.baseline_buckets ),
	};
}

/**
 * Whether a series counted anything, in its window or in the bucket still
 * running, since a line of zeros draws nothing worth reading.
 *
 * @param trend   The series.
 * @param partial The bucket holding now.
 * @return Whether it counted.
 */
const counted = (
	trend: Array< { count: number; in_window: boolean } >,
	partial: { count: number } | null
): boolean =>
	0 < ( partial?.count ?? 0 ) ||
	trend.some( ( point ) => point.in_window && 0 < point.count );

/**
 * A row's key: its axis and kind when a signal, its bucket and its value.
 *
 * @param row A trend row or a signal.
 * @return The key.
 */
const rowKey = ( row: {
	axis?: string;
	signal?: string;
	bucket: string;
	value: string | null;
} ): string => [ row.axis, row.signal, row.bucket, row.value ].join( ' ' );

/**
 * The first UTC day of the bucket holding `now`, Y-m-d, as the server's
 * BUCKETS spell it: the day, the Monday of the week, or the month's first.
 *
 * @param span The span, `day`, `week` or `month`.
 * @param now  UTC seconds.
 * @return The day.
 */
function runningBucket( span: string, now: number ): string {
	const day = new Date(
		Math.floor( now / DAY_SECONDS ) * DAY_SECONDS * 1000
	);
	if ( 'week' === span ) {
		day.setUTCDate( day.getUTCDate() - ( ( day.getUTCDay() + 6 ) % 7 ) );
	} else if ( 'month' === span ) {
		day.setUTCDate( 1 );
	}
	return day.toISOString().slice( 0, 10 );
}

/**
 * The words naming the bucket still running, for its bar.
 *
 * @param span The span, `day`, `week` or `month`.
 * @return The label.
 */
const runningLabel = ( span: string ): string =>
	( {
		day: __( 'today', 'newspack-intelligence' ),
		week: __( 'this week', 'newspack-intelligence' ),
		month: __( 'this month', 'newspack-intelligence' ),
	} )[ span ];

/**
 * A slot's words in the chart's tooltip, by the span it counts: its UTC
 * day, "Week of %s" or "Month of %s", the bucket still running so far.
 *
 * @param span    The span, `day`, `week` or `month`.
 * @param running The running bucket's UTC day, Y-m-d.
 * @return The words for a slot's date.
 */
const slotWords = ( span: string, running: string ) => ( at: Date ) => {
	const bucket = at.toISOString().slice( 0, 10 );
	const day = shownDay( bucket );
	let named = day;
	if ( 'week' === span ) {
		/* translators: %s: the day the week starts, as "9 Nov". */
		named = sprintf( __( 'Week of %s', 'newspack-intelligence' ), day );
	} else if ( 'month' === span ) {
		/* translators: %s: the day the month starts, as "1 Nov". */
		named = sprintf( __( 'Month of %s', 'newspack-intelligence' ), day );
	}
	return bucket === running
		? sprintf(
				/* translators: %s: the bucket still running, as "Week of 9 Nov". */
				__( '%s, so far', 'newspack-intelligence' ),
				named
		  )
		: named;
};

/**
 * A trends answer as the series the shared time chart draws: the
 * CHART_BUCKETS complete buckets before the running one, oldest first, each
 * a UTC day, counted back one bucket start at a time as the server's
 * `bucket_starts()` counts them, so an empty bucket keeps its slot; and
 * the CHART_VALUES values counting the most over them, the largest first,
 * then by value, each a count per bucket, 0 where a bucket counts none; and
 * the bucket still running apart, never a point on the line, its total
 * every value's and each value's count keyed by its series' label.
 *
 * @param answer The answer `trends` gave, its rows newest bucket first.
 * @param now    UTC seconds.
 * @return The series.
 */
function trendSeries(
	{ rows, by, bucket: span }: Omit< TrendsAnswer, 'available' >,
	now: number
): {
	series: Array< {
		label: string;
		values: Array< { date: Date; value: number } >;
	} >;
	partial: {
		bucket: string;
		count: number;
		counts: Record< string, number >;
		label: string;
	} | null;
} {
	const running = runningBucket( span, now );
	const buckets = [ running ];
	while ( buckets.length <= CHART_BUCKETS ) {
		const start = Date.parse( `${ buckets[ 0 ] }T00:00:00Z` ) / 1000;
		buckets.unshift( runningBucket( span, start - 1 ) );
	}
	buckets.pop();
	const counts = new Map< string, Record< string, number > >();
	const soFar: Record< string, number > = {};
	for ( const row of rows ) {
		if ( row.bucket === running ) {
			soFar[ seriesText( String( row.value ), by ) ] = row.count;
		} else if ( buckets.includes( row.bucket ) ) {
			const value = String( row.value );
			counts.set( value, {
				...counts.get( value ),
				[ row.bucket ]: row.count,
			} );
		}
	}
	const total = ( per: Record< string, number > ) =>
		Object.values( per ).reduce( ( sum, n ) => sum + n, 0 );
	const series = [ ...counts ]
		.sort(
			( [ a, x ], [ b, y ] ) =>
				total( y ) - total( x ) || a.localeCompare( b )
		)
		.slice( 0, CHART_VALUES )
		.map( ( [ label, per ] ) => ( {
			label: seriesText( label, by ),
			values: buckets.map( ( bucket ) => ( {
				date: new Date( `${ bucket }T00:00:00Z` ),
				value: per[ bucket ] ?? 0,
			} ) ),
		} ) );
	const partial = rows.some( ( row ) => row.bucket === running )
		? {
				bucket: running,
				count: total( soFar ),
				counts: soFar,
				label: runningLabel( span ),
		  }
		: null;
	return { series, partial };
}

/**
 * A time tick by its day and short month, "5 Oct", the year only when it is
 * not this one's; d3 places a tick at a local midnight, so the local date.
 *
 * @param at The tick.
 * @return Its words.
 */
const tickDay = ( at: Date ): string =>
	dayLabel(
		[
			at.getFullYear(),
			String( at.getMonth() + 1 ).padStart( 2, '0' ),
			String( at.getDate() ).padStart( 2, '0' ),
		].join( '-' ),
		utcDay( Math.floor( Core.now() ) )
	);

/**
 * A trend chart's title: its heading, its `%s` the axis it counts in lower
 * case, since a curator's heading is a template naming one value.
 *
 * @param heading The heading.
 * @param by      The axis.
 * @return The title.
 */
export const chartTitle = ( heading: string, by: string ): string => {
	const axis = word( 'axisWords', by ).toLowerCase();
	return heading.replace( /%(?:1\$)?s/, () => axis );
};

/**
 * A trends answer as one compact time chart, the shared `AreaTimeChart`: a
 * series per value over the newest complete buckets (`trendSeries()`), the
 * bucket still running a hatched stack of its values beside them, its
 * values in the tooltip, titled by `heading` with
 * the axis it counted in its `%s`, stacked or drawn as lines as `style`
 * says until the reader flips it, its legend picking a value. A screen
 * reader is handed every row as a visually hidden table of its bucket,
 * value and count; no rows draw nothing.
 *
 * @param props The answer, the title and how the series draw.
 * @return The chart.
 */
export function TrendChart( {
	answer,
	heading,
	style,
}: {
	/** The answer `trends` gave. */
	answer: Omit< TrendsAnswer, 'available' >;
	/** The title, `%s` the axis. */
	heading: string;
	/** How the series draw at first. */
	style: 'stack' | 'lines';
} ): ReactElement | null {
	const { series, partial } = useMemo(
		() => trendSeries( answer, Core.now() ),
		[ answer ]
	);
	const formatSlot = useMemo(
		() =>
			slotWords(
				answer.bucket,
				runningBucket( answer.bucket, Core.now() )
			),
		[ answer ]
	);
	if ( 0 === answer.rows.length ) {
		return null;
	}
	const title = chartTitle( heading, answer.by );
	return (
		<>
			<AreaTimeChart
				series={ series }
				yFormatFor={ storiesFor }
				colorAt={ rankColor( series.length ) }
				title={ title }
				height={ CHART_HEIGHT }
				storageKey="newspack-intelligence:lens-trends"
				yLabel={ __( 'Items', 'newspack-intelligence' ) }
				stacked={ 'stack' === style }
				formatX={ tickDay }
				partial={ partial ?? undefined }
				formatSlot={ formatSlot }
			/>
			<VisuallyHidden>
				<table>
					<caption>
						{ __( 'Trend rows', 'newspack-intelligence' ) }
					</caption>
					<thead>
						<tr>
							{ headings( null, null )
								.slice( 0, 3 )
								.map( ( one ) => (
									<th key={ one } scope="col">
										{ one }
									</th>
								) ) }
						</tr>
					</thead>
					<tbody>
						{ answer.rows.map( ( row ) => (
							<tr key={ rowKey( row ) }>
								<td>{ row.bucket }</td>
								<td>
									{ seriesText(
										String( row.value ),
										answer.by
									) }
								</td>
								<td>{ row.count }</td>
							</tr>
						) ) }
					</tbody>
				</table>
			</VisuallyHidden>
		</>
	);
}
