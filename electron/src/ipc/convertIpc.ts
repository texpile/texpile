import { pandocReady, readForConvert, writeConverted, type ConvertSource } from '../convert/convertFile';
import type { DrawnPicture } from '../convert/pictures';
import { handleFs, handleFsE } from './ipcResult';

export function registerConvertIpc(): void {
	handleFs('convert:ready', pandocReady);
	handleFsE('convert:read', (e, source: ConvertSource) => readForConvert(e.sender.id, source));
	handleFsE('convert:write', (e, drawn: DrawnPicture[]) => writeConverted(e.sender.id, drawn));
}
