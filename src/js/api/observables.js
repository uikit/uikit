import {
    $$,
    getEventPos,
    isFunction,
    isTag,
    isTouch,
    noop,
    observeIntersection,
    observeMutation,
    observeResize,
    observeViewportResize,
    on,
    once,
    parent,
    pointerCancel,
    pointerDown,
    pointerUp,
    removeAttr,
    scrollParent,
    scrollParents,
    toNodes,
    trigger,
} from 'uikit-util';
import { callUpdate } from './update';

export function resize(options) {
    // Also passed when the targets are updated, `observeResize()` only defaults to it initially
    return observe(observeResize, { options: { box: 'border-box' }, ...options }, 'resize');
}

export function intersection(options) {
    return observe(observeIntersection, options);
}

export function mutation(options) {
    return observe(observeMutation, options);
}

export function lazyload(options = {}) {
    return intersection({
        handler: function (entries, observer) {
            const { targets = this.$el, preload, media = false } = options;
            for (const el of toNodes(isFunction(targets) ? targets(this) : targets)) {
                preloadMedia(el, preload, media);
            }

            for (const { isIntersecting, target } of entries) {
                isIntersecting && observer.unobserve(target);
            }
        },
        ...options,
    });
}

export function preloadMedia(el, preload = 4, videos = true) {
    const selector = `[loading="lazy"]${videos ? ',video[preload="none"]' : ''}`;
    for (const node of $$(selector, el).slice(0, preload)) {
        if (isTag(node, 'video')) {
            node.preload = 'metadata';
        } else {
            removeAttr(node, 'loading');
        }
    }
}

export function viewport(options) {
    return observe((target, handler) => observeViewportResize(handler), options, 'resize');
}

// Size changes of the scrolled over element, its scroll containers or the viewport, which change its scroll range
export function scrollRangeResize({ target = ({ $el }) => $el, ...options } = {}) {
    return observe(
        (targets, handler, options) => {
            const observer = observeResize(targets, handler, options);
            const viewportObserver = observeViewportResize(handler);
            return {
                // Targets are updated with the computed values, e.g. if the element is moved
                observe: (target, options) => observer.observe(target, options),
                unobserve: (target) => observer.unobserve(target),
                disconnect() {
                    observer.disconnect();
                    viewportObserver.disconnect();
                },
            };
        },
        {
            target(instance) {
                const targets = toNodes(target(instance));
                return [
                    ...targets,
                    // Not yet scrollable containers too, their content may grow
                    ...targets.flatMap((el) => scrollParents(el)),
                    document.body,
                ];
            },
            options: { box: 'border-box' },
            ...options,
        },
        'scrollRange',
    );
}

export function scroll(options) {
    return observe(
        (target, handler) => ({
            disconnect: on(toScrollTargets(target), 'scroll', handler, { passive: true }),
        }),
        options,
        'scroll',
    );
}

export function swipe(options) {
    return {
        observe(target, handler) {
            return {
                observe: noop,
                unobserve: noop,
                disconnect: on(target, pointerDown, handler, { passive: true }),
            };
        },
        handler(e) {
            if (!isTouch(e)) {
                return;
            }

            // Handle Swipe Gesture
            const pos = getEventPos(e);
            const target = 'tagName' in e.target ? e.target : parent(e.target);
            once(document, `${pointerUp} ${pointerCancel} scroll`, (e) => {
                if (e.type !== pointerUp || !target) {
                    return;
                }

                const { x, y } = getEventPos(e);

                // swipe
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

function observe(observe, options, emit) {
    return {
        observe,
        handler() {
            callUpdate(this, emit);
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

function toScrollTargets(elements) {
    return toNodes(elements).map((node) => {
        const { ownerDocument } = node;
        const parent = scrollParent(node, true);
        return parent === ownerDocument.scrollingElement ? ownerDocument : parent;
    });
}
