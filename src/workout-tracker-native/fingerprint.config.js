// The Android Maps key comes from GOOGLE_MAPS_API_KEY_ANDROID, which EAS has and
// a local `eas build` or `eas update` may not. Left in, the runtime version
// computed on this machine differs from the build's and EAS fails the build.
// Its value only fills an AndroidManifest meta-data entry and never changes
// between an update and the binary it lands on, so it is left out of the hash.
//
// eas.json is hashed too, byte for byte, so a submit-only edit (adding ascAppId
// after 1.2.4 build 44) or a CRLF/LF flip cut every update off from the live build.
// Its `submit` section never reaches the binary: it is dropped, and the rest is
// re-serialised so formatting stops counting. Build settings still change the hash.
const easJsonChunks = [];

/** @type {import('expo/fingerprint').Config} */
module.exports = {
  fileHookTransform: (source, chunk, isEndOfFile) => {
    if (source.type === 'contents' && source.id === 'expoConfig' && typeof chunk === 'string') {
      return chunk.replace(/"androidGoogleMapsApiKey"\s*:\s*"[^"]*",?/, '');
    }
    if (source.type === 'file' && source.filePath === 'eas.json') {
      if (!isEndOfFile) {
        easJsonChunks.push(Buffer.from(chunk));
        return null;
      }
      const { submit, ...rest } = JSON.parse(Buffer.concat(easJsonChunks.splice(0)).toString('utf8'));
      return JSON.stringify(rest);
    }
    return chunk;
  },
};
