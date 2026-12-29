export type CloudReply = { status: number; body: unknown };
export type CloudUploadResult =
	{ ok: true; repo: CloudRepo } | { ok: false; failure: 'signed-out' | 'name-taken' | 'other'; error?: string };
/** a repo on GitHub, and the person or organization that holds it */
export type CloudRepo = {
	id: number;
	fullName: string;
	/** the default branch, which a shared project commits to */
	branch: string;
	pushedAt: string | null;
	account: { login: string; id: number; organization: boolean };
};
export type CloudRepoList = { ok: true; repos: CloudRepo[]; organizationsUrl: string } | { ok: false; failure: 'signed-out' };
export type CloudConnectResult = { ok: true; login: string } | { ok: false; failure: 'signed-out' | 'other'; error?: string };
export type AddServerResult =
	{ ok: true; name: string; login: string } | { ok: false; failure: 'unreachable' | 'no-server' | 'newer' | 'refused' };
/** `status` 0: the server did not answer */
export type ServerUploadResult = { ok: true; project: unknown } | { ok: false; status: number; error: string };

export type CloudBridge = {
	account(): Promise<string | null>;
	/** the GitHub account that is signed in, on Texpile's server too */
	connect(): Promise<CloudConnectResult>;
	disconnect(): Promise<void>;
	call(method: string, path: string, body?: unknown): Promise<CloudReply>;
	repos(): Promise<CloudRepoList>;
	/** whether the branch holds a LaTeX or Typst file */
	repoHasDocuments(fullName: string, branch: string): Promise<boolean>;
	upload(name: string, root: string, rels: string[]): Promise<CloudUploadResult>;
	addServer(address: string, key: string): Promise<AddServerResult>;
	removeServer(address: string): Promise<void>;
	serverName(address: string): Promise<string | null>;
	serverCall(address: string, method: string, path: string, body?: unknown): Promise<CloudReply>;
	serverUpload(address: string, name: string, root: string, rels: string[]): Promise<ServerUploadResult>;
};

export function cloudBridge(): CloudBridge | null {
	return (typeof window !== 'undefined' && window.texpileCloud) || null;
}
