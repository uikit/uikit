import {
    css,
    getEventPos,
    isTouch,
    noop,
    on,
    pointerCancel,
    pointerMove,
    pointerUp,
    selInput,
    toArray,
} from 'uikit-util';
import { createScope } from './scope';

const pointerOptions = { passive: false, capture: true };

// The abort function of the started drag or release per element
const active = new WeakMap();

// Tracks a drag of the primary pointer along `axes`, starting with the `pointerdown` event `e`.
// - `start()`: once the movement exceeds `threshold` on any axis. First aborts a previous drag
//   or release on `el`, without calling its `end`.
// - `move(...deltas)`: movement (px) per axis since the last call. After release, keeps being
//   called while the speed eases towards `velocity()` (px/ms) over `inertia` ms, until reached
//   or `move` returns `false`. A falsy `inertia` disables this.
// - `end(started)`: after the release, or right away on an `input` event or a scroll outside `el`.
// A mouse press on selectable text is ignored, unless `selectable` is `false`.
// Returns a function to abort without calling `end`, or nothing if the pointer is ignored.
export function drag(
    e,
    el,
    {
        threshold = 5,
        selectable = true,
        axes = ['x'],
        inertia = 325,
        velocity = () => 0,
        start,
        move,
        end,
    },
) {
    const { target, button, defaultPrevented, isPrimary, pointerId } = e;

    if (
        defaultPrevented ||
        button > 0 ||
        !isPrimary ||
        target.closest(selInput) ||
        (selectable && !isTouch(e) && hasSelectableText(target))
    ) {
        return;
    }

    // Not preventing `pointerdown`, it would prevent focus and `mousedown` listeners of the content
    css(el, 'userSelect', 'none');

    // Last pointer position
    let pos = getEventPos(e);
    let time = e.timeStamp;
    let speed = axes.map(() => 0);
    let started;
    let frame;

    const release = (prev = performance.now()) => {
        frame = requestAnimationFrame((now) => {
            const goal = velocity();
            // The frame time may be earlier than the one of the release
            const elapsed = Math.max(now - prev, 0);

            const ease = 1 - Math.exp(-elapsed / inertia);
            speed = speed.map((speed) => speed + (goal - speed) * ease);

            if (
                speed.every((speed) => Math.abs(goal - speed) < 0.001) ||
                move(...speed.map((speed) => speed * elapsed)) === false
            ) {
                finish();
            } else {
                release(now);
            }
        });
    };

    const scope = createScope().add(
        on(document, [pointerMove, pointerUp, pointerCancel], handlePointer, pointerOptions),
        // iOS ignores the `touch-action` of an element whose `transform` transitions,
        // e.g. the slider list, and would scroll the page instead
        on(
            document,
            'touchmove',
            (e) => started && e.cancelable && e.preventDefault(),
            pointerOptions,
        ),
        // Native dragging of images and links would cancel the pointer events
        on(el, 'dragstart', (e) => e.preventDefault()),
        on(
            document,
            ['input', 'scroll'],
            (e) => {
                // `el` may scroll by the drag itself
                if (e.target !== el) {
                    off();
                    finish();
                }
            },
            { passive: true, capture: true },
        ),
    );

    function off() {
        scope.dispose();
        css(el, 'userSelect', '');
    }

    function abort() {
        off();
        cancelAnimationFrame(frame);
        if (active.get(el) === abort) {
            active.delete(el);
        }
    }

    function finish() {
        if (active.get(el) === abort) {
            active.delete(el);
        }
        end?.(started);
    }

    function handlePointer(e) {
        if (e.pointerId !== pointerId) {
            return;
        }

        // A move without a pressed button means the `pointerup` got lost,
        // e.g. the pointer was released over an iframe or a context menu
        if (e.type === pointerMove && e.buttons) {
            const next = getEventPos(e);

            if (!started) {
                if (axes.every((axis) => Math.abs(next[axis] - pos[axis]) <= threshold)) {
                    return;
                }

                started = true;
                active.get(el)?.();
                active.set(el, abort);
                start?.();
            }

            // Include the movement within the threshold, the drag follows the pointer
            const delta = axes.map((axis) => next[axis] - pos[axis]);
            pos = next;
            // Weight by duration, events in quick succession would result in an excessive speed
            const elapsed = Math.max(e.timeStamp - time, 1);
            const ease = 1 - Math.exp(-elapsed / 10);
            speed = speed.map((speed, i) => speed + (delta[i] / elapsed - speed) * ease);
            time = e.timeStamp;
            move(...delta);

            return;
        }

        off();

        if (started) {
            // Prevent the click following the drag, then remove the listener
            setTimeout(on(el, 'click', (e) => e.preventDefault(), pointerOptions));
        }

        if (started && inertia) {
            // No inertia if the pointer rested before being released
            if (e.timeStamp - time >= 100) {
                speed = speed.map(() => 0);
            }

            release();
        } else {
            finish();
        }
    }

    return abort;
}

// The component `events` entry, a non-passive `touchmove` listener,
// iOS workaround for a drag stopping if swiping fast
// https://bugs.webkit.org/show_bug.cgi?id=184251
// Registered on the root, iOS ignores it on an element whose `transform` transitions,
// e.g. the slider list.
export function touchMoveEvent(filter) {
    return {
        name: 'touchmove',
        passive: false,
        filter,
        handler: noop,
    };
}

// The `touch-action` for a touch drag along the passed axis,
// the page still pans along the other one
export function touchAction(axis = 'x') {
    return `pan-${axis === 'x' ? 'y' : 'x'} pinch-zoom`;
}

function hasSelectableText(el) {
    return (
        css(el, 'userSelect') !== 'none' &&
        toArray(el.childNodes).some((el) => el.nodeType === 3 && el.textContent.trim())
    );
}
