// The shared themes, read on demand from GitHub: texpile/themes holds the list (theme-list.json), each theme lives in its
// author's repo at that repo's newest commit. Served by functions/themes/[[path]].ts and cached there.
const LIST_URL = 'https://raw.githubusercontent.com/texpile/themes/HEAD/theme-list.json';
const MAX_THEME_BYTES = 2 * 1024 * 1024;
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
const SEGMENT = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;
const ASSET = /\.(woff2|woff|ttf|otf|png|jpe?g|webp|gif|svg)$/i;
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
type ListEntry = { repo: string; path?: string };
type TreeEntry = { path: string; type: string; sha: string; size?: number };

function text(value: unknown, max: number): string | null {
	return typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null;
}

function listEntry(value: unknown): ListEntry | null {
	const e = value as Record<string, unknown> | null;
	if (!e || typeof e.repo !== 'string' || !REPO.test(e.repo)) return null;
	if (e.path !== undefined && (typeof e.path !== 'string' || e.path.startsWith('/') || e.path.split('/').includes('..'))) return null;
	return { repo: e.repo, path: (e.path as string | undefined)?.replace(/\/+$/, '') };
}

export function rawUrl(repo: string, commit: string, path: string): string {
	return `https://raw.githubusercontent.com/${repo}/${commit}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

async function json<T>(res: Response): Promise<T> {
	if (!res.ok) throw new Error(`${res.url}: HTTP ${res.status}`);
	return (await res.json()) as T;
}

/** the repo's newest commit and every file in it */
async function readRepo(fetch: Fetch, repo: string, token?: string): Promise<{ commit: string; tree: TreeEntry[] }> {
	const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'texpile.com' };
	if (token) headers.Authorization = `Bearer ${token}`;
	const { sha } = await json<{ sha: string }>(await fetch(`https://api.github.com/repos/${repo}/commits/HEAD`, { headers }));
	const { tree } = await json<{ tree: TreeEntry[] }>(
		await fetch(`https://api.github.com/repos/${repo}/git/trees/${sha}?recursive=1`, { headers })
	);
	return { commit: sha, tree };
}

async function readTheme(fetch: Fetch, entry: ListEntry, repo: { commit: string; tree: TreeEntry[] }) {
	const dir = entry.path ? `${entry.path}/` : '';
	const inDir = repo.tree.filter((t) => t.type === 'blob' && t.path.startsWith(dir)).map((t) => ({ ...t, rel: t.path.slice(dir.length) }));
	// the one .css at the top of the folder names the theme
	const cssFiles = inDir.filter((t) => !t.rel.includes('/') && t.rel.endsWith('.css'));
	const name = cssFiles.length === 1 ? cssFiles[0].rel.slice(0, -'.css'.length) : '';
	if (!NAME.test(name) || name.length > 40) return null;
	const css = `${name}.css`;
	if (!inDir.some((t) => t.rel === 'theme.json')) return null;
	const shots = SCREENSHOTS.findIndex((shot) => !inDir.some((t) => t.rel === shot));
	if (shots === 0) return null;
	const files: GalleryFile[] = inDir
		.filter(
			(t) =>
				t.rel === css ||
				(t.rel.startsWith(`${name}/`) &&
					t.rel
						.split('/')
						.slice(1)
						.every((s) => SEGMENT.test(s)) &&
					ASSET.test(t.rel))
		)
		.map((t) => ({ path: t.rel, size: t.size ?? 0, sha: t.sha }));
	if (files.reduce((sum, f) => sum + f.size, 0) > MAX_THEME_BYTES) return null;
	const meta = await json<Record<string, unknown>>(await fetch(rawUrl(entry.repo, repo.commit, `${dir}theme.json`)));
	const label = text(meta.label, 40);
	const author = text(meta.author, 39);
	const description = text(meta.description, 140);
	if (!label || !author || !description) return null;
	return { name, label, author, description, repo: entry.repo, path: entry.path, shots: shots === -1 ? SCREENSHOTS.length : shots, files };
}

/** a theme that cannot be read is left out; the list itself failing fails the gallery */
export async function readGallery(fetch: Fetch, token?: string): Promise<Gallery> {
	const list = await json<unknown>(await fetch(LIST_URL));
	const entries = (Array.isArray(list) ? list : []).map(listEntry).filter((e): e is ListEntry => !!e);
	const repos = new Map<string, ReturnType<typeof readRepo>>();
	for (const e of entries) if (!repos.has(e.repo)) repos.set(e.repo, readRepo(fetch, e.repo, token));
	const gallery: Gallery = { themes: [], sources: {} };
	const seen = new Set<string>();
	for (const e of entries) {
		try {
			const repo = await repos.get(e.repo)!;
			const theme = await readTheme(fetch, e, repo);
			if (!theme || seen.has(theme.name)) continue;
			seen.add(theme.name);
			gallery.themes.push(theme);
			gallery.sources[theme.name] = { repo: e.repo, commit: repo.commit, dir: e.path ? `${e.path}/` : '' };
		} catch (err) {
			console.warn(`theme in ${e.repo} left out:`, err);
		}
	}
	gallery.themes.sort((a, b) => a.label.localeCompare(b.label));
	return gallery;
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
