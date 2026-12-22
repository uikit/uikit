import {
    getEventPos,
    hasOwn,
    inBrowser,
    isTouch,
    on,
    once,
    parent,
    pointerCancel,
    pointerDown,
    pointerUp,
    scrollParent,
    trigger,
} from 'uikit-util';
import { registerTargets } from './targets';
import { callUpdate } from './update';

export function initEvents(instance) {
    let index = 0;
    for (const event of instance.$options.events || []) {
        if (hasOwn(event, 'handler')) {
            registerEvent(instance, event, `_events${index++}`);
        } else {
            for (const key in event) {
                registerEvent(instance, { name: key, handler: event[key] }, `_events${index++}`);
            }
        }
    }
}

function registerEvent(instance, event, key) {
    const { name, el = instance.$el, handler, capture, passive, delegate, filter, self } = event;

    if (filter && !filter.call(instance, instance)) {
        return;
    }

    const selector = delegate?.call(instance, instance);
    const listener = handler.bind(instance);
    const listen = (targets) => on(targets, name, selector, listener, { passive, capture, self });

    let off = listen(
        registerTargets(instance, el, key, (targets) => {
            off();
            off = listen(targets);
        }),
    );

    instance._scope.add(() => off());
}

export function viewport(options) {
    return {
        name: 'resize',
        // Static, needs no tracking
        el: inBrowser && [window, window.visualViewport],
        handler() {
            callUpdate(this, 'resize');
        },
        ...options,
    };
}

// Listens to the scroll container of the single element `el` returns
export function scroll({ el = ({ $el }) => $el, ...options } = {}) {
    return {
        name: 'scroll',
        passive: true,
        el: (instance) => toScrollTarget(el(instance)),
        handler() {
            callUpdate(this, 'scroll');
        },
        ...options,
    };
}

// Handled `pointerdown` events, to trigger once for nested components
const swipes = new WeakSet();

export function swipe(options) {
    return {
        name: pointerDown,
        passive: true,
        handler(e) {
            if (!isTouch(e) || swipes.has(e)) {
                return;
            }

            swipes.add(e);

            const pos = getEventPos(e);
            const target = 'tagName' in e.target ? e.target : parent(e.target);
            once(document, `${pointerUp} ${pointerCancel} scroll`, (e) => {
                if (e.type !== pointerUp || !target) {
                    return;
                }

                const { x, y } = getEventPos(e);

                if ((x && Math.abs(pos.x - x) > 100) || (y && Math.abs(pos.y - y) > 100)) {
                    setTimeout(() => {
                        trigger(target, 'swipe');
                        trigger(target, `swipe${swipeDirection(pos.x, pos.y, x, y)}`);
                    });
                }
            });
        },
        ...options,
    };
}

function swipeDirection(x1, y1, x2, y2) {
    return Math.abs(x1 - x2) >= Math.abs(y1 - y2)
        ? x1 - x2 > 0
            ? 'Left'
            : 'Right'
        : y1 - y2 > 0
          ? 'Up'
          : 'Down';
}

function toScrollTarget(element) {
    if (!element) {
        return;
    }

    const { ownerDocument } = element;
    const parent = scrollParent(element, true);
    return parent === ownerDocument.scrollingElement ? ownerDocument : parent;
}

export const selfEvent = { self: true };

// Creates event descriptors from handlers keyed by event name, sharing the given options
export function defineEvents(options, handlers) {
    return Object.entries(handlers).map(([name, handler]) => ({ ...options, name, handler }));
}
