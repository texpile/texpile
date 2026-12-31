import { EditorView as CMView } from '@codemirror/view';
import { editorViewStore } from '$lib/stores/editorStore';

/** more than a browser's own bars take as they fold and unfold */
const LEAST_PX = 150;

/** the caret of the editor being typed in, back on the part of its pane that is left */
function revealCaret(): void {
	const visual = editorViewStore.current;
	if (visual?.hasFocus()) {
		visual.dispatch(visual.state.tr.scrollIntoView());
		return;
	}
	const focused = document.activeElement;
	const source = focused instanceof HTMLElement ? CMView.findFromDOM(focused) : null;
	source?.dispatch({ effects: CMView.scrollIntoView(source.state.selection.main.head, { y: 'nearest', yMargin: 24 }) });
}

/** iOS lays its keyboard over the page: the app takes the part above it (`above-phone-keyboard` in app.css) */
class PhoneKeyboard {
	up = $state(false);
	private full = { width: 0, height: 0 };

	constructor() {
		if (!__WEB__ || !window.visualViewport || !matchMedia('(pointer: coarse)').matches) return;
		const update = () => this.update(window.visualViewport!);
		window.visualViewport.addEventListener('resize', update);
		window.visualViewport.addEventListener('scroll', update);
		update();
	}

	private update(shown: VisualViewport): void {
		const { clientWidth: width, clientHeight } = document.documentElement;
		// a turned phone starts over
		const height = Math.max(clientHeight, width === this.full.width ? this.full.height : 0);
		this.full = { width, height };
		// pinched in, the page is larger than the screen and nothing is covered
		const up = shown.scale < 1.01 && height - shown.height > LEAST_PX;
		const wasUp = this.up;
		this.up = up;
		const { style } = document.documentElement;
		style.setProperty('--above-keyboard-height', up ? `${shown.height}px` : null);
		style.setProperty('--above-keyboard-top', up ? `${shown.offsetTop}px` : null);
		// two frames: the pane has its new height and the editor has read it
		if (up && !wasUp) requestAnimationFrame(() => requestAnimationFrame(revealCaret));
	}
}

export const phoneKeyboard = new PhoneKeyboard();
