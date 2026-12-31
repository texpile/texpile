import { MediaQuery } from 'svelte/reactivity';

export type PaneName = 'files' | 'editor' | 'pdf';

/** the desktop window's least width (minWidth in createWindow.ts): a browser narrower than it shows one pane at a time */
const BELOW_PX = 700;

class OnePane {
	private narrow = __WEB__ ? new MediaQuery(`width < ${BELOW_PX}px`) : null;
	private chosen = $state<PaneName>('editor');

	get on(): boolean {
		return this.narrow?.current ?? false;
	}

	/** the pane on screen, null while the panes stand side by side */
	get shown(): PaneName | null {
		return this.on ? this.chosen : null;
	}

	show = (pane: PaneName) => {
		this.chosen = pane;
	};

	/** a pane asked to open or shut: shut, the editor is what is left */
	setOpen(pane: PaneName, open: boolean): void {
		if (open) this.chosen = pane;
		else if (this.chosen === pane) this.chosen = 'editor';
	}
}

export const onePane = new OnePane();
