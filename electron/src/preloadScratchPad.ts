// window.texpileScratchPad: the scratch pad's text, and its changes from other windows
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('texpileScratchPad', {
	read: (): Promise<string> => ipcRenderer.invoke('scratchpad:read'),
	write: (text: string): Promise<void> => ipcRenderer.invoke('scratchpad:write', text),
	onChanged: (cb: (text: string) => void) => {
		function h(_e: unknown, text: string) {
			cb(text);
		}
		ipcRenderer.on('scratchpad:changed', h);
		return () => ipcRenderer.removeListener('scratchpad:changed', h);
	}
});
