/**
 * The DataViews view Search holds: the search before anything is asked, the
 * view a Briefing line or an ask names, and the view read as the `search`
 * command's own args.
 */

import { commandArgs } from '../hooks/useIntelCommand';
import { listOf } from '../components/lensDraft';
import type { Filter, View, ViewList } from '@wordpress/dataviews';

/** The fields a view may leave out that Search always holds. */
type Held = {
	search: string;
	filters: Filter[];
	page: number;
	perPage: number;
};

/**
 * A view naming no layout options, so any layout's type may replace its
 * own.
 */
export type PlainView = Omit< ViewList, 'layout' > & Held;

/** The view Search holds, in any layout. */
export type SearchView = View & Held;

/** The `search` options one filter names. */
type FilterArgs = Record< string, string | string[] >;

/** The items a page of results holds. */
const PER_PAGE = 20;

/**
 * Each filter field by the args its value names: a list's values repeat its
 * one arg, a topic's text repeats it at each comma, and the day's bounds name
 * `since` and `until` by operator, each bound counted in; an operator naming
 * no bound throws.
 */
const FILTER_ARGS: Record<
	string,
	( filter: Pick< Filter, 'operator' | 'value' > ) => FilterArgs
> = {
	kind: ( { value } ) => ( { kind: value ?? [] } ),
	topic: ( { value } ) => ( { topic: listOf( value ?? '' ) } ),
	role: ( { value } ) => ( { role: value ?? [] } ),
	source: ( { value } ) => ( { source: value ?? [] } ),
	lens: ( { value } ) => ( { lens: value ?? '' } ),
	entity: ( { value } ) => ( { entity: value ?? '' } ),
	day: ( { operator, value } ): FilterArgs => {
		if ( 'between' === operator ) {
			return { since: value?.[ 0 ] ?? '', until: value?.[ 1 ] ?? '' };
		}
		if ( 'afterInc' === operator ) {
			return { since: value ?? '' };
		}
		if ( 'beforeInc' === operator ) {
			return { until: value ?? '' };
		}
		throw new Error(
			`searchView: day bound for operator ${ operator } missing`
		);
	},
};

/**
 * Each filter a line or an ask names by the view filter it reads as: a list
 * as its comma-separated values, a topic, a lens and an entity as given.
 */
const NAMED: Record< string, ( text: string ) => Filter > = {
	kind: ( text ) => ( {
		field: 'kind',
		operator: 'isAny',
		value: listOf( text ),
	} ),
	role: ( text ) => ( {
		field: 'role',
		operator: 'isAny',
		value: listOf( text ),
	} ),
	source: ( text ) => ( {
		field: 'source',
		operator: 'isAny',
		value: listOf( text ),
	} ),
	topic: ( text ) => ( { field: 'topic', operator: 'is', value: text } ),
	lens: ( text ) => ( { field: 'lens', operator: 'is', value: text } ),
	entity: ( text ) => ( { field: 'entity', operator: 'is', value: text } ),
};

/**
 * The search before anything is asked: the first page of a list, unfiltered,
 * in the order the server picks for what it is asked.
 *
 * @return The view.
 */
export function newView(): PlainView {
	return {
		type: 'list',
		search: '',
		filters: [],
		page: 1,
		perPage: PER_PAGE,
		fields: [],
	};
}

/**
 * A view DataViews hands back, as Search holds it: a field it leaves out at
 * the value `newView()` gives it.
 *
 * @param view The view.
 * @return The view Search holds.
 */
export function searchViewOf( view: View ): SearchView {
	const first = newView();
	return {
		...view,
		search: view.search ?? first.search,
		filters: view.filters ?? first.filters,
		page: view.page ?? first.page,
		perPage: view.perPage ?? first.perPage,
	};
}

/**
 * The day filter `since` and `until` name: a span when both do, else the one
 * bound given, or none.
 *
 * @param since The first day, Y-m-d.
 * @param until The last day, Y-m-d.
 * @return The filter, or none.
 */
function dayFilter( since?: string, until?: string ): Filter[] {
	if ( since && until ) {
		return [
			{ field: 'day', operator: 'between', value: [ since, until ] },
		];
	}
	if ( since ) {
		return [ { field: 'day', operator: 'afterInc', value: since } ];
	}
	return until
		? [ { field: 'day', operator: 'beforeInc', value: until } ]
		: [];
}

/**
 * A fresh view on the filters named, as a Briefing line or an ask names
 * them: `q` the words, each list's values comma-separated, and `since` and
 * `until` days; a filter named blank is left out.
 *
 * @param  named The filters, by name.
 * @return The view.
 * @throws {Error} For a filter Search does not take.
 */
export function namedView( named: Record< string, string > ): PlainView {
	const { q = '', since, until, ...lists } = named;
	return {
		...newView(),
		search: q,
		filters: [
			...Object.entries( lists )
				.filter( ( [ name, text ] ) => {
					if ( ! NAMED[ name ] ) {
						throw new Error(
							`searchView: search filter ${ name } missing`
						);
					}
					return '' !== text;
				} )
				.map( ( [ name, text ] ) => NAMED[ name ]( text ) ),
			...dayFilter( since, until ),
		],
	};
}

/**
 * The `search` tokens a view names: its words as `q`, each filter in the
 * order the view holds them, its sort's field when it names one, a page of
 * `perPage` and the offset of its page, left out on the first.
 *
 * @param  view The view.
 * @return The tokens.
 * @throws {Error} For a filter field `search` does not take, or a day
 *                 operator naming no bound.
 */
export function viewToArgs( view: SearchView ): string[] {
	const offset = ( view.page - 1 ) * view.perPage;
	return [
		...commandArgs( { q: view.search } ),
		...view.filters.flatMap( ( filter ) => {
			const args = FILTER_ARGS[ filter.field ];
			if ( ! args ) {
				throw new Error(
					`searchView: search filter ${ filter.field } missing`
				);
			}
			return commandArgs( args( filter ) );
		} ),
		...commandArgs( {
			sort: view.sort?.field ?? '',
			limit: view.perPage,
			...( 0 < offset ? { offset } : {} ),
		} ),
	];
}
