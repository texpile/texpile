// The repos a new shared project can be made of: every one the signed-in person may write to, organizations' included
import { forgetGithubSession, githubSession } from '../git/auth/githubSession';
import { GITHUB_CLIENT_ID, GITHUB_WEB } from '../git/auth/githubAuthConfig';
import { GithubError, githubRequest } from './githubRequest';

export type GithubRepo = {
	id: number;
	full_name: string;
	default_branch: string;
	pushed_at: string | null;
	archived: boolean;
	owner: { login: string; id: number; type: string };
	permissions?: { push?: boolean };
};
export type ListedRepo = {
	id: number;
	fullName: string;
	branch: string;
	pushedAt: string | null;
	account: { login: string; id: number; organization: boolean };
};
/** `organizationsUrl`: GitHub's page where an organization is asked to let the sign-in see its repos */
export type RepoList = { ok: true; repos: ListedRepo[]; organizationsUrl: string } | { ok: false; failure: 'signed-out' };

const MAX_PAGES = 50;

export function shownRepo(r: GithubRepo): ListedRepo {
	return {
		id: r.id,
		fullName: r.full_name,
		branch: r.default_branch,
		pushedAt: r.pushed_at,
		account: { login: r.owner.login, id: r.owner.id, organization: r.owner.type === 'Organization' }
	};
}

export async function listRepos(): Promise<RepoList> {
	const github = await githubSession();
	if (!github) return { ok: false, failure: 'signed-out' };
	const page = (n: number) =>
		githubRequest(github.token, 'GET', `/user/repos?affiliation=owner,collaborator,organization_member&sort=pushed&per_page=100&page=${n}`);
	try {
		const first = await page(1);
		const last = Number(first.headers.get('link')?.match(/[?&]page=(\d+)[^>]*>; rel="last"/)?.[1] ?? 1);
		const rest = await Promise.all(Array.from({ length: Math.min(last, MAX_PAGES) - 1 }, (_, i) => page(i + 2)));
		const repos = (await Promise.all([first, ...rest].map((res) => res.json() as Promise<GithubRepo[]>))).flat();
		return {
			ok: true,
			repos: repos.filter((r) => r.permissions?.push && !r.archived).map(shownRepo),
			organizationsUrl: `${GITHUB_WEB}/settings/connections/applications/${GITHUB_CLIENT_ID}`
		};
	} catch (e) {
		if (!(e instanceof GithubError) || e.status !== 401) throw e;
		forgetGithubSession(github.token);
		return { ok: false, failure: 'signed-out' };
	}
}
