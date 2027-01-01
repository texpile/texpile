import { BrowserWindow } from 'electron';
import { account, signIn, signOut } from '../overleaf/overleafAccount';
import { connect, disconnect, emit } from '../overleaf/overleafConnections';
import { projects } from '../overleaf/overleafProjects';
import { request } from '../overleaf/overleafRequest';
import { readServer } from '../overleaf/overleafSession';
import { makeTempFolder } from '../mirror/tempFolders';
import { handleFs, handleFsE } from './ipcResult';

export function registerOverleafIpc(): void {
	handleFs('overleaf:account', account);
	handleFsE('overleaf:signIn', (e, server: string) => signIn(BrowserWindow.fromWebContents(e.sender), server));
	handleFs('overleaf:signOut', signOut);
	handleFs('overleaf:projects', projects);
	handleFs('overleaf:request', request);
	handleFsE('overleaf:connect', (e, projectId: string) => connect(e.sender, projectId));
	handleFs('overleaf:emit', emit);
	handleFs('overleaf:disconnect', async (connectionId: string) => disconnect(connectionId));
	handleFsE('overleaf:mirrorFolder', (e, projectId: string, name: string) => {
		const server = readServer();
		const config = { kind: 'overleaf', server, projectId: String(projectId) };
		return makeTempFolder(e.sender, 'overleaf', `${server}/${projectId}`, String(name), config);
	});
}
