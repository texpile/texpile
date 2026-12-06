import { faceElement, setLook } from '$lib/editor/canvas';
import type { ChipFace } from '$lib/editor/visual/extensions/drawnChips/chipFace';

const ALIGNS: Record<string, 'center' | 'right'> = { centering: 'center', Centering: 'center', raggedleft: 'right', RaggedLeft: 'right' };

/** a group led by \centering: its content on a line of its own, set as the switch sets it */
export function alignedPart(name: string, parts: ChipFace[]): ChipFace | ChipFace[] {
	const align = ALIGNS[name];
	if (!align || !parts.length) return parts;
	const dom = faceElement('div', 'drawn-aligned');
	setLook(dom, { display: 'block', textAlign: align });
	for (const part of parts) dom.appendChild(part.dom);
	return {
		dom,
		line: true,
		reads: parts.flatMap((part) => part.reads ?? []),
		decorate: (decorations) => parts.forEach((part) => part.decorate?.(decorations)),
		destroy: () => parts.forEach((part) => part.destroy?.()),
		actions: () => parts.flatMap((part) => part.actions?.() ?? [])
	};
}
