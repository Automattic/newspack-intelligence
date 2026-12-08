import { useEffect, useId, useRef } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useIntelRead } from '../hooks/useIntelCommand';
import { AnswerBody } from './Answer';
import Skeleton from '@newspack-nodes/shared/components/Skeleton';
import { actorNoun, dayLabel, reasonText, utcDay } from './format';
import { word } from './words';
import { Core } from '@newspack-nodes/runtime';
import {
	arrayOf,
	isBoolean,
	isNumber,
	isString,
	nullable,
	oneOf,
	shaped,
} from '@newspack-nodes/runtime/guards';
import type { ReactElement } from 'react';
import type { Item } from './ItemRow';

/** The one question a kind check asks, as the trace names it. */
const KIND_QUESTION = 'fits_kind';

/**
 * What every step `trace` answers carries (`Graph_Trace::trace()`): when
 * it was taken, UTC seconds, and who took it.
 */
type StepBase = { at: number; actor: string };

type RecordedStep = StepBase & {
	step: 'recorded';
	source: string;
	tier: string;
};

/**
 * A link the item holds, as its entity's survivor, its state the
 * highest-ranked judgment's, else the machine's; `judged` that judgment.
 */
type LinkedStep = StepBase & {
	step: 'linked';
	entity_key: string;
	name: string;
	role: string;
	method: string;
	confidence: number;
	state: string;
	judged: Judgment | null;
};

/** The highest-ranked judgment of a link. */
type Judgment = { state: string; actor: string; at: number };

/** The item's extraction, named for the stage its actor reads as. */
type ExtractedStep = StepBase & {
	step: 'extracted' | 'gated' | 'heuristic';
	kind: string;
	theme: string | null;
	rank_reason: string;
};

type CheckedStep = StepBase & {
	step: 'checked';
	question: string;
	kind: string;
	verdict: string;
};

type ClusteredStep = StepBase & {
	step: 'clustered';
	canonical: boolean;
	copies: number;
};

type TraceStep =
	| RecordedStep
	| LinkedStep
	| ExtractedStep
	| CheckedStep
	| ClusteredStep;

type TraceAnswer = {
	item_key: string;
	title: string | null;
	url: string | null;
	steps: TraceStep[];
	available: boolean;
};

const isRecordedStep = shaped< RecordedStep >( {
	step: oneOf( 'recorded' ),
	at: isNumber,
	actor: isString,
	source: isString,
	tier: isString,
} );

const isLinkedStep = shaped< LinkedStep >( {
	step: oneOf( 'linked' ),
	at: isNumber,
	actor: isString,
	entity_key: isString,
	name: isString,
	role: isString,
	method: isString,
	confidence: isNumber,
	state: isString,
	judged: nullable(
		shaped< Judgment >( { state: isString, actor: isString, at: isNumber } )
	),
} );

const isExtractedStep = shaped< ExtractedStep >( {
	step: oneOf( 'extracted', 'gated', 'heuristic' ),
	at: isNumber,
	actor: isString,
	kind: isString,
	theme: nullable( isString ),
	rank_reason: isString,
} );

const isCheckedStep = shaped< CheckedStep >( {
	step: oneOf( 'checked' ),
	at: isNumber,
	actor: isString,
	question: isString,
	kind: isString,
	verdict: isString,
} );

const isClusteredStep = shaped< ClusteredStep >( {
	step: oneOf( 'clustered' ),
	at: isNumber,
	actor: isString,
	canonical: isBoolean,
	copies: isNumber,
} );

/**
 * @param value A value.
 * @return Whether it is a step the trace writes.
 */
const isTraceStep = ( value: unknown ): value is TraceStep =>
	isRecordedStep( value ) ||
	isLinkedStep( value ) ||
	isExtractedStep( value ) ||
	isCheckedStep( value ) ||
	isClusteredStep( value );

const isTraceAnswer = shaped< TraceAnswer >( {
	item_key: isString,
	title: nullable( isString ),
	url: nullable( isString ),
	steps: arrayOf( isTraceStep ),
	available: isBoolean,
} );

/** Each step the trace writes, as one line in words. */
type StepLines = {
	recorded: ( step: RecordedStep ) => string;
	linked: ( step: LinkedStep ) => string;
	extracted: ( step: ExtractedStep ) => string;
	gated: ( step: ExtractedStep ) => string;
	heuristic: ( step: ExtractedStep ) => string;
	checked: ( step: CheckedStep ) => string;
	clustered: ( step: ClusteredStep ) => string;
};

