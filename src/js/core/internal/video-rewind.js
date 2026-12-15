export function playReverse(el, playbackRate) {
    if (!playbackRate) {
        return;
    }

    const start = el.currentTime;

    playbackRate *= Math.max(1, start / 10 + 0.5);

    const controller = new AbortController();
    const time = Date.now();
    (function next() {
        requestAnimationFrame(() => {
            if (controller.signal.aborted) {
                return;
            }

            if (!el.seeking) {
                el.currentTime = Math.max(0, start - ((Date.now() - time) * playbackRate) / 1000);
            }

            // Stop at the earliest position the video can seek to (none if it isn't seekable)
            if (el.currentTime > (el.seekable.length ? el.seekable.start(0) : Infinity)) {
                next();
            }
        });
    })();

    return controller;
}
