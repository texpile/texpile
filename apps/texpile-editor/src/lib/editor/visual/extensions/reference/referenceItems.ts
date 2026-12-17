// what the @-reference picker can offer: the bibliography plus every labeled table, figure
// and equation in the open document, and the text search across them
import type { Node } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { captionIn } from '$lib/editor/visual/tableUtils';
import { bibDisplayText, type BiblatexReference } from '$lib/languages/bib/biblatex';
import { extractChipLabels, type ChipLabel } from '$lib/languages/latex/parser/labels';
import { commonEnvFacts, holdsMath } from '$lib/languages/latex/knowledge/environments/envFacts';
import { projectIntelStore } from '$lib/stores/projectIntel';

// table/figure/equation shapes share these; the filter reads the per-kind text field (caption/alt/content)
export type ReferenceItemMeta = {
	label: string;
	number: number;
	position: number;
	section?: string;
	caption?: string;
	alt?: string;
	content?: string;
	lineIndex?: number;
};

export type ReferenceItem = {
	/** zotero and doi: a search for a work the bibliography does not hold yet */
	type: 'bibliography' | 'equation' | 'figure' | 'table' | 'section' | 'zotero' | 'doi';
	id: string;
	displayText: string;
	subtitle?: string;
	payload: BiblatexReference | ReferenceItemMeta | { query: string };
};

// the number the last compile gave a label, or the editor's own count before any compile
function shownNumber(label: string, counted: number): string {
	const { auxNumbers } = projectIntelStore.current;
	return Object.hasOwn(auxNumbers, label) ? auxNumbers[label] : String(counted);
}

const FIGURE_ENV = /^(?:sub|wrap|sideways)?figure\*?$/;
const TABLE_ENV = /^(?:sub|wrap|sideways)?table\*?$/;

// a label inside a list is the item's, as for one the editor draws
function chipLabelKind(env: string | null): 'figure' | 'table' | 'equation' | 'section' | null {
	if (env && FIGURE_ENV.test(env)) return 'figure';
	if (env && TABLE_ENV.test(env)) return 'table';
	const facts = env ? commonEnvFacts(env) : null;
	if (facts?.item?.length) return null;
	return facts && holdsMath(facts) ? 'equation' : 'section';
}

function chipLabelsOf(node: Node): ChipLabel[] {
	return node.type.name === 'raw_latex' || node.type.name === 'inline_latex' ? extractChipLabels(node.textContent) : [];
}

function chipLabelsOfKind(view: EditorView, node: Node, kind: ReferenceItem['type']): string[] {
	if (view.state.schema.nodes.typ_ref) return [];
	return chipLabelsOf(node)
		.filter((c) => chipLabelKind(c.env) === kind)
		.map((c) => c.label);
}

/** labels inside a list belong to the item, so they are not offered */
export function extractSectionReferences(view: EditorView): ReferenceItem[] {
	const numbers = projectIntelStore.current.auxNumbers;
	const sections: ReferenceItem[] = [];
	let heading: string | null = null;
	function sectionAt(label: string, position: number): void {
		const section = heading ?? '';
		sections.push({
			type: 'section',
			id: label,
			displayText: `${numbers[label] ?? ''} ${section}`.trim(),
			subtitle: label,
			payload: { label, number: 0, position, section }
		});
	}
	view.state.doc.descendants((node, pos) => {
		if (node.type.name === 'heading') {
			if (node.attrs.numbered !== false) heading = node.textContent;
			if (heading !== null && typeof node.attrs.label === 'string' && node.attrs.label) sectionAt(node.attrs.label, pos);
			return false;
		}
		if (heading !== null) for (const label of chipLabelsOfKind(view, node, 'section')) sectionAt(label, pos);
		if (node.type.name !== 'label' || heading === null) return;
		const $pos = view.state.doc.resolve(pos);
		for (let d = $pos.depth; d > 0; d--) if ($pos.node(d).type.name === 'list') return;
		sectionAt(String(node.attrs.name ?? ''), pos);
	});
	return sections;
}

export function convertBibliographyToReferenceItems(citations: BiblatexReference[]): ReferenceItem[] {
	return citations.map((citation) => ({
		type: 'bibliography',
		id: citation.key,
		displayText: `${citation.author ? bibDisplayText(citation.author) : 'Unknown'} (${citation.year || citation.date?.slice(0, 4) || 'n.d.'})`,
		subtitle: citation.title && bibDisplayText(citation.title),
		payload: citation
	}));
}

