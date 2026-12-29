// the vendor-texlive-web workflow's upload for the TeX Live version the desktop app installs
import { TEXLIVE_VERSION } from '../../../../../electron/src/texlive/texliveRelease';

// the host is named in web/_headers too
export const TEXLIVE_WEB_URL = `https://dl.texpile.com/vendor/texlive-web/${TEXLIVE_VERSION}/`;
