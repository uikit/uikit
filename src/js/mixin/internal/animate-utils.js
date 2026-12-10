// Helpers shared by the fade and slide animations
import { createAnimation } from 'uikit-util';
import { getComponents } from '../../api/component';
import { callUpdate } from '../../api/update';

const calls = new WeakMap();

export function animating(target) {
    return calls.has(target);
}

// Keep the group's final frames until every item settles or another layout takes over.
export function begin(target) {
    calls.get(target)?.();
    const animation = createAnimation();
    const finished = [];
    const restore = [];
    const reset = () => restore.splice(0).forEach((fn) => fn());
    const current = () => calls.get(target) === reset;
    calls.set(target, reset);
    return {
        current,
        finished,
        restore,
        reset,
        play(el, frames, options) {
            finished.push(animation.play(el, frames, { ...options, hold: true }));
            restore.push(() => animation.cancel(el));
        },
        end() {
            if (current()) {
                reset();
                calls.delete(target);
            }
        },
    };
}

// Update components like Grid right away, they notice changed children only next frame
export async function updateComponents(element) {
    for (const component of Object.values(getComponents(element))) {
        callUpdate(component, 'resize');
    }

    // Updates are flushed in a microtask queued before this one
    await Promise.resolve();
}
