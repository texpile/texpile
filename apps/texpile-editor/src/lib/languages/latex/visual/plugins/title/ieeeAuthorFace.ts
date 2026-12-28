import {
	destroyParts,
	mandatoryArgs,
	trimmedParts,
	type ChipFace,
	type LatexFaceCore,
	type SourceUnit,
	type TreeCall
} from '$lib/languages/latex/visual/core';
import { faceElement, setLook, type StyleLook } from '$lib/editor/canvas';

const LINES: [command: string, className: string, look: StyleLook][] = [
	['IEEEauthorblockN', 'ieee-author-name', { fontWeight: '600' }],
	['IEEEauthorblockA', 'ieee-author-affil', { fontSize: 'var(--text-sm)', color: 'var(--muted-text)' }]
];

function splitAt(units: SourceUnit[], name: string): SourceUnit[][] {
	const parts: SourceUnit[][] = [[]];
	for (const unit of units) {
		if (unit.call?.name === name) parts.push([]);
		else parts.at(-1)!.push(unit);
	}
	return parts;
}

function linesOf(units: SourceUnit[], name: string, core: LatexFaceCore): SourceUnit[][] {
	const bodies = units.flatMap(({ call }) => (call?.name === name ? mandatoryArgs(call).map((arg) => arg.body) : []));
	return bodies.flatMap((body) => (body ? splitAt(core.unitsOf(body), '\\') : []));
}

/** IEEEtran's \author, whose names and addresses stand in blocks of their own, as the row of authors it prints */
export function ieeeAuthorFace(call: TreeCall, core: LatexFaceCore): ChipFace | undefined {
	const body = mandatoryArgs(call)[0]?.body;
	const units = body ? core.unitsOf(body) : [];
	if (!units.some((unit) => unit.call?.name === 'IEEEauthorblockN')) return undefined;
	const dom = faceElement('div', 'ieee-authors');
	setLook(dom, { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.75em 2.5em' });
	const drawn: ChipFace[] = [];
	for (const author of splitAt(units, 'and')) {
		const card = dom.appendChild(faceElement('div', 'ieee-author'));
		setLook(card, { textAlign: 'center' });
		for (const [command, className, look] of LINES)
			for (const line of linesOf(author, command, core)) {
				const parts = trimmedParts(core.drawUnits(line));
				if (!parts) {
					destroyParts(drawn);
					return undefined;
				}
				if (!parts.length) continue;
				drawn.push(...parts);
				const row = card.appendChild(faceElement('div', className));
				setLook(row, look);
				row.append(...parts.map((part) => part.dom as typeof row));
			}
	}
	return { dom, line: true, destroy: () => destroyParts(drawn) };
}
