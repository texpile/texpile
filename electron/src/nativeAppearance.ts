// menus and dialogs follow the app's Light / Dark / System
import { ipcMain, nativeTheme } from 'electron';

export function registerNativeAppearanceIpc(): void {
	ipcMain.on('window:appearance', (_e, choice: unknown) => {
		if (choice === 'light' || choice === 'dark' || choice === 'system') nativeTheme.themeSource = choice;
	});
}
