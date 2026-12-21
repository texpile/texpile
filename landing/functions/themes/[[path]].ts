import { contentType, downloadOf, fileUrl, readGallery, type Gallery } from '../../src/lib/server/themeGallery';
import { zipStored } from '../../src/lib/server/themeZip';

type Env = { GITHUB_TOKEN?: string };
type PagesContext = {
	request: Request;
	env: Env;
	params: { path?: string[] };
	waitUntil(promise: Promise<unknown>): void;
	next(): Promise<Response>;
};

const MAX_AGE = 600;
const GALLERY_KEY = 'https://texpile.com/themes/__gallery';

async function cachedGallery(context: PagesContext): Promise<Gallery> {
	const cache = (caches as unknown as { default: Cache }).default;
	const hit = await cache.match(GALLERY_KEY);
	if (hit) return (await hit.json()) as Gallery;
	const gallery = await readGallery((url, init) => fetch(url, init), context.env.GITHUB_TOKEN);
	const stored = new Response(JSON.stringify(gallery), {
		headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${MAX_AGE}` }
	});
	context.waitUntil(cache.put(GALLERY_KEY, stored));
	return gallery;
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
	const route = context.params.path ?? [];
	const isIndex = route.length === 1 && route[0] === 'index.json';
	if (!isIndex && !['files', 'shots', 'download'].includes(route[0])) return context.next();
	let gallery: Gallery;
	try {
		gallery = await cachedGallery(context);
	} catch (err) {
		console.error('theme gallery:', err);
		return new Response('The theme list could not be read from GitHub.', { status: 502 });
	}
	if (isIndex) {
		return new Response(JSON.stringify({ v: 1, themes: gallery.themes }), {
			headers: {
				'Content-Type': 'application/json; charset=utf-8',
				'Cache-Control': `public, max-age=${MAX_AGE}`,
				'Access-Control-Allow-Origin': '*'
			}
		});
	}
	if (route[0] === 'download') return download(gallery, route);
	const url = fileUrl(gallery, route);
	if (!url) return new Response('Not found', { status: 404 });
	const upstream = await fetch(url, { cf: { cacheTtl: 86400, cacheEverything: true } } as RequestInit);
	if (!upstream.ok) return new Response('Not found', { status: 404 });
	return new Response(upstream.body, {
		headers: {
			'Content-Type': contentType(route[route.length - 1]),
			'Cache-Control': `public, max-age=${MAX_AGE}`,
			'X-Content-Type-Options': 'nosniff'
		}
	});
}

async function download(gallery: Gallery, route: string[]): Promise<Response> {
	const found = route.length === 2 ? downloadOf(gallery, route[1]) : null;
	if (!found) return new Response('Not found', { status: 404 });
	const files = await Promise.all(
		found.files.map(async (f) => {
			const res = await fetch(f.url, { cf: { cacheTtl: 86400, cacheEverything: true } } as RequestInit);
			if (!res.ok) throw new Error(`${f.url}: HTTP ${res.status}`);
			return { path: f.path, bytes: new Uint8Array(await res.arrayBuffer()) };
		})
	).catch(() => null);
	if (!files) return new Response('The theme could not be read from GitHub.', { status: 502 });
	const zip = found.name.endsWith('.zip');
	return new Response(zip ? zipStored(files) : files[0].bytes, {
		headers: {
			'Content-Type': zip ? 'application/zip' : contentType(found.name),
			'Content-Disposition': `attachment; filename="${found.name}"`,
			'Cache-Control': `public, max-age=${MAX_AGE}`,
			'X-Content-Type-Options': 'nosniff'
		}
	});
}
