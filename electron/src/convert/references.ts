// LaTeX's references: pandoc writes \cref{fig:a} as a bare number and \eqref as its label
import { mapNodes, nodesOf, type PandocAttr, type PandocDocument, type PandocNode } from './pandocTree';

const NAMES: Record<string, string> = { Figure: 'Figure', Table: 'Table', Header: 'Section' };

function attributeOf(attr: PandocAttr, name: string): string | undefined {
	return attr[2].find(([key]) => key === name)?.[1];
}

function idsOf(document: PandocDocument): Map<string, string> {
	const names = new Map<string, string>();
	for (const type of Object.keys(NAMES))
		for (const node of nodesOf(document.blocks, type)) {
			const id = ((type === 'Header' ? (node.c as unknown[])[1] : (node.c as unknown[])[0]) as PandocAttr)[0];
			if (id) names.set(id, NAMES[type]);
		}
	// a table's label sits on the block around it
	for (const node of nodesOf(document.blocks, 'Div')) {
		const [attr, blocks] = node.c as [PandocAttr, PandocNode[]];
		if (attr[0] && blocks.length === 1 && blocks[0].t === 'Table') names.set(attr[0], NAMES.Table);
	}
	return names;
}

/** \cref{fig:a} as "Figure 1" */
export function nameReferences(document: PandocDocument): PandocDocument {
	const names = idsOf(document);
	return mapNodes(document, (node) => {
		if (node.t !== 'Link') return;
		const attr = (node.c as [PandocAttr])[0];
		const name = attributeOf(attr, 'reference-type') === 'ref+label' && names.get(attributeOf(attr, 'reference') ?? '');
		return name ? [{ t: 'Str', c: `${name}\u00a0` }, node] : undefined;
	});
}

/** \cref and \eqref as Typst's own references, which number themselves */
export function typstReferences(document: PandocDocument): PandocDocument {
	return mapNodes(document, (node) => {
		if (node.t !== 'Link') return;
		const attr = (node.c as [PandocAttr])[0];
		const type = attributeOf(attr, 'reference-type');
		const label = attributeOf(attr, 'reference') ?? '';
		if ((type !== 'eqref' && type !== 'ref+label') || !/^[\w:.-]+$/.test(label)) return;
		return { t: 'RawInline', c: ['typst', type === 'eqref' ? `#ref(<${label}>)` : `#ref(<${label}>, supplement: auto)`] };
	});
}
