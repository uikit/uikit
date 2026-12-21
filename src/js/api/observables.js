import {
    $$,
    isFunction,
    isTag,
    observeIntersection,
    observeMutation,
    observeResize,
    observeViewportResize,
    removeAttr,
    scrollParents,
    toNodes,
} from 'uikit-util';
import { createScope } from '../mixin/internal/scope';
import { callUpdate } from './update';

export function resize(options) {
    // Also needed for targets added later, `observeResize()` defaults to it only initially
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

// Observes what affects the scroll range: the element, its scroll containers and the viewport
export function scrollRangeResize({ target = ({ $el }) => $el, ...options } = {}) {
    return observe(
        (targets, handler, options) => {
            const observer = observeResize(targets, handler, options);
            const viewportObserver = observeViewportResize(handler);
            return {
                // Targets may change, e.g. if the element is moved
                observe: (target, options) => observer.observe(target, options),
                unobserve: (target) => observer.unobserve(target),
                disconnect: createScope().add(observer, viewportObserver).dispose,
            };
        },
        {
            target(instance) {
                const targets = toNodes(target(instance));
                return [
                    ...targets,
                    // Include containers not yet scrollable, their content may grow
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

function observe(observe, options, emit) {
    return {
        observe,
        handler() {
            callUpdate(this, emit);
        },
        ...options,
    };
}
