import { css, inBrowser, isEqual, resetProps } from 'uikit-util';

export const hasScrollTimeline = inBrowser && 'ScrollTimeline' in window;

export default {
    disconnected() {
        this.animateOnScroll();
    },

    methods: {
        // Entries of `[element, { range, keyframes, style, easing }]`, cancels animations of omitted elements
        animateOnScroll(entries = []) {
            const prev = this.animations;
            this.animations = new Map();

            for (const [el, options] of entries) {
                const state = updateAnimation(el, prev?.get(el), options);
                if (state) {
                    this.animations.set(el, state);
                }
                prev?.delete(el);
            }

            prev?.forEach(({ cancel }) => cancel());
        },

        // Runs `fn` with the element's animation detached, e.g. to read its computed styles
        withoutAnimation(el, fn) {
            const effect = this.animations?.get(el)?.animation.effect;
            if (!effect) {
                return fn();
            }

            const { target } = effect;
            effect.target = null;
            try {
                return fn();
            } finally {
                effect.target = target;
            }
        },
    },
};

function updateAnimation(el, prev, { range, keyframes, style, easing = 'linear' }) {
    const timeline = keyframes && range.start < range.end && getTimeline(range.scrollElement);
    const rangeStart = timeline && `${range.start}px`;
    const rangeEnd = timeline && `${range.end}px`;

    let { animation, cancel } = prev || {};
    if (timeline && animation?.timeline === timeline) {
        if (!sameKeyframes(prev.keyframes, keyframes)) {
            animation.effect.setKeyframes(keyframes);
        }
        if (prev.easing !== easing) {
            animation.effect.updateTiming({ easing });
        }
        if (prev.rangeStart !== rangeStart || prev.rangeEnd !== rangeEnd) {
            animation.rangeStart = rangeStart;
            animation.rangeEnd = rangeEnd;
        }
    } else {
        cancel?.();
        css(el, style);
        if (!timeline) {
            return;
        }

        animation = el.animate(keyframes, { timeline, fill: 'both', easing, rangeStart, rangeEnd });
        // Reset synchronously on cancellation, before a replacement applies its styles.
        const reset = () => {
            if (style) {
                resetProps(el, style);
                style = null;
            }
        };
        animation.ready.then(reset, reset);
        cancel = () => {
            animation.cancel();
            reset();
        };
    }

    return { animation, cancel, keyframes, easing, rangeStart, rangeEnd };
}

function sameKeyframes(a, b) {
    return a === b || (a.length === b.length && a.every((frame, i) => isEqual(frame, b[i])));
}

// Share one timeline per scroll container
const timelines = new WeakMap();
function getTimeline(source) {
    if (!timelines.has(source)) {
        timelines.set(source, new ScrollTimeline({ source }));
    }
    return timelines.get(source);
}
