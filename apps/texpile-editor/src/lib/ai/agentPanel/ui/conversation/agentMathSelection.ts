const FORMULA = '.agent-math, .agent-math-block';
const SELECTED = 'agent-math-selected';

function formulaAround(node: Node): Element | null {
	return (node instanceof Element ? node : node.parentElement)?.closest(FORMULA) ?? null;
}

function formulaSource(formula: Element): string {
	const latex = formula.getAttribute('aria-label') ?? '';
	return formula.classList.contains('agent-math-block') ? `$$${latex}$$` : `$${latex}$`;
}

// a formula copies as its LaTeX, whole even when the selection cuts through it
export function copyMathAsLatex(event: ClipboardEvent): void {
	const selection = getSelection();
	if (!selection?.rangeCount || selection.isCollapsed || !event.clipboardData) return;
	const range = selection.getRangeAt(0).cloneRange();
	const first = formulaAround(range.startContainer);
	const last = formulaAround(range.endContainer);
	if (first) range.setStartBefore(first);
	if (last) range.setEndAfter(last);
	const fragment = range.cloneContents();
	const formulas = fragment.querySelectorAll(FORMULA);
	if (!formulas.length) return;
	for (const formula of formulas) formula.replaceWith(formulaSource(formula));
	// innerText needs the copy laid out, for the blank line between paragraphs that textContent drops
	const copy = document.createElement('div');
	copy.style.cssText = 'position: fixed; left: -10000px; top: 0; white-space: normal';
	copy.append(fragment);
	document.body.append(copy);
	event.clipboardData.setData('text/plain', copy.innerText);
	event.clipboardData.setData('text/html', copy.innerHTML);
	copy.remove();
	event.preventDefault();
}

function tintFormulasIn(conversation: HTMLElement): void {
	const selection = getSelection();
	const live = selection && !selection.isCollapsed ? selection : null;
	for (const formula of conversation.querySelectorAll(live ? FORMULA : `.${SELECTED}`))
		formula.classList.toggle(SELECTED, !!live?.containsNode(formula, true));
}

// a formula the selection reaches shows as one tint, since it copies whole; per glyph it was patchy
export function tintSelectedFormulas(conversation: HTMLElement): () => void {
	function tint() {
		tintFormulasIn(conversation);
	}
	document.addEventListener('selectionchange', tint);
	return () => document.removeEventListener('selectionchange', tint);
}
