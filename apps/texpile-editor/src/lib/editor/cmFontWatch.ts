import { ViewPlugin, type EditorView } from '@codemirror/view';

// CodeMirror measures its font once, at mount. Its own document.fonts.ready handler sets the same private flag
type Remeasured = { viewState: object };

/** measures the text again when the font changes, from Preferences, a theme or a web font that finished loading */
export function cmFontWatch() {
	return ViewPlugin.fromClass(
		class {
			private readonly probe = document.createElement('div');
			private readonly resized: ResizeObserver;

			constructor(view: EditorView) {
				this.probe.style.cssText = 'position:fixed;width:100ch;height:100ex;visibility:hidden;pointer-events:none';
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
}
