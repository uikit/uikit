import { isVisible, parent, query, scrollRange } from 'uikit-util';
import { viewport } from '../api/events';
import { resize, scrollRangeResize } from '../api/observables';
import Parallax, { resetCss, toEasing } from '../mixin/parallax';
import ScrollTimeline, { animateOnScroll, hasScrollTimeline } from '../mixin/scroll-timeline';
import { ease } from '../util/ease';

export default {
    mixins: [Parallax, ScrollTimeline],

    props: {
        target: [String, false],
        viewport: [Number, 1], // Deprecated
        easing: [Number, 1],
        start: [String, 0],
        end: [String, 0],
    },

    computed: {
        target: ({ target }, $el) => getOffsetElement((target && query(target, $el)) || $el),

        end: ({ end, viewport }) =>
            end || ((viewport = (1 - viewport) * 100) && `${viewport}vh+${viewport}%`),
    },

    observe: [resize(), scrollRangeResize({ target: ({ target }) => target })],

    events: [viewport()],

    update: {
        read() {
            // Show the content without parallax effect
            if (!hasScrollTimeline || !isVisible(this.$el)) {
                return false;
            }

            if (!this.matchMedia) {
                return;
            }

            const range = scrollRange(this.target, this.start, this.end);

            return {
                range,
                style: this.getCss(ease(range.percent, this.easing), false),
                keyframes: this.keyframes,
                easing: toEasing(this.easing),
            };
        },

        write(data) {
            if (this.matchMedia) {
                animateOnScroll(this, [[this.$el, data]]);
            } else {
                animateOnScroll(this);
                resetCss(this);
            }
        },

        events: ['resize', 'scrollRange'],
    },
};

// SVG elements do not inherit from HTMLElement
function getOffsetElement(el) {
    return el ? ('offsetTop' in el ? el : getOffsetElement(parent(el))) : document.documentElement;
}
