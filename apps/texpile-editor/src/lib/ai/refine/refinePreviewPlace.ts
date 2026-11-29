// the bottom left of a suggestion on screen, so a Refine result's keep or discard bar sits right under it
import { editorViewStore, sourceCmView } from '$lib/stores/editorStore';
import { pmSuggestionsKey } from '$lib/editor/visual/extensions/pmSuggestionsState';
import { liveSuggestionRanges } from '$lib/editor/source/cmSuggestions';

/** `right`: where the text column ends, so the bar stays off the comment margin */
type ScreenSpot = { left: number; bottom: number; right: number };

function spanOf(ranges: { id: string; from: number; to: number }[], id: string): { from: number; to: number } | null {
	const own = ranges.filter((r) => r.id === id);
	return own.length ? { from: Math.min(...own.map((r) => r.from)), to: Math.max(...own.map((r) => r.to)) } : null;
}

export function suggestionSpot(id: string): ScreenSpot | null {
	const visual = editorViewStore.current;
	if (visual?.dom.checkVisibility()) {
		const span = spanOf(pmSuggestionsKey.getState(visual.state)?.ranges ?? [], id);
		if (!span) return null;
		const right = visual.canvas.sheetClientRect().right;
		const rects = visual.canvas.rangeClientRects(span.from, span.to);
		if (rects.length) return { left: Math.min(...rects.map((r) => r.left)), bottom: Math.max(...rects.map((r) => r.bottom)), right };
		const at = visual.coordsAtPos(span.from);
		return { left: at.left, bottom: at.bottom, right };
	}
	const cm = sourceCmView.current;
	const span = cm && spanOf(liveSuggestionRanges(cm.state), id);
	if (!cm || !span) return null;
	const start = cm.coordsAtPos(span.from, 1);
	const end = cm.coordsAtPos(span.to, -1);
	const right = cm.contentDOM.getBoundingClientRect().right;
	return start && end ? { left: Math.min(start.left, end.left), bottom: Math.max(start.bottom, end.bottom), right } : null;
}
