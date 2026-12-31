// the vendor-texlive-web workflow's upload for the TeX Live version the desktop app installs
import { TEXLIVE_VERSION, TEXLIVE_YEAR } from '../../../../../electron/src/texlive/texliveRelease';

// the host is named in web/_headers too
// -2: the workflow's build number, raised when the same version is built again
export const TEXLIVE_WEB_URL = `https://dl.texpile.com/vendor/texlive-web/${TEXLIVE_VERSION}-2/`;

/** the packages of that year's TeX Live, which the download host fetches from CTAN (tools/dl-worker) */
export const CTAN_PACKAGES_URL = `https://dl.texpile.com/vendor/ctan/${TEXLIVE_YEAR}/`;
