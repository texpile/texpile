export type GalleryTheme = { name: string; label: string; author: string; description: string; repo: string; shots: number };
export type GalleryThemes = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; themes: GalleryTheme[] };

export async function loadGalleryThemes(): Promise<GalleryThemes> {
	try {
		const res = await fetch('/themes/index.json');
		if (!res.ok) return { kind: 'failed' };
		const body = (await res.json()) as { themes?: GalleryTheme[] };
		return { kind: 'ready', themes: body.themes ?? [] };
	} catch {
		return { kind: 'failed' };
	}
}