export function extractTableReferences(view: EditorView): ReferenceItem[] {
	const tables: ReferenceItem[] = [];
	let tableCount = 0;

	let currentSection = '';

	view.state.doc.descendants((node, pos) => {
		if (node.type.name === 'heading') {
			currentSection = node.textContent || '';
		}

		if (node.type.name === 'table_wrapper' && node.attrs.label) {
			tableCount++;

			const captionText = captionIn(node)?.node.textContent || '';

			const subtitle =
				currentSection && captionText ? `${currentSection} • ${captionText}` : currentSection || captionText || node.attrs.label;

			tables.push({
				type: 'table',
				id: node.attrs.label,
				displayText: `Table ${shownNumber(node.attrs.label, tableCount)}`,
				subtitle: subtitle,
				payload: {
					label: node.attrs.label,
					number: tableCount,
					position: pos,
					section: currentSection,
					caption: captionText
				}
			});
		}
		// one float to a chip: its subtables share its number
		const chipTables = chipLabelsOfKind(view, node, 'table');
		if (chipTables.length) tableCount++;
		for (const label of chipTables) {
			tables.push({
				type: 'table',
				id: label,
				displayText: `Table ${shownNumber(label, tableCount)}`,
				subtitle: currentSection || label,
				payload: { label, number: tableCount, position: pos, section: currentSection, caption: '' }
			});
		}
	});

	return tables;
}

export function extractFigureReferences(view: EditorView): ReferenceItem[] {
	const figures: ReferenceItem[] = [];
	let figureCount = 0;

	let currentSection = '';

	view.state.doc.descendants((node, pos) => {
		if (node.type.name === 'heading') {
			currentSection = node.textContent || '';
		}

		if (node.type.name === 'image' && node.attrs.label && node.attrs.numbered !== false) {
			figureCount++;

			// the image node's text children are the caption
			let captionText = '';
			node.descendants((child) => {
				if (child.isText) {
					captionText += child.text;
				}
			});
			captionText = captionText.trim();

			const subtitle =
				currentSection && captionText ? `${currentSection} • ${captionText}` : currentSection || captionText || node.attrs.label;

			figures.push({
				type: 'figure',
				id: node.attrs.label,
				displayText: `Figure ${shownNumber(node.attrs.label, figureCount)}`,
				subtitle: subtitle,
				payload: {
					label: node.attrs.label,
					number: figureCount,
					position: pos,
					section: currentSection,
					caption: captionText,
					alt: node.attrs.alt || ''
				}
			});
		}
		const chipFigures = chipLabelsOfKind(view, node, 'figure');
		if (chipFigures.length) figureCount++;
		for (const label of chipFigures) {
			figures.push({
				type: 'figure',
				id: label,
				displayText: `Figure ${shownNumber(label, figureCount)}`,
				subtitle: currentSection || label,
				payload: { label, number: figureCount, position: pos, section: currentSection, caption: '', alt: '' }
			});
		}
	});

	return figures;
}

