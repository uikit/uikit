export function playReverse(el, playbackRate) {
    if (!playbackRate) {
        return;
    }

    const start = el.currentTime;

    playbackRate *= Math.max(1, start / 10 + 0.5);

    const time = Date.now();
    let frame;
    (function next() {
        frame = requestAnimationFrame(() => {
            if (!el.seeking) {
                el.currentTime = Math.max(0, start - ((Date.now() - time) * playbackRate) / 1000);
            }

            // Stop at the earliest seekable position, or right away if there is none
            if (el.currentTime > (el.seekable.length ? el.seekable.start(0) : Infinity)) {
                next();
            }
        });
    })();

    return () => cancelAnimationFrame(frame);
}