/**
 * A link step in words, by the state its judgment or the machine left it
 * in: the entity, the method that found it, and who judged it.
 *
 * @return Each state's line.
 */
const linkLines = (): Record<
	string,
	( step: LinkedStep, method: string ) => string
> => ( {
	asserted: ( step, method ) =>
		sprintf(
			/* translators: 1: an entity's name, 2: how it was found, such as "its domain". */
			__( 'Linked to %1$s by %2$s', 'newspack-intelligence' ),
			step.name,
			method
		),
	proposed: ( step, method ) =>
		sprintf(
			/* translators: 1: an entity's name, 2: how it was found, such as "its domain". */
			__(
				'Suggested a link to %1$s by %2$s, not yet reviewed',
				'newspack-intelligence'
			),
			step.name,
			method
		),
	confirmed: ( step, method ) =>
		sprintf(
			/* translators: 1: an entity's name, 2: how it was found, 3: who confirmed it, such as "a curator". */
			__(
				'Linked to %1$s by %2$s, confirmed by %3$s',
				'newspack-intelligence'
			),
			step.name,
			method,
			judgedBy( step )
		),
	rejected: ( step, method ) =>
		sprintf(
			/* translators: 1: an entity's name, 2: how it was found, 3: who rejected it, such as "a curator". */
			__(
				'Linked to %1$s by %2$s, rejected by %3$s',
				'newspack-intelligence'
			),
			step.name,
			method,
			judgedBy( step )
		),
} );

/**
 * Who judged a link a judgment's state names. A link in a judged state
 * carrying no judgment throws.
 *
 * @param step The `linked` step.
 * @return Who judged it, in words.
 */
function judgedBy( step: LinkedStep ): string {
	if ( null === step.judged ) {
		throw new Error(
			`HowRead: judgment on the ${ step.state } link missing`
		);
	}
	return actorNoun( step.judged.actor );
}

/**
 * A theme as a sentence starts: its first letter capitalized.
 *
 * @param theme The theme, as the extraction wrote it.
 * @return The theme.
 */
const sentenceCase = ( theme: string ): string =>
	theme.charAt( 0 ).toUpperCase() + theme.slice( 1 );

/**
 * An extraction in words: the kind it read, the theme it placed the item
 * in when it named one, then why the item ranks.
 *
 * @param step The `extracted` step.
 * @return The line.
 */
function extractedLine( step: ExtractedStep ): string {
	const kind = word( 'kindWords', step.kind );
	const read = step.theme
		? sprintf(
				/* translators: 1: a kind of news, 2: the theme it was placed in. */
				__(
					'Read as %1$s, in the theme “%2$s”.',
					'newspack-intelligence'
				),
				kind,
				sentenceCase( step.theme )
		  )
		: sprintf(
				/* translators: %s: a kind of news. */
				__( 'Read as %s.', 'newspack-intelligence' ),
				kind
		  );
	return `${ read } ${ reasonText( step.rank_reason ) }`;
}

/**
 * A kind check in words. A question the trace does not ask throws.
 *
 * @param step The `checked` step.
 * @return The line.
 */
function checkedLine( step: CheckedStep ): string {
	if ( KIND_QUESTION !== step.question ) {
		throw new Error(
			`HowRead: words for the check "${ step.question }" missing`
		);
	}
	const format =
		'passed' === step.verdict
			? /* translators: %s: a kind of news. */
			  __( 'Checked whether it fits %s: yes', 'newspack-intelligence' )
			: /* translators: %s: a kind of news. */
			  __( 'Checked whether it fits %s: no', 'newspack-intelligence' );
	return sprintf( format, word( 'kindWords', step.kind ) );
}

/**
 * A cluster place in words: whether the item stands for its story, and
 * how many of the story's other copies the reader may read.
 *
 * @param step The `clustered` step.
 * @return The line.
 */
function clusteredLine( step: ClusteredStep ): string {
	if ( 0 === step.copies ) {
		return step.canonical
			? __( 'The main copy of its story', 'newspack-intelligence' )
			: __( 'A copy of another item', 'newspack-intelligence' );
	}
	const format = step.canonical
		? /* translators: %d: the story's other copies the reader may read. */
		  _n(
				'The main copy, merged with %d other',
				'The main copy, merged with %d others',
				step.copies,
				'newspack-intelligence'
		  )
		: /* translators: %d: the story's other copies the reader may read. */
		  _n(
				'A copy, merged with %d other',
				'A copy, merged with %d others',
				step.copies,
				'newspack-intelligence'
		  );
	return sprintf( format, step.copies );
}

