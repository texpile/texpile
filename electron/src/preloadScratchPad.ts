// window.texpileScratchPad: the scratch pad's text, and the edits other windows make to it
import { contextBridge, ipcRenderer } from 'electron';
import type { ScratchPadEdit, ScratchPadState } from './ipc/scratchPadIpc';

contextBridge.exposeInMainWorld('texpileScratchPad', {
	read: (): Promise<ScratchPadState> => ipcRenderer.invoke('scratchpad:read'),
	/** the new version, or null when `base` is behind */
	edit: (base: number, edits: ScratchPadEdit[]): Promise<number | null> => ipcRenderer.invoke('scratchpad:edit', base, edits),
	onChanged: (cb: (edits: ScratchPadEdit[], version: number) => void) => {
		function h(_e: unknown, edits: ScratchPadEdit[], version: number) {
			cb(edits, version);
		}
		ipcRenderer.on('scratchpad:changed', h);
		return () => ipcRenderer.removeListener('scratchpad:changed', h);
	}
});
