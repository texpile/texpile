import { cloudAccount, cloudCall, connect, disconnect } from '../cloud/cloudAccount';
import { uploadFolder } from '../cloud/cloudUpload';
import { listRepos } from '../cloud/githubRepos';
import { repoHasDocuments } from '../cloud/repoDocuments';
import { addServer, removeServer, serverCall, serverName, uploadToServer } from '../cloud/selfHostedServers';
import { handleFs } from './ipcResult';

export function registerCloudIpc(): void {
	handleFs('cloud:account', cloudAccount);
	handleFs('cloud:connect', connect);
	handleFs('cloud:disconnect', disconnect);
	handleFs('cloud:call', async (method: string, path: string, body?: unknown) => cloudCall(String(method), String(path), body));
	handleFs('cloud:repos', listRepos);
	handleFs('cloud:repoHasDocuments', async (fullName: string, branch: string) => repoHasDocuments(String(fullName), String(branch)));
	handleFs('cloud:upload', async (name: string, root: string, rels: string[]) =>
		uploadFolder(String(name), String(root), rels.map(String))
	);
	handleFs('cloud:addServer', async (address: string, key: string) => addServer(String(address), String(key)));
	handleFs('cloud:removeServer', async (address: string) => removeServer(String(address)));
	handleFs('cloud:serverName', async (address: string) => serverName(String(address)));
	handleFs('cloud:serverCall', async (address: string, method: string, path: string, body?: unknown) =>
		serverCall(String(address), String(method), String(path), body)
	);
	handleFs('cloud:serverUpload', async (address: string, name: string, root: string, rels: string[]) =>
		uploadToServer(String(address), String(name), String(root), rels.map(String))
	);
}
