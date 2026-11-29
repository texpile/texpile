// the "you are here" flash after a jump: the canvas paints a node decoration carrying jumpFlash (paint/jumpFlash.ts)
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import type { EditorView } from 'prosemirror-view';
import { JUMP_FLASH_MS, type JumpFlashSpec } from '$lib/editor/canvas';

const flashKey = new PluginKey<DecorationSet>('node-flash');
// a newer flash takes over the fade of the one before it
const latest = new WeakMap<EditorView, number>();

export function createNodeFlashPlugin() {
	return new Plugin<DecorationSet>({
		key: flashKey,
		state: {
			init: () => DecorationSet.empty,
			apply(tr, set) {
				const meta = tr.getMeta(flashKey) as { add?: number; clear?: boolean } | undefined;
				if (meta?.clear) return DecorationSet.empty;
				if (meta && typeof meta.add === 'number') {
					const node = tr.doc.nodeAt(meta.add);
					if (!node) return DecorationSet.empty;
					const spec: JumpFlashSpec = { jumpFlash: performance.now() };
					return DecorationSet.create(tr.doc, [Decoration.node(meta.add, meta.add + node.nodeSize, {}, spec)]);
				}
				return set.map(tr.mapping, tr.doc);
			}
		},
		props: {
			decorations(state) {
				return flashKey.getState(state);
			}
		}
	});
}

/** flashes the node at `pos`; the canvas repaints it each frame of the fade */
export function flashNodeAt(view: EditorView, pos: number): void {
	view.dispatch(view.state.tr.setMeta(flashKey, { add: pos }).setMeta('addToHistory', false));
	const end = performance.now() + JUMP_FLASH_MS;
	latest.set(view, end);
	function fade(): void {
		if (view.isDestroyed || latest.get(view) !== end) return;
		if (performance.now() < end) {
			view.canvas.relayout();
			requestAnimationFrame(fade);
		} else view.dispatch(view.state.tr.setMeta(flashKey, { clear: true }).setMeta('addToHistory', false));
	}
	requestAnimationFrame(fade);
}
