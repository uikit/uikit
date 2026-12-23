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
import { createScope } from '../../util/scope';

const pointerOptions = { passive: false, capture: true };

// Abort function of the started drag or release per element
const active = new WeakMap();

// Tracks a drag of the primary pointer along `axes`, from the `pointerdown` event `e`.
// - `start()`: movement exceeds `threshold`. A previous drag or release on `el` is aborted first.
// - `move(...deltas)`: movement (px) per axis since the last call. After release, continues
//   while the speed eases to `velocity()` (px/ms) over `inertia` ms (if set), or until `move`
//   returns `false`.
// - `end(started)`: after the release, or on an `input` event or a scroll outside `el`.
// Ignores mouse presses on selectable text, unless `selectable` is `false`.
// Returns a function to abort without calling `end`, or nothing if the pointer is ignored.
// Requires a `scope`, usually the `$scope` of the component instance. Disposing it aborts too.
export function drag(
    e,
    el,
    {
        threshold = 5,
        selectable = true,
        axes = ['x'],
        inertia = 325,
        velocity = () => 0,
        scope,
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

    // Preventing `pointerdown` would also prevent focus and `mousedown` listeners
    css(el, 'userSelect', 'none');

    let pos = getEventPos(e);
    let time = e.timeStamp;
    let speed = axes.map(() => 0);
    let started;
    let frame;

    const release = (prev = performance.now()) => {
        frame = requestAnimationFrame((now) => {
            const goal = velocity();
            // The frame time may precede the release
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

    const tracking = createScope().add(
        () => css(el, 'userSelect', ''),
        on(document, [pointerMove, pointerUp, pointerCancel], handlePointer, pointerOptions),
        // iOS ignores the `touch-action` of an element whose `transform` transitions,
        // e.g. the slider list, and would scroll the page
        on(
            document,
            'touchmove',
            (e) => started && e.cancelable && e.preventDefault(),
            pointerOptions,
        ),
        // Native dragging of images and links cancels the pointer events
        on(el, 'dragstart', (e) => e.preventDefault()),
        on(
            document,
            ['input', 'scroll'],
            (e) => {
                // `el` may scroll by the drag itself
                if (e.target !== el) {
                    tracking.dispose();
                    finish();
                }
            },
            { passive: true, capture: true },
        ),
    );

    scope.add(abort);

    function abort() {
        tracking.dispose();
        cancelAnimationFrame(frame);
        unregister();
    }

    function finish() {
        unregister();
        end?.(started);
    }

    function unregister() {
        scope.delete(abort);
        if (active.get(el) === abort) {
            active.delete(el);
        }
    }

    function handlePointer(e) {
        if (e.pointerId !== pointerId) {
            return;
        }

        // A move without a pressed button means the `pointerup` got lost, e.g. over an iframe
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

            // Include the movement within the threshold
            const delta = axes.map((axis) => next[axis] - pos[axis]);
            pos = next;
            // Weight by duration, as events in quick succession would yield an excessive speed
            const elapsed = Math.max(e.timeStamp - time, 1);
            const ease = 1 - Math.exp(-elapsed / 10);
            speed = speed.map((speed, i) => speed + (delta[i] / elapsed - speed) * ease);
            time = e.timeStamp;
            move(...delta);

            return;
        }

        tracking.dispose();

        if (started) {
            preventClick(el);
        }

        if (started && inertia) {
            // No inertia if the pointer rested before the release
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

// Non-passive `touchmove` listener, keeps iOS from stopping a drag on fast swipes
// https://bugs.webkit.org/show_bug.cgi?id=184251
// On the root, as iOS ignores it on elements whose `transform` transitions, e.g. the slider list
export function touchMoveEvent(filter) {
    return {
        name: 'touchmove',
        passive: false,
        filter,
        handler: noop,
    };
}

// `touch-action` for dragging along `axis`, the page pans along the other one
export function touchAction(axis = 'x') {
    return `pan-${axis === 'x' ? 'y' : 'x'} pinch-zoom`;
}

function hasSelectableText(el) {
    return (
        css(el, 'userSelect') !== 'none' &&
        toArray(el.childNodes).some((el) => el.nodeType === 3 && el.textContent.trim())
    );
}

// Prevents only the click following a pointer release
export function preventClick(el) {
    setTimeout(on(el, 'click', (e) => e.preventDefault(), pointerOptions));
}
