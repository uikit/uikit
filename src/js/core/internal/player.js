import { includes, isTag, noop, once } from 'uikit-util';

export function play(el, onError = noop) {
    if (isIFrame(el)) {
        call(el, { func: 'playVideo', method: 'play' });
    }

    if (isHTML5(el)) {
        el.play().catch(onError);
    }
}

export function pause(el) {
    if (isIFrame(el)) {
        // Safari ignores the attribute loading=lazy when the src gets set through JS
        el[stateKey] && call(el, { func: 'pauseVideo', method: 'pause' });
    }

    if (isHTML5(el)) {
        el.pause();
    }
}

// Native videos only, iframes don't report their playback state
export function isPlaying(el) {
    return !el.paused && !el.ended;
}

export function mute(el) {
    if (isIFrame(el)) {
        call(el, { func: 'mute', method: 'setVolume', value: 0 });
    }

    if (isHTML5(el)) {
        el.muted = true;
    }
}

function isHTML5(el) {
    return isTag(el, 'video');
}

function isIFrame(el) {
    return isTag(el, 'iframe') && (isYoutube(el) || isVimeo(el));
}

function isYoutube(el) {
    return /\/\/.*?youtube(-nocookie)?\.[a-z]+\/(watch\?v=[^&\s]+|embed)|youtu\.be\/.*/.test(
        el.src,
    );
}

function isVimeo(el) {
    return /vimeo\.com\/video\/.*/.test(el.src);
}

async function call(el, cmd) {
    await enableApi(el);
    post(el, cmd);
}

function post(el, cmd) {
    el.contentWindow.postMessage(JSON.stringify({ event: 'command', ...cmd }), '*');
}

const stateKey = Symbol();
let counter = 0;
function enableApi(el) {
    if (el[stateKey]) {
        return el[stateKey];
    }

    const youtube = isYoutube(el);
    const vimeo = isVimeo(el);

    const id = ++counter;
    let poller;

    return (el[stateKey] = new Promise((resolve) => {
        youtube &&
            once(el, 'load', () => {
                const listener = () => post(el, { event: 'listening', id });
                poller = setInterval(listener, 100);
                listener();
            });

        once(window, 'message', resolve, false, ({ data }) => {
            try {
                data = JSON.parse(data);
                return (
                    (youtube && data?.id === id && data.event === 'onReady') ||
                    (vimeo && Number(data?.player_id) === id)
                );
            } catch {}
        });

        el.src = `${el.src}${includes(el.src, '?') ? '&' : '?'}${
            youtube ? 'enablejsapi=1' : `api=1&player_id=${id}`
        }`;
    }).then(() => clearInterval(poller)));
}
