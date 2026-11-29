const CHANNEL = 'texpile-preview';

type FrameViewReport = { page: number; pages: number; fit: boolean };

// the bar's view of tinymist's framed viewer, from what its bridge reports (electron/src/typstPreviewZoom.ts)
export class PreviewFrameView {
	zoom = $state<number | null>(null);
	page = $state(1);
	pages = $state(0);
	fit = $state(true);
	#frame: () => HTMLIFrameElement | null;

	constructor(frame: () => HTMLIFrameElement | null) {
		this.#frame = frame;
	}

	#post(type: string, value: unknown): void {
		this.#frame()?.contentWindow?.postMessage({ channel: CHANNEL, type, value }, '*');
	}

	/** `dir` is +1 to zoom in, -1 out */
	stepZoom(dir: 1 | -1): void {
		this.#post('zoom', dir);
	}

	/** a percent of the printed page, or 'fit' for fit width */
	zoomTo(value: number | 'fit'): void {
		this.#post('zoomTo', value);
	}

	goToPage(page: number): void {
		this.#post('page', page);
	}

	/** false for a message that is not about the view */
	take(type: string, value: unknown): boolean {
		if (type === 'zoom') {
			if (typeof value === 'number') this.zoom = value;
			return true;
		}
		if (type !== 'view' || !value || typeof value !== 'object') return false;
		const report = value as FrameViewReport;
		this.pages = report.pages;
		this.page = Math.min(Math.max(1, report.page), Math.max(1, report.pages));
		this.fit = report.fit;
		return true;
	}

	reset(): void {
		this.zoom = null;
		this.page = 1;
		this.pages = 0;
		this.fit = true;
	}
}
