# sourced: Emscripten in <folder>/emsdk, on PATH:  . emsdk.sh <folder>
if [ ! -d "$1/emsdk" ]; then git clone -q https://github.com/emscripten-core/emsdk "$1/emsdk"; fi
"$1/emsdk/emsdk" install 6.0.6 > /dev/null
"$1/emsdk/emsdk" activate 6.0.6 > /dev/null
# shellcheck disable=SC1091
source "$1/emsdk/emsdk_env.sh" > /dev/null 2>&1
