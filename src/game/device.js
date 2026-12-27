// Is this a phone or a tablet? `?phone=1` or `?phone=0` in the address decides by hand.
const q = new URLSearchParams(location.search), n = navigator, mq = (s) => matchMedia(s).matches, mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1); // an iPad calls itself a Mac
export const PHONE = q.has('phone') ? q.get('phone') !== '0' : n.maxTouchPoints > 0 && (mobile || (mq('(pointer: coarse)') && !mq('(any-pointer: fine)')));
export const IOS = /iPhone|iPad|iPod/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1);
// Can this graphics chip draw into pictures brighter than white? Nearly all can; the rest get plain colours and simpler light.
export const bright = (renderer) => renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
if (PHONE) document.documentElement.classList.add('phone', ...(IOS ? ['ios'] : []));
// APK: the Android app from the download, which adds its name to the browser's. APP: any installed kind, so there is no browser around the game.
export const APK = /RasputitsaApp/.test(n.userAgent);
export const APP = APK || mq('(display-mode: fullscreen)') || mq('(display-mode: standalone)') || n.standalone === true;
