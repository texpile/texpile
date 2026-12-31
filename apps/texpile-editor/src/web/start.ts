// the browser version's first script: small, so the bar is up before the app's own files arrive
import { showDownload } from './loadingBar';

const { offerReload } = showDownload();
import('../main').catch(offerReload);
