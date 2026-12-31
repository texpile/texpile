import { git, resolveRepoRoot } from './gitService';

/** which files of the folder .gitignore leaves out, by path from `root`; none where the folder is not in a repository */
export async function ignoredIn(root: string): Promise<(rel: string) => boolean> {
	if (!(await resolveRepoRoot(root)).repo) return () => false;
	const out = await git(root).raw(['ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z']);
	const ignored = out.split('\0').filter(Boolean);
	const files = new Set(ignored);
	const folders = ignored.filter((p) => p.endsWith('/'));
	return (rel) => files.has(rel) || folders.some((p) => rel.startsWith(p));
}
