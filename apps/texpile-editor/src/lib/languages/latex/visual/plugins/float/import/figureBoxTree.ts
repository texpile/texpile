import {
	FIG_CAPOF_SLOT,
	FIG_IMG_SLOT,
	FIG_LAB_SLOT,
	argText,
	argTextContent,
	bodyOf,
	hasStar,
	imageOf,
	mandatoryArgs,
	optionalArg,
	type ConversionContext,
	type ImportCall,
	type PmNode,
	type Span,
	type Stretch,
	type TreeImport
} from '$lib/languages/latex/visual/core/document';
import { commonFacts } from '$lib/languages/latex/knowledge/commands/commandFacts';
import { captionArgOf, isCaptionCall, isLabelCall } from './captionParts';
import { templateOf } from './figureTree';
import { isFloat } from './floatTree';

type BoxParts = { graphics: ImportCall[]; captions: ImportCall[]; labels: ImportCall[] };

const SKIPS = new Set(['vspace', 'hspace']);

function printsNothing(call: ImportCall): boolean {
	const facts = commonFacts(call.name);
	return facts.prints === '' || facts.declares != null || SKIPS.has(call.name) || /^\\[vh]skip\b/.test(facts.value ?? '');
}

/** false once the box prints anything besides the picture, its caption and its label */
function gatherParts(im: TreeImport, s: Stretch, parts: BoxParts): boolean {
	for (const u of im.core.unitsIn(s)) {
		const { call, piece } = u;
		if (call) {
			if (call.raw != null) return false;
			if (call.name === 'includegraphics') parts.graphics.push(call);
			else if (isCaptionCall(im, call)) parts.captions.push(call);
			else if (isLabelCall(im, call)) parts.labels.push(call);
			else if (!printsNothing(call)) return false;
		} else if (piece.kind === 'space') continue;
		else if (piece.kind !== 'node') return false;
		else if (piece.node.name === 'Group') {
			if (!gatherParts(im, bodyOf(piece.node), parts)) return false;
		} else if (piece.node.name === 'Environment') {
			const env = im.core.environment(piece.node);
			if (isFloat(env.name) || !gatherParts(im, env.body, parts)) return false;
		} else if (piece.node.name !== 'Comment' && piece.node.name !== 'ParBreak') return false;
	}
	return true;
}

// \captionof{figure}{...}: the float it names comes before the words
function namesFigure(im: TreeImport, caption: ImportCall): boolean {
	const args = mandatoryArgs(caption);
	return args.length >= 2 && argTextContent(im, args[0]).trim() === 'figure';
}

/** a box built by hand around one picture and its \captionof{figure}: the figure it prints, the box kept as written */
export function figureBoxBlocks(im: TreeImport, outer: Span, inner: Stretch, ctx: ConversionContext): PmNode[] | null {
	if (!im.src.slice(inner.from, inner.to).includes('\\includegraphics')) return null;
	const parts: BoxParts = { graphics: [], captions: [], labels: [] };
	if (!gatherParts(im, inner, parts)) return null;
	const { graphics, captions, labels } = parts;
	if (graphics.length !== 1 || captions.length !== 1 || labels.length > 1 || !namesFigure(im, captions[0])) return null;
	const image = imageOf(im, graphics[0]);
	if (!image?.length) return null;
	const [caption] = captions;
	const words = captionArgOf(im, caption);
	const short = optionalArg(caption);
	const figureTemplate = templateOf(im, outer, [
		[graphics[0], FIG_IMG_SLOT],
		[caption, FIG_CAPOF_SLOT],
		[labels[0], FIG_LAB_SLOT]
	]);
	const label = labels[0] ? argTextContent(im, mandatoryArgs(labels[0])[0]) || null : null;
	const captionNodes = words?.body ? im.core.inline(words.body, ctx) : [];
	return [
		im.core.node(
			'image',
			{
				...image[0].attrs,
				label,
				figureTemplate,
				captionOpt: short && short !== words ? argText(im.src, short) : null,
				numbered: !hasStar(caption),
				bareOriginal: false
			},
			captionNodes.length > 0 ? captionNodes : null
		)
	];
}
