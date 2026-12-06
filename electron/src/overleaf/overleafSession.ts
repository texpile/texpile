import { app, session as electronSession, type Session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_OVERLEAF_SERVER = 'https://www.overleaf.com';

export function overleafPartition(): Session {
	return electronSession.fromPartition('persist:overleaf');
}

function serverFile(): string {
	return path.join(app.getPath('userData'), 'overleaf.json');
}

export function normalizeServer(input: string): string {
	let url: URL;
	try {
		url = new URL(input.trim() || DEFAULT_OVERLEAF_SERVER);
	} catch {
		throw new Error('network');
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('network');
	return url.origin;
}

export function readServer(): string {
	try {
		const stored = JSON.parse(fs.readFileSync(serverFile(), 'utf8')) as { server?: string };
		return normalizeServer(stored.server ?? DEFAULT_OVERLEAF_SERVER);
	} catch {
		return DEFAULT_OVERLEAF_SERVER;
	}
}

export function writeServer(server: string | null): void {
	try {
		if (server) fs.writeFileSync(serverFile(), JSON.stringify({ server }));
		else fs.rmSync(serverFile(), { force: true });
	} catch {
		// the cookies still hold the sign-in; the server falls back to the default
	}
}

/** the partition's fetch (Chromium's network stack: cookies and system proxy). A redirect comes back as a 302 because
 *  Electron rejects a manual redirect instead of returning it */
export async function fetchOverleaf(url: string, init: RequestInit = {}): Promise<Response> {
	try {
		return await overleafPartition().fetch(url, { ...init, redirect: 'manual' });
	} catch (err) {
		if (err instanceof Error && /redirect was cancelled/i.test(err.message)) return new Response(null, { status: 302 });
		throw err;
	}
}
