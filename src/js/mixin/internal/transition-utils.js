// Helpers shared by the slideshow and slider transitioners and the slideshow animations
import { createEvent, trigger } from 'uikit-util';

export function triggerUpdate(el, type, data) {
    trigger(el, createEvent(type, false, false, data));
}

// Use Promise.withResolvers() once it becomes baseline
export function withResolvers() {
    let resolve;
    return { promise: new Promise((res) => (resolve = res)), resolve };
}

export function translate(value = 0, unit = '%') {
    return value ? `translate3d(${value + unit}, 0, 0)` : '';
}
