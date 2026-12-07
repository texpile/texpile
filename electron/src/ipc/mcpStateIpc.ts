// eager: the agent tab's tools need these while the Preferences server is off, which holds the mcp step
import { ipcMain } from 'electron';
import { publishWindowState, type WindowState } from '../mcp/windowState';
import { deliverResponse } from '../mcp/bridge';

export function registerMcpStateIpc(): void {
	ipcMain.on('mcp:response', (_e, payload: { id: number; data: unknown }) => {
		if (payload && typeof payload.id === 'number') deliverResponse(payload.id, payload.data);
	});
	ipcMain.on('mcp:publishState', (e, state: Omit<WindowState, 'updatedAt'>) => {
		publishWindowState(e.sender.id, state);
	});
}
