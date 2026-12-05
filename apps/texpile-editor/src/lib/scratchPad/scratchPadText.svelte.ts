// the scratch pad's text, kept in userData by the main process and shared by every window
type ScratchPadBridge = {
	read(): Promise<string>;
	write(text: string): Promise<void>;
	onChanged(cb: (text: string) => void): () => void;
};

function bridge(): ScratchPadBridge | undefined {
	return (globalThis.window as unknown as { texpileScratchPad?: ScratchPadBridge } | undefined)?.texpileScratchPad;
}

const SAVE_MS = 300;

class ScratchPadText {
	text = $state('');
	readonly available = !!bridge();
	private timer: ReturnType<typeof setTimeout> | undefined;
	private pending = false;

	constructor() {
		const b = bridge();
		if (!b) return;
		void b.read().then((text) => {
			if (!this.pending) this.text = text;
		});
		b.onChanged((text) => {
			if (!this.pending) this.text = text;
		});
		window.addEventListener('beforeunload', () => this.flush());
	}

	set(text: string): void {
		this.text = text;
		this.pending = true;
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.flush(), SAVE_MS);
	}

	flush(): void {
		clearTimeout(this.timer);
		if (!this.pending) return;
		this.pending = false;
		void bridge()?.write(this.text);
	}
}

export const scratchPadText = new ScratchPadText();
