const LAYOUT_STEP = String.raw`#(?:v\([^()]*\)|parbreak\(\))`;
const LAYOUT_HEAD = new RegExp(String.raw`^(?:\s|${LAYOUT_STEP})+`);
const LAYOUT_TAIL = new RegExp(String.raw`(?:(?<!\\)\s|${LAYOUT_STEP})+$`);

/** a run-in head (`[#v(2pt) *#body*]`) drawn as the words it prints in the line */
export function withoutLayoutEdges(markup: string): string {
	const inner = markup.replace(LAYOUT_HEAD, '').replace(LAYOUT_TAIL, '');
	return inner.trim() && inner !== markup.trim() ? inner : markup;
}
