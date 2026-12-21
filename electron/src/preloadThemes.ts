// window.texpileThemes: the user's themes folder, its .css files, when any of it changed, and the shared gallery
import { contextBridge, ipcRenderer } from 'electron';
import { invokeFs, invokeReady } from './preloadIpc';

contextBridge.exposeInMainWorld('texpileThemes', {
	list: (): Promise<{ dir: string; files: string[] }> => invokeReady('themes:list'),
	open: (): Promise<string> => invokeReady('themes:open'),
	gallery: (): Promise<unknown> => invokeReady('themes:gallery'),
	galleryShot: (name: string, n: number): Promise<unknown> => invokeReady('themes:galleryShot', name, n),
	install: (name: string): Promise<unknown> => invokeFs('themes:install', name),
	remove: (name: string): Promise<unknown> => invokeFs('themes:remove', name),
	onChanged: (cb: () => void) => {
		function h() {
			cb();
		}
		ipcRenderer.on('themes:changed', h);
		return () => ipcRenderer.removeListener('themes:changed', h);
	}
});
