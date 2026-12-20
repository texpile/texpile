import { contentType, fileUrl, readGallery, type Gallery } from '../../src/lib/server/themeGallery';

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
	if (!isIndex && route[0] !== 'files' && route[0] !== 'shots') return context.next();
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