/**
 * Each step the trace writes, as one line in words.
 *
 * @return Each step's line.
 */
const stepLines = (): StepLines => ( {
	recorded: ( step ) =>
		sprintf(
			/* translators: 1: the source, such as "Linear", 2: who may read the item, such as "Internal". */
			__( 'Recorded from %1$s; marked %2$s', 'newspack-intelligence' ),
			word( 'sourceWords', step.source ),
			word( 'tierWords', step.tier )
		),
	linked: ( step ) => {
		const line = linkLines()[ step.state ];
		if ( ! line ) {
			throw new Error(
				`HowRead: words for the link state "${ step.state }" missing`
			);
		}
		return line( step, word( 'methodWords', step.method ) );
	},
	extracted: extractedLine,
	gated: () =>
		__(
			'Gated: about its own publisher’s journalism, so not extracted',
			'newspack-intelligence'
		),
	heuristic: () =>
		__(
			'Not read by the model: a fallback summary',
			'newspack-intelligence'
		),
	checked: checkedLine,
	clustered: clusteredLine,
} );

/**
 * One step in words.
 *
 * @param step The step.
 * @return The line.
 */
function lineOf( step: TraceStep ): string {
	const lines = stepLines();
	switch ( step.step ) {
		case 'recorded':
			return lines.recorded( step );
		case 'linked':
			return lines.linked( step );
		case 'checked':
			return lines.checked( step );
		case 'clustered':
			return lines.clustered( step );
		default:
			return lines[ step.step ]( step );
	}
}

/**
 * The drawer laying out how one item was read (`trace`): a heading taking
 * focus as it opens, the item's title, and each step of its record in the
 * order the pipeline took them, one line in words beside who took it and
 * its UTC day (`dayLabel()`), as the row's meta line dates the item. Close
 * and Escape close it.
 *
 * @param props The item to trace and how to close the drawer.
 * @return The drawer.
 */
export default function HowRead( {
	item,
	onClose,
}: {
	/** The item. */
	item: Item;
	/** Closes the drawer. */
	onClose: () => void;
} ): ReactElement {
	const read = useIntelRead(
		`trace:${ useId() }`,
		'trace',
		[ item.item_key ],
		isTraceAnswer
	);
	const headingId = useId();
	const heading = useRef< HTMLHeadingElement >( null );
	useEffect( () => {
		if ( ! heading.current ) {
			throw new Error( 'HowRead: heading missing' );
		}
		heading.current.focus();
	}, [] );
	const today = utcDay( Math.floor( Core.now() ) );
	return (
		// eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape bubbles up from the controls inside; the region takes no input itself.
		<div
			role="region"
			aria-labelledby={ headingId }
			className="newspack-intelligence__drawer newspack-intelligence__how-read"
			onKeyDown={ ( event ) => 'Escape' === event.key && onClose() }
		>
			<div className="newspack-intelligence__actions">
				<h4 id={ headingId } tabIndex={ -1 } ref={ heading }>
					{ __( 'How this was read', 'newspack-intelligence' ) }
				</h4>
				<button
					type="button"
					className="button button-small"
					onClick={ onClose }
				>
					{ __( 'Close', 'newspack-intelligence' ) }
				</button>
			</div>
			<p className="newspack-nodes-status is-muted">{ item.title }</p>
			<AnswerBody
				read={ read }
				skeleton={ <Skeleton shape="line" count={ 4 } /> }
			>
				{ ( answer ) => (
					<ol className="newspack-intelligence__steps">
						{ /* A step has no identity but its place in the record. */ }
						{ answer.steps.map( ( step, place ) => (
							<li key={ place }>
								<span className="newspack-intelligence__step-said">
									{ lineOf( step ) }
								</span>
								<span className="newspack-nodes-status is-muted newspack-intelligence__step-by">
									{ sprintf(
										/* translators: 1: who took the step, such as "a curator", 2: its day. */
										__(
											'By %1$s, %2$s',
											'newspack-intelligence'
										),
										actorNoun( step.actor ),
										dayLabel( utcDay( step.at ), today )
									) }
								</span>
							</li>
						) ) }
					</ol>
				) }
			</AnswerBody>
		</div>
	);
}
