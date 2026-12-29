// Upload this folder: a new private repo made with the GitHub sign-in's token, and the folder as its second
// commit through the git data API, which needs a first commit to build on (auto_init's README)
import { net } from 'electron';
import { githubSession } from '../git/auth/githubSession';
import { folderFiles, type FolderFile } from './folderFiles';
import { GithubError, githubRequest } from './githubRequest';
import { shownRepo, type GithubRepo, type ListedRepo } from './githubRepos';

export type UploadResult = { ok: true; repo: ListedRepo } | { ok: false; failure: 'signed-out' | 'name-taken' | 'other'; error?: string };

async function uploadWith(token: string, name: string, files: FolderFile[]): Promise<ListedRepo> {
	async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
		return (await githubRequest(token, method, path, body)).json() as Promise<T>;
	}
	const repo = await call<GithubRepo & { default_branch: string }>('POST', '/user/repos', { name, private: true, auto_init: true });
	const at = `/repos/${repo.full_name}`;
	const ref = `${at}/git/ref/heads/${encodeURIComponent(repo.default_branch)}`;
	// a repo made a moment ago can answer 409 or 404 for its first commit
	let head: { object: { sha: string } } | null = null;
	for (let attempt = 0; !head; attempt++) {
		head = await call<{ object: { sha: string } }>('GET', ref).catch((e: unknown) => {
			if (attempt >= 5 || !(e instanceof GithubError)) throw e;
			return new Promise<null>((r) => setTimeout(() => r(null), 1000));
		});
	}
	const base = await call<{ tree: { sha: string } }>('GET', `${at}/git/commits/${head.object.sha}`);
	const tree = [];
	for (const f of files) {
		const blob = await call<{ sha: string }>('POST', `${at}/git/blobs`, {
			content: Buffer.from(f.bytes).toString('base64'),
			encoding: 'base64'
		});
		tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
	}
	const made = await call<{ sha: string }>('POST', `${at}/git/trees`, { base_tree: base.tree.sha, tree });
	const commit = await call<{ sha: string }>('POST', `${at}/git/commits`, {
		message: 'Initial upload',
		tree: made.sha,
		parents: [head.object.sha]
	});
	await call('PATCH', `${at}/git/refs/heads/${encodeURIComponent(repo.default_branch)}`, { sha: commit.sha });
	return shownRepo(repo);
}

/** `rels`: the folder's files the window chose, forward slashes */
export async function uploadFolder(name: string, root: string, rels: string[]): Promise<UploadResult> {
	try {
		const github = await githubSession();
		if (!github) return { ok: false, failure: 'signed-out' };
		const files: FolderFile[] = [];
		for await (const f of folderFiles(root, rels)) files.push(f);
		return { ok: true, repo: await uploadWith(github.token, name, files) };
	} catch (e) {
		if (e instanceof GithubError && e.status === 401) return { ok: false, failure: 'signed-out' };
		if (e instanceof GithubError && e.status === 422) return { ok: false, failure: 'name-taken' };
		return { ok: false, failure: 'other', error: e instanceof Error ? e.message : String(e) };
	}
}
