// The shared themes from texpile.com/themes: listed when the gallery opens, installed into the themes folder
import { setThemeName, themeName } from '$lib/theme';
import { bridgeErrorText } from '$lib/workspace/templates/templateBridge';
import { themesBridge, type GalleryTheme } from './customThemes.svelte';
import { customThemeName } from './themeFiles';

export type ThemeGalleryStatus =
	| { kind: 'idle' }
	| { kind: 'loading' }
	| { kind: 'ready'; themes: GalleryTheme[] }
	| { kind: 'error'; reason: 'offline' | 'failed'; error?: string };

class ThemeGalleryState {
	open = $state(false);
	status = $state.raw<ThemeGalleryStatus>({ kind: 'idle' });
	/** picture urls by `<theme>/<1 to 3>`; '' while loading or when there is none to show */
	shots = $state.raw<ReadonlyMap<string, string>>(new Map());
	/** the theme a texpile.com link asked for, scrolled to once the list is in */
	focus = $state<string | null>(null);
	busy = $state<string | null>(null);
	failed = $state<{ name: string; error: string } | null>(null);

	show(focus: string | null = null): void {
		this.open = true;
		this.focus = focus;
		this.failed = null;
		void this.load();
	}

	hide(): void {
		this.open = false;
	}

	async load(): Promise<void> {
		if (this.status.kind !== 'ready') this.status = { kind: 'loading' };
		try {
			const res = await themesBridge()!.gallery();
			this.status = res.ok ? { kind: 'ready', themes: res.themes } : { kind: 'error', reason: res.reason, error: res.error };
		} catch (e) {
			this.status = { kind: 'error', reason: 'failed', error: bridgeErrorText(e) };
		}
		if (this.status.kind === 'ready') for (const t of this.status.themes) void this.fetchShot(t.name, 1);
	}

	async fetchShot(name: string, n: number): Promise<void> {
		const key = `${name}/${n}`;
		if (this.shots.has(key)) return;
		this.shots = new Map(this.shots).set(key, '');
		const got = await themesBridge()!
			.galleryShot(name, n)
			.catch(() => ({ ok: false as const }));
		if (got.ok) this.shots = new Map(this.shots).set(key, URL.createObjectURL(new Blob([got.bytes as BlobPart], { type: got.type })));
	}

	/** installing a theme also puts it on, the way a writer browsing themes wants to see it */
	async install(name: string): Promise<void> {
		await this.run(name, async () => {
			await themesBridge()!.install(name);
			setThemeName(customThemeName(`${name}.css`));
		});
	}

	async remove(name: string): Promise<void> {
		await this.run(name, async () => {
			await themesBridge()!.remove(name);
			if (themeName.current === customThemeName(`${name}.css`)) setThemeName('theme');
		});
	}

	private async run(name: string, action: () => Promise<void>): Promise<void> {
		this.busy = name;
		this.failed = null;
		try {
			await action();
		} catch (e) {
			this.failed = { name, error: bridgeErrorText(e) };
		} finally {
			this.busy = null;
		}
		await this.load();
	}
}

export const themeGallery = new ThemeGalleryState();
