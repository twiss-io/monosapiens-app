// The standalone presentation and the installed development build keep their own flows.
declare const __MS_RELEASE__: boolean;
export const release = typeof __MS_RELEASE__ !== 'undefined' && __MS_RELEASE__;
