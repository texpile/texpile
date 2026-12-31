import { net } from 'electron';
import { GITHUB_API } from '../git/auth/githubAuthConfig';

export class GithubError extends Error {
	constructor(readonly status: number) {
		super(`GitHub answered ${status}`);
	}
}

/** one call to GitHub's API with the sign-in's token; anything but a success throws */
export async function githubRequest(token: string, method: string, path: string, body?: unknown): Promise<Response> {
	const res = await net.fetch(`${GITHUB_API}${path}`, {
		method,
		headers: {
			accept: 'application/vnd.github+json',
			authorization: `Bearer ${token}`,
			'x-github-api-version': '2022-11-28',
			...(body ? { 'content-type': 'application/json' } : {})
		},
		body: body ? JSON.stringify(body) : undefined
	});
	if (!res.ok) throw new GithubError(res.status);
	return res;
}
