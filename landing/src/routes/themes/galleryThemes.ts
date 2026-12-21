export type GalleryTheme = {
	name: string;
	label: string;
	author: string;
	description: string;
	repo: string;
	shots: number;
	files: { path: string }[];
};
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

/** a theme that is one .css downloads as that file, one with assets as a .zip */
export function downloadFile(theme: GalleryTheme): string {
	return `${theme.name}.${theme.files.length === 1 ? 'css' : 'zip'}`;
}
