import {
    $,
    children,
    css,
    dimensions,
    getIndex,
    hasClass,
    isRtl,
    pointerDown,
    pointerEnter,
    pointerLeave,
} from 'uikit-util';
import { intersection, preloadMedia, resize } from '../api/observables';
import Class from '../mixin/class';
import { drag, touchAction, touchMoveEvent } from '../mixin/internal/drag';

export default {
    mixins: [Class],

    props: {
        velocity: [Number, 25],
        start: [Number, 0],
        reverse: [Boolean, false],
        pause: [Boolean, false],
        pauseVelocity: [Number, 10],
        draggable: [Boolean, false],
    },

    data: {
        selList: '.uk-marquee-items',
        threshold: 10,
        inertia: 325,
    },

    computed: {
        list: ({ selList }, $el) => $(selList, $el),
        items() {
            return children(this.list);
        },
    },

    watch: {
        items() {
            this.$emit();
        },
    },

    connected() {
        this.$scope.add(() => {
            this.inView = false;
            resume(this);
        });
    },

    observe: [
        resize({
            target: ({ $el, items }) => [$el, ...items],
        }),
        intersection({
            handler([{ isIntersecting }]) {
                this.inView = isIntersecting;
                isIntersecting && preloadNext(this);
            },
            args: { intersecting: false },
        }),
        intersection({
            handler(entries) {
                for (const entry of entries) {
                    entry.target.inert = !entry.isIntersecting;
                }

                if (this.inView && entries.some(({ isIntersecting }) => isIntersecting)) {
                    preloadNext(this);
                }
            },
            target: ({ items }) => items,
            args: { intersecting: false },
            options: ({ $el }) => ({ root: $el }),
        }),
    ],

    events: [
        {
            name: [pointerEnter, pointerLeave],
            el: ({ $el }) => $el,
            self: true,
            filter: ({ pause }) => pause,
            handler(e) {
                for (const animation of getAnimations(this)) {
                    animation.playbackRate =
                        e.type === pointerEnter ? this.pauseVelocity / this.velocity : 1;
                }
            },
        },
        touchMoveEvent(({ draggable }) => draggable),
        {
            name: pointerDown,
            filter: ({ draggable }) => draggable,
            handler(e) {
                // All marquee animations share the same duration
                const animations = getAnimations(this);
                const duration = animations[0]?.effect.getComputedTiming().duration;

                if (!duration) {
                    return;
                }

                // Moves the animations by `time` (ms)
                const seek = (time) => {
                    for (const animation of animations) {
                        // Wrap around, staying past the delay (positive for a negative `start`)
                        animation.currentTime =
                            ((animation.currentTime + time) % duration) + 2 * duration;
                    }
                };

                const vertical = isVertical(this);
                // Animation time (ms) per pixel moved in the animation direction
                const scale =
                    ((this.reverse ? -1 : 1) * (!vertical && isRtl ? -1 : 1) * 1000) /
                    this.velocity;

                const cancel = drag(e, this.list, {
                    threshold: this.threshold,
                    axes: [vertical ? 'y' : 'x'],
                    inertia: this.inertia,
                    scope: this.$scope,
                    // Ease back to the velocity of the animations (px/ms)
                    velocity: () => animations[0].playbackRate / scale,
                    // Pause only on an actual drag, not on taps and page scrolls
                    start: () => {
                        this.cancelDrag = cancel;
                        animations.forEach((animation) => animation.pause());
                    },
                    move: (delta) => seek(delta * scale),
                    // Also after a tap, which stops a release
                    end: () => resume(this),
                });
            },
        },
    ],

    update: {
        write() {
            resume(this);

            const prefix = this.$options.id;
            const items = this.items;
            const vertical = isVertical(this);

            css(items, 'offset', 'none');

            const rtl = !vertical && isRtl;
            const dir = vertical ? ['top', 'bottom'] : ['left', 'right'];
            if (rtl) {
                dir.reverse();
            }

            const listStart = dimensions(this.list)[dir[0]];
            const itemEnds = items.map((el) => dimensions(el)[dir[1]]);
            const listEnd = Math[rtl ? 'min' : 'max'](...itemEnds);

            for (const [index, el] of items.entries()) {
                const elEnd = itemEnds[index];
                const line1 = listEnd - elEnd;
                const line2 = elEnd - listStart;
                const path = vertical
                    ? `"M0 0 v${line1}M0 ${-line2} v${line2}"`
                    : `"M0 0 h${line1}M${-line2} 0 h${line2}"`;
                css(el, `--${prefix}-path`, path);
            }

            css(this.$el, {
                [`--${prefix}-duration`]: `${Math.abs(listStart - listEnd) / this.velocity}s`,
                [`--${prefix}-start`]: this.start,
                [`--${prefix}-direction`]: this.reverse ? 'reverse' : 'normal',
            });

            // Drag in the scroll direction, the page scrolls in the other one
            css(this.$el, 'touchAction', this.draggable ? touchAction(vertical ? 'y' : 'x') : '');

            css(items, 'offset', '');
        },

        events: ['resize'],
    },
};

// Ends a drag or release, its animations and timing may be outdated. Only calls `play()`
// then, as it overrides the `animation-play-state` of CSS animations.
function resume(cmp) {
    if (cmp.cancelDrag) {
        cmp.cancelDrag();
        cmp.cancelDrag = null;
        getAnimations(cmp).forEach((animation) => animation.play());
    }
}

function isVertical({ $el, $options }) {
    return hasClass($el, `${$options.id}-vertical`);
}

// Items may have other animations or transitions
function getAnimations({ items, $options }) {
    return items
        .flatMap((el) => el.getAnimations())
        .filter((animation) => animation.animationName === $options.id);
}

function preloadNext({ items, reverse }) {
    const index = items.findIndex((item) => !item.inert);

    if (!~index) {
        return;
    }

    // Visible items are contiguous, so walking from any of them reaches the next hidden item
    const direction = reverse ? 1 : -1;
    for (let offset = 1; offset < items.length; offset++) {
        const item = items[getIndex(index + direction * offset, items)];
        if (item.inert) {
            preloadMedia(item);
            break;
        }
    }
}
