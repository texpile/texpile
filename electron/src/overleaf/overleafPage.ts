import type { OverleafAccount } from './overleafTypes';
import { fetchOverleaf, readServer } from './overleafSession';

let csrfToken = '';

export function currentCsrfToken(): string {
	return csrfToken;
}

function decodeEntities(value: string): string {
	return value
		.replace(/&quot;/g, '"')
		.replace(/&#x27;|&#39;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&');
}

function readMeta(html: string, name: string): string | undefined {
	const tag = html.match(new RegExp(`<meta\\s+name="${name}"[^>]*>`));
	const content = tag?.[0].match(/content="([^"]*)"/);
	return content ? decodeEntities(content[1]) : undefined;
}

function readUserName(html: string): string {
	try {
		const user = JSON.parse(readMeta(html, 'ol-user') ?? '{}') as { first_name?: string; last_name?: string };
		return [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
	} catch {
		return '';
	}
}

/** reads the account settings page with the stored cookies; null when Overleaf asks to sign in again */
export async function readAccountPage(server = readServer()): Promise<OverleafAccount | null> {
	const response = await fetchOverleaf(`${server}/user/settings`);
	if (response.status >= 300 && response.status < 400) return null;
	if (!response.ok) throw new Error(response.status >= 500 ? 'server' : 'network');
	const html = await response.text();
	const userId = readMeta(html, 'ol-user_id');
	const token = readMeta(html, 'ol-csrfToken');
	if (!userId || !token) return null;
	csrfToken = token;
	return { server, userId, email: readMeta(html, 'ol-usersEmail') ?? '', name: readUserName(html) };
}

export function forgetCsrfToken(): void {
	csrfToken = '';
}
