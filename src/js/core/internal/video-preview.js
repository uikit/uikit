import { on } from 'uikit-util';
import { pause, play } from './player';

const previews = new WeakMap();

// Call once the video is in view
export function preview($el, onPause, checkNow) {
    if (!$el.requestVideoFrameCallback) {
        return;
    }

    let frame;
    const off = on($el, 'loadedmetadata loadeddata suspend', check);
    const cancel = () => {
        off();
        $el.cancelVideoFrameCallback(frame);
        previews.delete($el);
    };
    previews.set($el, cancel);

    // Most browsers render the first frame once loaded. If loading stops after the metadata
    // (iOS Safari, which may not fire another `suspend`), play up to the first frame.
    // A `suspend` without metadata is left over from `preload="none"`.
    // A playing video needs no preview, pausing would stop it.
    function check() {
        if ($el.readyState >= $el.HAVE_CURRENT_DATA || !$el.paused) {
            cancel();
        } else if ($el.readyState === $el.HAVE_METADATA && $el.networkState === $el.NETWORK_IDLE) {
            // Stay cancelable, so playing the video in the meantime prevents the pause
            off();
            frame = $el.requestVideoFrameCallback(() => {
                previews.delete($el);
                // A paused video fires no `pause` event to reset the flag
                if (!$el.paused) {
                    onPause();
                }
                pause($el);
            });
            play($el);
        }
    }

    if (checkNow) {
        check();
    }
}

export function cancelPreview($el) {
    previews.get($el)?.();
}

export function playVideo($el, onError) {
    // A pending preview would pause the video again
    cancelPreview($el);
    play($el, onError);
}
