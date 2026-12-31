import {
	FIG_CAP_SLOT,
	FIG_LAB_SLOT,
	PICTURE_ENVIRONMENTS,
	argText,
	argTextContent,
	environmentNameOf,
	hasStar,
	mandatoryArgs,
	optionalArg,
	type ConversionContext,
	type PmNode,
	type TreeEnvironment,
	type TreeImport,
	type Unit
} from '$lib/languages/latex/visual/core/document';
import { commonFacts } from '$lib/languages/latex/knowledge/commands/commandFacts';
import { captionArgOf, isCaptionCall, isLabelCall } from './captionParts';

export const PICTURE_SLOT = '\\TexpileFigPictureSlot';

function isPicture(im: TreeImport, u: Unit): boolean {
	// \input{drawing.tikz}: the picture in a file of its own
	if (u.call?.name === 'input') return /\.tikz$/i.test(argTextContent(im, mandatoryArgs(u.call)[0]).trim());
	return (
		u.piece.kind === 'node' && u.piece.node.name === 'Environment' && PICTURE_ENVIRONMENTS.includes(environmentNameOf(im, u.piece.node))
	);
}

function isAlign(u: Unit): boolean {
	return !!u.call && !u.call.args.some((a) => a.present) && commonFacts(u.call.name).declares === 'align';
}

function isSkipped(u: Unit): boolean {
	return u.piece.kind === 'space' || (u.piece.kind === 'node' && ['Comment', 'ParBreak'].includes(u.piece.node.name));
}

/** a float holding one picture and its caption: the picture's card over a caption written in the editor */
export function pictureFloatBlocks(im: TreeImport, env: TreeEnvironment, ctx: ConversionContext): PmNode[] | null {
	const units = im.core.unitsIn(env.body).filter((u) => !isSkipped(u) && !isAlign(u));
	const pictures = units.filter((u) => isPicture(im, u));
	const captions = units.filter((u) => u.call && isCaptionCall(im, u.call));
	const labels = units.filter((u) => u.call && isLabelCall(im, u.call));
	if (pictures.length !== 1 || captions.length !== 1 || labels.length > 1) return null;
	if (pictures.length + captions.length + labels.length !== units.length) return null;
	const [picture] = pictures;
	const caption = captions[0].call!;
	const label = labels[0];
	const words = captionArgOf(im, caption);
	const short = optionalArg(caption);
	const slots: [Unit, string][] = [
		[picture, PICTURE_SLOT],
		[captions[0], FIG_CAP_SLOT]
	];
	if (label) slots.push([label, FIG_LAB_SLOT]);
	let template = '';
	let at = env.from;
	for (const [unit, slot] of slots.sort((a, b) => a[0].from - b[0].from)) {
		template += im.src.slice(at, unit.from) + slot;
		at = unit.to;
	}
	template += im.src.slice(at, env.to);
	const captionNode = im.core.node(
		'figure_caption',
		{ starred: hasStar(caption), captionOpt: short && short !== words ? argText(im.src, short) : null },
		words?.body ? im.core.inline(words.body, ctx) : null
	);
	const labelName = label?.call ? argTextContent(im, mandatoryArgs(label.call)[0]) || null : null;
	return [
		im.core.node('figure_group', { figureTemplate: template, label: labelName }, [
			im.core.raw({ from: picture.from, to: picture.to }),
			captionNode
		])
	];
}
