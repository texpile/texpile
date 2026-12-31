import { forgetGithubSession, githubSession } from '../git/auth/githubSession';
import { GithubError, githubRequest } from './githubRequest';

type Tree = { tree: { path: string; type: string }[] };

/** whether the branch holds a .tex or .typ file; true as well for a repo that cannot be read, such as an empty one */
export async function repoHasDocuments(fullName: string, branch: string): Promise<boolean> {
	const github = await githubSession();
	if (!github) return true;
	try {
		const res = await githubRequest(github.token, 'GET', `/repos/${fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
		return ((await res.json()) as Tree).tree.some((e) => e.type === 'blob' && /\.(tex|typ)$/i.test(e.path));
	} catch (e) {
		if (!(e instanceof GithubError)) throw e;
		if (e.status === 401) forgetGithubSession(github.token);
		return true;
	}
}
