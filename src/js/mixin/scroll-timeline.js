import { css, inBrowser, noop, resetProps } from 'uikit-util';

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
                const animation = updateAnimation(el, prev?.get(el), options);
                if (animation) {
                    this.animations.set(el, animation);
                }
            }

            for (const [el, animation] of prev || []) {
                if (!this.animations.has(el)) {
                    animation.cancel();
                }
            }
        },

        // Runs `fn` with the element's animation detached, e.g. to read its computed styles
        withoutAnimation(el, fn) {
            const effect = this.animations?.get(el)?.effect;
            if (!effect) {
                return fn();
            }

            effect.target = null;
            try {
                return fn();
            } finally {
                effect.target = el;
            }
        },
    },
};

function updateAnimation(element, animation, { range, keyframes, style, easing = 'linear' }) {
    if (!keyframes || !(range.start < range.end)) {
        animation?.cancel();
        css(element, style);
        return null;
    }

    // Keyframes run between the start and end scroll positions, `fill` keeps the states outside
    const timeline = getTimeline(range.scrollElement);
    const rangeStart = `${range.start}px`;
    const rangeEnd = `${range.end}px`;

    const effect = JSON.stringify([keyframes, easing]);

    // Update in place, a new animation would not apply its styles while pending
    if (animation?.timeline === timeline) {
        // Only changes are applied, updates are also caused by unrelated resizes
        const prev = applied.get(animation);
        if (prev.effect !== effect) {
            animation.effect.setKeyframes(keyframes);
            animation.effect.updateTiming({ easing });
        }
        if (prev.rangeStart !== rangeStart || prev.rangeEnd !== rangeEnd) {
            Object.assign(animation, { rangeStart, rangeEnd });
        }
        applied.set(animation, { effect, rangeStart, rangeEnd });
        return animation;
    }

    animation?.cancel();

    // Show the current state while the new animation is pending, remove it once the animation applies
    css(element, style);
    animation = element.animate(keyframes, {
        timeline,
        fill: 'both',
        easing,
        rangeStart,
        rangeEnd,
    });
    animation.ready.then(() => resetProps(element, style), noop);
    applied.set(animation, { effect, rangeStart, rangeEnd });

    return animation;
}

const applied = new WeakMap();

// Share one timeline per scroll container
const timelines = new WeakMap();
function getTimeline(source) {
    if (!timelines.has(source)) {
        timelines.set(source, new ScrollTimeline({ source }));
    }
    return timelines.get(source);
}
