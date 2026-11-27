import { isVisible, parent, query, scrollRange } from 'uikit-util';
import { resize, scrollRangeResize, viewport } from '../api/observables';
import Parallax, { ease, toEasing } from '../mixin/parallax';
import ScrollTimeline, { hasScrollTimeline } from '../mixin/scroll-timeline';

export default {
    mixins: [Parallax, ScrollTimeline],

    props: {
        target: String,
        viewport: Number, // Deprecated
        easing: Number,
        start: String,
        end: String,
    },

    data: {
        target: false,
        viewport: 1,
        easing: 1,
        start: 0,
        end: 0,
    },

    computed: {
        target: ({ target }, $el) => getOffsetElement((target && query(target, $el)) || $el),

        end: ({ end, viewport }) =>
            end || ((viewport = (1 - viewport) * 100) && `${viewport}vh+${viewport}%`),
    },

    observe: [viewport(), resize(), scrollRangeResize({ target: ({ target }) => target })],

    update: {
        read() {
            // Without scroll timelines, the content is shown without parallax effect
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
                this.animateOnScroll([[this.$el, data]]);
            } else {
                this.animateOnScroll();
                this.reset();
            }
        },

        events: ['resize', 'scrollRange'],
    },
};

// SVG elements do not inherit from HTMLElement
function getOffsetElement(el) {
    return el ? ('offsetTop' in el ? el : getOffsetElement(parent(el))) : document.documentElement;
}
