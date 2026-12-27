// one view's styles: the resolver over the core base, the theme tokens read under the view's root, and the epochs
import type { ViewStyles, ViewStylesSetup } from '../contracts/engineTypes';
import type { ComputedStyle, ElementState, Rgba, RunChain, RunStyle, ThemeToken } from '../contracts/styleTypes';
import type { FaceElement } from '../tree/faceElement';
import type { BaseSettings } from './base/baseTypes';

type GeneratedPart = 'before' | 'after' | 'marker';
const GENERATED_FIELDS = { before: 'generatedBefore', after: 'generatedAfter', marker: 'generatedMarker' } as const;
import { createStyleBase } from './base/styleBase';
import { CanvasStyleResolver } from './canvasStyles';
import { StyleEpoch, type StyleSettings } from './theme/styleEpoch';
import { groundOf, ThemeTokens } from './theme/themeTokens';
import { DOCUMENT_PAGE_TOKEN, INK_TOKEN_PREFIX, inkOfToken, liftedInk, samePage } from './theme/documentInk';
import { colorText } from './resolve/declaredValues';

const WHITE: Rgba = { r: 1, g: 1, b: 1, a: 1 };
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };

export class CanvasViewStyles implements ViewStyles {
	readonly tokens: ThemeTokens;
	readonly epochs: StyleEpoch;
	/** ms resolving element styles; the theme reads below are left out */
	styleMs = 0;
	/** ms in the theme token probe and the ground read: the browser's own style recalculation of the page */
	themeReadMs = 0;
	private readonly resolver: CanvasStyleResolver;
	private readonly observer: MutationObserver;
	private depth = 0;
	private readBefore = 0;
	private settings: { readonly epoch: number; readonly base: BaseSettings } | null = null;
	private groundRead: { readonly epoch: number; readonly color: Rgba | null } | null = null;
	private groundReads = 0;
	private inks: { readonly epoch: number; readonly texts: Map<string, string> } | null = null;
	private paper = '';

	constructor(private readonly setup: ViewStylesSetup) {
		const { root } = setup;
		const win = root.ownerDocument.defaultView!;
		this.tokens = new ThemeTokens(root);
		this.epochs = new StyleEpoch(root.ownerDocument, this.tokens);
		const { epochs, tokens } = this;
		this.resolver = new CanvasStyleResolver({
			base: createStyleBase({ nodeOf: setup.nodeOf, doc: setup.doc }, () => this.baseSettings()),
			tokens: (name) => (name.startsWith(INK_TOKEN_PREFIX) ? this.inkText(name) : tokens.declaredText(name)),
			// only the theme and the settings change a style: a font load relays and repaints, and resolves nothing again
			epochs: {
				get epoch() {
					return epochs.styles;
				},
				get paintEpoch() {
					return epochs.styles;
				}
			},
			remPx: () => tokens.remPx(),
			layoutChanged: () => epochs.bump('layout'),
			dark: () => tokens.dark(),
			viewport: () => ({ width: win.innerWidth, height: win.innerHeight })
		});
		// page view and read only are classes the app toggles on the root, the document's page a property it sets there;
		// both change the colors read under it
		this.observer = new win.MutationObserver(() => {
			this.checkSettings();
			const paper = `${root.style.getPropertyValue(DOCUMENT_PAGE_TOKEN)}|${setup.pageView()}`;
			if (paper === this.paper) return;
			this.paper = paper;
			epochs.bump('attributes');
		});
		this.observer.observe(root, { attributes: true, attributeFilter: ['class', 'style'] });
		this.checkSettings();
	}

	get epoch(): number {
		return this.epochs.layout;
	}

	get paintEpoch(): number {
		return this.epochs.paint;
	}

	get reads(): number {
		return this.tokens.reads + this.groundReads;
	}

	/** D17: the opaque ground the rows paint, read again only when the theme can have changed it */
	ground(): Rgba | null {
		const epoch = this.epochs.styles;
		if (this.groundRead?.epoch !== epoch) {
			this.groundReads++;
			const start = performance.now();
			this.groundRead = { epoch, color: groundOf(this.setup.root) };
			this.themeReadMs += performance.now() - start;
		}
		return this.groundRead.color;
	}

