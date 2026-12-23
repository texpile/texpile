// the source editor's font, for every CodeMirror that shows a file
import { EditorView, ViewPlugin } from '@codemirror/view';

// CodeMirror measures its font once, at mount. Its own document.fonts.ready handler sets the same private flag
type Remeasured = { viewState: object };

// on the scroller, so the search panel and hints keep their size
const FONT = EditorView.theme({
	'&': { fontSize: '0.875rem' },
	'.cm-scroller': {
		fontFamily: 'var(--source-font)',
		fontSize: 'var(--source-size)',
		fontWeight: 'var(--source-weight)',
		fontVariantLigatures: 'var(--source-ligatures)',
		letterSpacing: 'var(--source-letter-spacing)',
		lineHeight: 'var(--source-line-height)'
	}
});

/** measures the text again when the font changes, from the Font Configurator, a theme or a web font that finished loading */
const WATCH = ViewPlugin.fromClass(
	class {
		private readonly probe = document.createElement('div');
		private readonly resized: ResizeObserver;

		constructor(view: EditorView) {
			this.probe.style.cssText =
				'position:fixed;width:max-content;height:calc(100ex + 100lh);white-space:pre;visibility:hidden;pointer-events:none';
			this.probe.setAttribute('aria-hidden', 'true');
			this.probe.textContent = '0mi'.repeat(33);
			view.scrollDOM.append(this.probe);
			let width = 0;
			this.resized = new ResizeObserver(([entry]) => {
				const first = width === 0;
				width = entry.contentRect.width;
				if (first || width === 0) return;
				Object.assign((view as unknown as Remeasured).viewState, { mustMeasureContent: 'refresh' });
				view.requestMeasure();
			});
			this.resized.observe(this.probe);
		}

		destroy() {
			this.resized.disconnect();
			this.probe.remove();
		}
	}
);

export function cmSourceFont() {
	return [FONT, WATCH];
}