export function extractEquationReferences(view: EditorView): ReferenceItem[] {
	const equations: ReferenceItem[] = [];
	// typst: an equation is referenceable iff it carries a <label> (the numbered attr is LaTeX
	// machinery; typst numbering is a document-level #set rule the editor doesn't track)
	const typst = !!view.state.schema.nodes.typ_ref;
	let equationCount = 0;

	let currentSection = '';

	view.state.doc.descendants((node, pos) => {
		if (node.type.name === 'heading') {
			currentSection = node.textContent || '';
		}

		if (typst) {
			if (node.type.name === 'block_math' && node.attrs.label) {
				equationCount++;
				const content = node.textContent || '';
				const preview = content.length > 50 ? content.substring(0, 50) + '...' : content;
				equations.push({
					type: 'equation',
					id: node.attrs.label,
					// the label, not "Equation N": the editor shows no equation numbers in typst
					// (numbering is the template's #set rule), and the label is what the block
					// itself displays, so the menu offers exactly what the user sees
					displayText: `<${node.attrs.label}>`,
					subtitle: [currentSection, preview].filter(Boolean).join(' • ') || node.attrs.label,
					payload: { label: node.attrs.label, number: equationCount, position: pos, section: currentSection, content }
				});
			}
			return;
		}

		for (const label of chipLabelsOfKind(view, node, 'equation')) {
			equationCount++;
			equations.push({
				type: 'equation',
				id: label,
				displayText: `Equation ${shownNumber(label, equationCount)}`,
				subtitle: currentSection || label,
				payload: { label, number: equationCount, position: pos, section: currentSection, content: '' }
			});
		}

		if (node.type.name === 'block_math' && node.attrs.numbered) {
			const equationContent = node.textContent || '';
			const lineLabels = (node.attrs.lineLabels as string[]) || [];
			const hasMultiLineLabels = lineLabels.some((l) => l && l.trim());

			if (hasMultiLineLabels) {
				lineLabels.forEach((label, index) => {
					if (label && label.trim()) {
						equationCount++;

						const lines = equationContent.split(/\\\\/);
						const lineContent = lines[index]?.trim() || '';
						const preview = lineContent.length > 40 ? lineContent.substring(0, 40) + '...' : lineContent;

						const subtitle = currentSection && preview ? `${currentSection} • ${preview}` : currentSection || preview || label;

						equations.push({
							type: 'equation',
							id: label,
							displayText: `Equation ${shownNumber(label, equationCount)}`,
							subtitle: subtitle,
							payload: {
								label: label,
								number: equationCount,
								position: pos,
								section: currentSection,
								content: lineContent,
								lineIndex: index
							}
						});
					}
				});
			} else if (node.attrs.label) {
				equationCount++;

				const preview = equationContent.length > 50 ? equationContent.substring(0, 50) + '...' : equationContent;

				const subtitle = currentSection && preview ? `${currentSection} • ${preview}` : currentSection || preview || node.attrs.label;

				equations.push({
					type: 'equation',
					id: node.attrs.label,
					displayText: `Equation ${shownNumber(node.attrs.label, equationCount)}`,
					subtitle: subtitle,
					payload: {
						label: node.attrs.label,
						number: equationCount,
						position: pos,
						section: currentSection,
						content: equationContent
					}
				});
			}
		}
	});

	return equations;
}

export function filterReferences(items: ReferenceItem[], query: string): ReferenceItem[] {
	if (!query) return items;

	const searchTerm = query.toLowerCase();
	return items.filter((item) => {
		if (item.type === 'bibliography') {
			const citation = item.payload as BiblatexReference;
			const authorStr = Array.isArray(citation.author) ? citation.author.join(' ') : citation.author || '';

			// auto-generated texpile-cite- keys aren't searchable, user custom keys are
			const searchableKey = citation.key?.startsWith('texpile-cite-') ? '' : citation.key?.toLowerCase() || '';

			return (
				searchableKey.includes(searchTerm) ||
				authorStr.toLowerCase().includes(searchTerm) ||
				citation.title?.toLowerCase().includes(searchTerm) ||
				citation.year?.toString().includes(searchTerm)
			);
		} else if (item.type === 'table') {
			const meta = item.payload as ReferenceItemMeta;
			const section = meta.section || '';
			const caption = meta.caption || '';

			return (
				item.displayText.toLowerCase().includes(searchTerm) ||
				section.toLowerCase().includes(searchTerm) ||
				caption.toLowerCase().includes(searchTerm) ||
				item.id.toLowerCase().includes(searchTerm)
			);
		} else if (item.type === 'figure') {
			const meta = item.payload as ReferenceItemMeta;
			const section = meta.section || '';
			const caption = meta.caption || '';
			const alt = meta.alt || '';

			return (
				item.displayText.toLowerCase().includes(searchTerm) ||
				section.toLowerCase().includes(searchTerm) ||
				caption.toLowerCase().includes(searchTerm) ||
				alt.toLowerCase().includes(searchTerm) ||
				item.id.toLowerCase().includes(searchTerm)
			);
		} else if (item.type === 'equation') {
			const meta = item.payload as ReferenceItemMeta;
			const section = meta.section || '';
			const content = meta.content || '';

			return (
				item.displayText.toLowerCase().includes(searchTerm) ||
				section.toLowerCase().includes(searchTerm) ||
				content.toLowerCase().includes(searchTerm) ||
				item.id.toLowerCase().includes(searchTerm)
			);
		} else if (item.type === 'section') {
			// the heading's own words are already in displayText, next to its number
			return item.displayText.toLowerCase().includes(searchTerm) || item.id.toLowerCase().includes(searchTerm);
		}
		return false;
	});
}
