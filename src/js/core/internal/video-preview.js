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

    // Most browsers render the first frame once it's loaded. Only play the video to its
    // first frame if loading stops after the metadata, before any frame data is available
    // (iOS Safari, which may not fire another `suspend` then). A `suspend` without metadata
    // is left over from `preload="none"`, before it was lifted.
    // A video that is already playing needs no preview, and pausing it would stop playback.
    function check() {
        if ($el.readyState >= $el.HAVE_CURRENT_DATA || !$el.paused) {
            cancel();
        } else if ($el.readyState === $el.HAVE_METADATA && $el.networkState === $el.NETWORK_IDLE) {
            // Stay cancelable until the first frame is shown, so playing the video in the
            // meantime prevents the pause
            off();
            frame = $el.requestVideoFrameCallback(() => {
                previews.delete($el);
                // Pausing an already paused video fires no `pause` event to reset the flag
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
    // A pending preview would pause the video again once its first frame is shown
    cancelPreview($el);
    play($el, onError);
}
