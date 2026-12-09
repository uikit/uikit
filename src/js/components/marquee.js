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
        velocity: Number,
        start: Number,
        reverse: Boolean,
        pause: Boolean,
        pauseVelocity: Number,
        draggable: Boolean,
    },

    data: {
        velocity: 25,
        start: 0,
        reverse: false,
        pause: false,
        pauseVelocity: 10,
        selList: '.uk-marquee-items',
        draggable: false,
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

    disconnected() {
        this.inView = false;
        this.resume();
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

    methods: {
        // Ends a drag or release in progress, its animations and timing may be outdated.
        // Only plays them then, `play()` overrides the `animation-play-state` of CSS animations.
        resume() {
            if (this.cancelDrag) {
                this.cancelDrag();
                this.cancelDrag = null;
                this.animations().forEach((animation) => animation.play());
            }
        },

        vertical() {
            return hasClass(this.$el, `${this.$options.id}-vertical`);
        },

        // Only the marquee animations, items may have animations or transitions of their own
        animations() {
            return this.items
                .flatMap((el) => el.getAnimations())
                .filter((animation) => animation.animationName === this.$options.id);
        },
    },

    events: [
        {
            name: [pointerEnter, pointerLeave],
            el: ({ $el }) => $el,
            self: true,
            filter: ({ pause }) => pause,
            handler(e) {
                for (const animation of this.animations()) {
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
                // Collect once, all marquee animations share the same duration
                const animations = this.animations();
                const duration = animations[0]?.effect.getComputedTiming().duration;

                if (!duration) {
                    return;
                }

                // Moves the paused animations by the passed time (ms)
                const seek = (time) => {
                    for (const animation of animations) {
                        // Wrap around and stay past the delay, which is positive for a negative `start`
                        animation.currentTime =
                            ((animation.currentTime + time) % duration) + 2 * duration;
                    }
                };

                const vertical = this.vertical();
                // Animation time (ms) per pixel moved in the animation direction
                const scale =
                    ((this.reverse ? -1 : 1) * (!vertical && isRtl ? -1 : 1) * 1000) /
                    this.velocity;

                const cancel = drag(e, this.list, {
                    threshold: this.threshold,
                    axes: [vertical ? 'y' : 'x'],
                    inertia: this.inertia,
                    // Ease back to the velocity of the animations (px/ms)
                    velocity: () => animations[0].playbackRate / scale,
                    // Pause only once the drag started, taps and page scrolls should not affect them
                    start: () => {
                        // The release of a previous drag is aborted by `drag`
                        this.cancelDrag = cancel;
                        animations.forEach((animation) => animation.pause());
                    },
                    move: (delta) => seek(delta * scale),
                    end: (started) => started && this.resume(),
                });
            },
        },
    ],

    update: {
        write() {
            this.resume();

            const prefix = this.$options.id;
            const items = this.items;
            const vertical = this.vertical();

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

            // Allow dragging in the scroll direction, while the page scrolls in the other one
            css(this.$el, 'touchAction', this.draggable ? touchAction(vertical ? 'y' : 'x') : '');

            css(items, 'offset', '');
        },

        events: ['resize'],
    },
};

function preloadNext({ items, reverse }) {
    const index = items.findIndex((item) => !item.inert);

    if (!~index) {
        return;
    }

    // Visible items form a contiguous run, so walking from any of them in scroll
    // direction reaches the next hidden item
    const direction = reverse ? 1 : -1;
    for (let offset = 1; offset < items.length; offset++) {
        const item = items[getIndex(index + direction * offset, items)];
        if (item.inert) {
            preloadMedia(item);
            break;
        }
    }
}
