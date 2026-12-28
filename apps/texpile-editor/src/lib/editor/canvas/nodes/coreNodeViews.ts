// the core's node and mark views of the shared schema every language draws: paragraphs, headings, lists, quotes, dividers, links and colors
import type { CanvasMarkViews, CanvasNodeViews } from '../contracts/nodeViewTypes';
import { documentColorMarkViews } from './documentColorViews';
import { headingNodeView } from './headingView';
import { linkMarkView } from './linkMarkView';
import { listNodeView } from './listView';
import { paragraphNodeView } from './paragraphView';
import { quoteNodeView } from './quoteView';
import { ruleNodeView } from './ruleView';

export function coreNodeViews(): CanvasNodeViews {
	return {
		paragraph: paragraphNodeView,
		heading: headingNodeView,
		list: listNodeView,
		blockquote: quoteNodeView,
		horizontal_rule: ruleNodeView
	};
}

/** `colorViews`: the views of the marks that carry colors, for a language with its own */
export function coreMarkViews(colorViews: CanvasMarkViews = documentColorMarkViews()): CanvasMarkViews {
	return { link: linkMarkView, ...colorViews };
}
