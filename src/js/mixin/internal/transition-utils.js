// Helpers shared by the slideshow and slider transitioners and the slideshow animations
import { clamp, createEvent, trigger } from 'uikit-util';

export function triggerUpdate(el, type, data) {
    trigger(el, createEvent(type, false, false, data));
}

// Triggers itemin and itemout, and returns the remaining animation options
export function notifyTransition(itemOut, itemIn, dir, percent, duration, timing) {
    duration -= Math.round(duration * clamp(percent, -1, 1));
    // No item leaves when returning from a drag past the first or last slide
    if (!itemOut) {
        percent = clamp(percent, 0, 1);
    }
    triggerUpdate(itemIn, 'itemin', { percent, duration, timing, dir });
    triggerUpdate(itemOut, 'itemout', { percent: 1 - percent, duration, timing, dir });
    return { duration, easing: timing };
}

// Settles each run with the latest one, so awaiting a transition also awaits its speed-up
export function followLatest() {
    let latest;
    return (run) => {
        const settled = run.then((completed) => (settled === latest ? completed : latest));
        return (latest = settled);
    };
}

export function translate(value = 0, unit = '%') {
    return value ? `translate3d(${value + unit}, 0, 0)` : '';
}