	/** a document color as drawn: as written on its own paper, lifted on an editor page unlike it */
	private inkText(name: string): string | null {
		const epoch = this.epochs.styles;
		if (this.inks?.epoch !== epoch) this.inks = { epoch, texts: new Map() };
		let text = this.inks.texts.get(name);
		if (text === undefined) {
			const ink = inkOfToken(name);
			if (!ink) return null;
			const page = this.setup.pageView() ? this.tokens.color('--page-sheet') : (this.ground() ?? (this.tokens.dark() ? BLACK : WHITE));
			const paper = this.tokens.documentPage() ?? WHITE;
			text = colorText(samePage(page, paper) ? ink : liftedInk(ink, page));
			this.inks.texts.set(name, text);
		}
		return text;
	}

	styleOf(el: FaceElement, pseudo?: GeneratedPart): ComputedStyle | null {
		if (pseudo && !el[GENERATED_FIELDS[pseudo]]) return null;
		const start = this.begin();
		try {
			return this.resolver.styleOf(el, pseudo);
		} finally {
			this.end(start);
		}
	}

	runStyle(block: FaceElement, chain: RunChain): RunStyle {
		const start = this.begin();
		try {
			return this.resolver.runStyle(block, chain);
		} finally {
			this.end(start);
		}
	}

	rootStyle(): ComputedStyle {
		const start = this.begin();
		try {
			return this.resolver.rootStyle();
		} finally {
			this.end(start);
		}
	}

	current(style: ComputedStyle): ComputedStyle {
		const start = this.begin();
		try {
			return this.resolver.current(style);
		} finally {
			this.end(start);
		}
	}

	currentRun(run: RunStyle): RunStyle {
		const start = this.begin();
		try {
			return this.resolver.currentRun(run);
		} finally {
			this.end(start);
		}
	}

	setState(el: FaceElement, state: ElementState, on: boolean): void {
		this.resolver.setState(el, state, on);
	}

	markSelectedNode(el: FaceElement, on: boolean): void {
		this.resolver.markSelectedNode(el, on);
	}

	token(name: ThemeToken): Rgba {
		return this.resolver.token(name);
	}

	onEpoch(listener: () => void): () => void {
		return this.epochs.onBump(() => listener());
	}

	checkEpoch(): void {
		this.epochs.check();
		this.checkSettings();
	}

	destroy(): void {
		this.observer.disconnect();
		this.epochs.destroy();
	}

	/** read once per epoch: the base asks for them on every heading */
	private baseSettings(): BaseSettings {
		const { setup, epochs } = this;
		if (this.settings?.epoch === epochs.styles) return this.settings.base;
		const base: BaseSettings = {
			language: setup.language(),
			pageView: setup.pageView(),
			readOnly: setup.readOnly(),
			viewportWidth: setup.root.ownerDocument.defaultView!.innerWidth,
			gutterStacked: setup.gutterStacked()
		};
		this.settings = { epoch: epochs.styles, base };
		return base;
	}

	private checkSettings(): void {
		const { setup } = this;
		const face = setup.settings();
		const settings: StyleSettings = {
			justify: face.justify,
			hyphenate: face.hyphenate,
			pageView: setup.pageView(),
			readOnly: setup.readOnly(),
			viewportWidth: setup.root.ownerDocument.defaultView!.innerWidth,
			gutterStacked: setup.gutterStacked()
		};
		this.epochs.setSettings(settings);
	}

	/** the outermost call's start, else -1: nested calls are inside its time */
	private begin(): number {
		if (this.depth++) return -1;
		this.readBefore = this.tokens.readMs;
		return performance.now();
	}

	private end(start: number): void {
		this.depth--;
		if (start < 0) return;
		const readMs = this.tokens.readMs - this.readBefore;
		this.themeReadMs += readMs;
		this.styleMs += performance.now() - start - readMs;
	}
}
