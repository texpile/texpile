// a joined selection band stops at a box's border: inside the box it reaches only as far as the box's text, and from outside it
// stops at the border, so the label and the frame stay unshaded
import type { DocRect } from '../contracts/layoutTypes';
import type { BlockOnModel, PlacedBox } from '../geometry/lineIndex';
import type { SelectionShade } from './paintSelection';

type ShadeFrame = {
	readonly x: number;
	readonly right: number;
	readonly top: number;
	readonly bottom: number;
	readonly textTop: number;
	readonly textBottom: number;
};

function framed(placed: PlacedBox): boolean {
	const { borderWidth, borderStyle } = placed.box.style.layout;
	return borderWidth.top > 0 && borderWidth.bottom > 0 && borderStyle.top !== 'none' && borderStyle.bottom !== 'none';
}

function within(placed: PlacedBox, frame: PlacedBox): boolean {
	for (let at: PlacedBox | null = placed; at; at = at.parent) if (at === frame) return true;
	return false;
}

/** the boxes with a top and a bottom border that hold text, in the block's space when its frame top is 0 */
export function shadeFramesOf(block: BlockOnModel): ShadeFrame[] {
	const frames: ShadeFrame[] = [];
	for (const placed of block.placement.boxes) {
		if (placed.inLine || !framed(placed)) continue;
		const lines = block.placement.textblocks
			.filter((textblock) => textblock.lines.length && within(textblock, placed))
			.flatMap((textblock) => textblock.lines.map((line) => ({ y: textblock.y + line.y, height: line.height })));
		if (!lines.length) continue;
		const top = block.frame.top + placed.y;
		frames.push({
			x: placed.x,
			right: placed.x + placed.box.width,
			top,
			bottom: top + placed.box.height,
			textTop: block.frame.top + Math.min(...lines.map((line) => line.y)),
			textBottom: block.frame.top + Math.max(...lines.map((line) => line.y + line.height))
		});
	}
	return frames;
}

function keptIn(rect: DocRect, before: DocRect, frames: readonly ShadeFrame[]): DocRect | null {
	let top = rect.y;
	let bottom = rect.y + rect.height;
	const middle = before.y + before.height / 2;
	for (const frame of frames) {
		if (rect.x >= frame.right || rect.x + rect.width <= frame.x) continue;
		if (middle > frame.top && middle < frame.bottom) {
			top = Math.max(top, Math.min(before.y, frame.textTop));
			bottom = Math.min(bottom, Math.max(before.y + before.height, frame.textBottom));
		} else if (middle <= frame.top) bottom = Math.min(bottom, frame.top);
		else top = Math.max(top, frame.bottom);
	}
	return bottom > top ? { ...rect, y: top, height: bottom - top } : null;
}

function keptAll(list: readonly DocRect[], from: readonly DocRect[], frames: readonly ShadeFrame[]): DocRect[] {
	return list.flatMap((rect, index) => {
		const kept = keptIn(rect, from[index], frames);
		return kept ? [kept] : [];
	});
}

/** `joined` grown from `own` by joinedShade, rect for rect */
export function keptInFrames(own: SelectionShade, joined: SelectionShade, frames: readonly ShadeFrame[]): SelectionShade {
	if (!frames.length) return joined;
	return { under: keptAll(joined.under, own.under, frames), over: keptAll(joined.over, own.over, frames) };
}
