// The shared themes: texpile/themes builds gallery.json from its theme-list.json every hour, each theme pinned to a commit of
// its author's repo. Served by functions/themes/[[path]].ts and cached there.
const GALLERY_URL = 'https://raw.githubusercontent.com/texpile/themes/HEAD/gallery.json';
const SCREENSHOTS = ['screenshot.png', 'screenshot-2.png', 'screenshot-3.png'];

/** sha: the git blob hash GitHub reports for the file */
export type GalleryFile = { path: string; size: number; sha: string };
export type GalleryTheme = {
	name: string;
	label: string;
	author: string;
	description: string;
	repo: string;
	/** the theme's folder in the repo; none for the root */
	path?: string;
	/** how many screenshots, 1 to 3 */
	shots: number;
	files: GalleryFile[];
};
/** where a listed theme's files are read from */
export type ThemeSource = { repo: string; commit: string; dir: string };
export type Gallery = { themes: GalleryTheme[]; sources: Record<string, ThemeSource> };

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export function rawUrl(repo: string, commit: string, path: string): string {
	return `https://raw.githubusercontent.com/${repo}/${commit}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

export async function readGallery(fetch: Fetch): Promise<Gallery> {
	const res = await fetch(GALLERY_URL);
	if (!res.ok) throw new Error(`gallery.json: HTTP ${res.status}`);
	const gallery = (await res.json()) as Partial<Gallery>;
	if (!Array.isArray(gallery.themes) || !gallery.sources || typeof gallery.sources !== 'object')
		throw new Error('gallery.json is not a gallery');
	return { themes: gallery.themes, sources: gallery.sources };
}

const TYPES: Record<string, string> = {
	css: 'text/css; charset=utf-8',
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	webp: 'image/webp',
	gif: 'image/gif',
	svg: 'image/svg+xml',
	woff: 'font/woff',
	woff2: 'font/woff2',
	ttf: 'font/ttf',
	otf: 'font/otf'
};

export function contentType(path: string): string {
	return TYPES[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';
}

/** the raw URL behind /themes/files/<name>/<path> or /themes/shots/<name>/<1 to 3>.png, or null when the gallery has no such file */
export function fileUrl(gallery: Gallery, route: string[]): string | null {
	const [kind, name, ...rest] = route;
	if (kind === 'shots') {
		const n = rest.length === 1 ? ['1.png', '2.png', '3.png'].indexOf(rest[0]) : -1;
		const source = gallery.sources[name];
		const count = gallery.themes.find((t) => t.name === name)?.shots ?? 0;
		return source && n >= 0 && n < count ? rawUrl(source.repo, source.commit, `${source.dir}${SCREENSHOTS[n]}`) : null;
	}
	if (kind !== 'files' || !name) return null;
	const source = gallery.sources[name];
	const path = rest.join('/');
	const listed = gallery.themes.find((t) => t.name === name)?.files.some((f) => f.path === path);
	return source && listed ? rawUrl(source.repo, source.commit, `${source.dir}${path}`) : null;
}

/** what /themes/download/<name> hands out: the .css alone, or a .zip of the .css and its folder */
export function downloadOf(gallery: Gallery, file: string): { name: string; files: { path: string; url: string }[] } | null {
	const name = file.replace(/\.(css|zip)$/, '');
	const theme = gallery.themes.find((t) => t.name === name);
	const source = gallery.sources[name];
	if (!theme || !source || file !== `${name}.${theme.files.length === 1 ? 'css' : 'zip'}`) return null;
	return {
		name: file,
		files: theme.files.map((f) => ({ path: f.path, url: rawUrl(source.repo, source.commit, `${source.dir}${f.path}`) }))
	};
}
