// the "you are here" tint a jump leaves on its target (a reference's label, a mode switch's block), fading as the
// source editor's synctex-flash does
import type { NodeDecorationInput } from '../contracts/decorationTypes';
import type { CanvasGeometry } from '../contracts/geometryTypes';
import type { DocRect } from '../contracts/layoutTypes';
import type { Rgba } from '../contracts/styleTypes';
import { easedProgress } from './animations';

export const JUMP_FLASH_MS = 1400;
// the share's steps, so a tile repaints a few dozen times over the fade and not on every frame
const STEPS = 40;

/** the spec a node decoration carries to flash its node: when the flash started, performance.now() */
export type JumpFlashSpec = { readonly jumpFlash: number };

export type JumpFlashPaint = { readonly rect: DocRect; readonly step: number };

function startOf(input: NodeDecorationInput): number | null {
	for (const spec of input.specs) {
		const start = (spec as Partial<JumpFlashSpec> | null)?.jumpFlash;
		if (typeof start === 'number') return start;
	}
	return null;
}

/** the flashed nodes from `from` to `to`, in the block's space when its top is `top` */
export function jumpFlashesIn(
	nodes: ReadonlyMap<number, NodeDecorationInput>,
	geometry: CanvasGeometry,
	block: { from: number; to: number; top: number },
	now: number
): JumpFlashPaint[] {
	const found: JumpFlashPaint[] = [];
	for (const [pos, input] of nodes) {
		if (pos < block.from || pos >= block.to) continue;
		const start = startOf(input);
		if (start === null) continue;
		const left = 1 - easedProgress('ease-out', Math.min(1, Math.max(0, (now - start) / JUMP_FLASH_MS)));
		const step = Math.round(left * STEPS);
		const rect = step > 0 ? geometry.nodeRect(pos)?.rect : null;
		if (rect) found.push({ rect: { ...rect, y: rect.y - block.top }, step });
	}
	return found;
}

export function jumpFlashColor(fill: Rgba, step: number): Rgba {
	return { ...fill, a: (fill.a * step) / STEPS };
}
