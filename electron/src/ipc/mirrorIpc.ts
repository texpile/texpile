import { disposeTempFolder, makeTempFolder, sweepTempFolders } from '../mirror/tempFolders';
import { handleFs, handleFsE } from './ipcResult';

export function registerMirrorIpc(): void {
	handleFsE('mirror:sessionFolder', (e, code: string, name: string) =>
		makeTempFolder(e.sender, 'sessions', String(code), String(name), { kind: 'session' })
	);
	handleFs('mirror:disposeFolder', (folder: string) => disposeTempFolder(String(folder)));
	handleFs('mirror:sweep', () => sweepTempFolders());
}
