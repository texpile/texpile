// the vendor-texlive-web workflow's upload for the TeX Live version the desktop app installs
import { TEXLIVE_VERSION, TEXLIVE_YEAR } from '../../../../../electron/src/texlive/texliveRelease';

// the host is named in web/_headers too
export const TEXLIVE_WEB_URL = `https://dl.texpile.com/vendor/texlive-web/${TEXLIVE_VERSION}/`;

/** the engines' programs, rebuilt since that upload so that LuaHBTeX's memory grows; a new version has them in its own */
export const TEX_PROGRAMS_URL = `https://dl.texpile.com/vendor/texlive-web/${TEXLIVE_VERSION}-programs-2/`;

/** the packages of that year's TeX Live, which the download host fetches from CTAN (tools/dl-worker) */
export const CTAN_PACKAGES_URL = `https://dl.texpile.com/vendor/ctan/${TEXLIVE_YEAR}/`;
