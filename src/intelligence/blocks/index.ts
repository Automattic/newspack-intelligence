/**
 * Every block Intelligence's layouts are composed of, by name: the View a
 * page renders and, where it has settings, the Controls the editor's
 * inspector holds. Each name is a row of `Intelligence_Blocks::BLOCKS`; the
 * substrate's frame hands each View's `editing` prop to every write control
 * inside it (`useWriteControl`), and renders core's layout blocks itself.
 */

import health from './health';
import ask from './ask';
import since from './since';
import needsAttention from './needs-attention';
import watches from './watches';
import week from './week';
import pulse from './pulse';
import entityFacts from './entity-facts';
import related from './related';
import timeline from './timeline';
import trendChart from './trend-chart';
import itemList from './item-list';
import folderBoard from './folder-board';
import graph from './graph';
import type { CompositionViews } from '@newspack-nodes/shared/composition/CompositionView';

/** Each block's view, by name. */
export const BLOCK_VIEWS: CompositionViews = {
	'newspack-intelligence/health': health,
	'newspack-intelligence/ask': ask,
	'newspack-intelligence/since': since,
	'newspack-intelligence/needs-attention': needsAttention,
	'newspack-intelligence/watches': watches,
	'newspack-intelligence/week': week,
	'newspack-intelligence/pulse': pulse,
	'newspack-intelligence/entity-facts': entityFacts,
	'newspack-intelligence/related': related,
	'newspack-intelligence/timeline': timeline,
	'newspack-intelligence/trend-chart': trendChart,
	'newspack-intelligence/item-list': itemList,
	'newspack-intelligence/folder-board': folderBoard,
	'newspack-intelligence/graph': graph,
};
