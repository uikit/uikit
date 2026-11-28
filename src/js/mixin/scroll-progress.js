import { query, scrolledOver } from 'uikit-util';
import { scroll, scrollRangeResize } from '../api/observables';
import { ease } from './parallax';

// Scroll progress computed on scroll, for effects which cannot run on a scroll timeline
export default {
    props: {
        parallaxTarget: Boolean,
        parallaxStart: String,
        parallaxEnd: String,
        parallaxEasing: Number,
    },

    data: {
        parallax: false,
        parallaxTarget: false,
        parallaxStart: 0,
        parallaxEnd: 0,
        parallaxEasing: 0,
    },

    observe: [
        scrollRangeResize({
            target: ({ parallaxTarget }) => parallaxTarget,
            filter: ({ parallax }) => parallax,
        }),
        scroll({ filter: ({ parallax }) => parallax }),
    ],

    computed: {
        parallaxTargetFallback: ($props, $el) => $el,

        parallaxTarget({ parallaxTarget }, $el) {
            return (parallaxTarget && query(parallaxTarget, $el)) || this.parallaxTargetFallback;
        },
    },

    update: {
        read() {
            const target = this.parallax && this.parallaxTarget;

            if (!target) {
                return;
            }

            return {
                percent: ease(
                    scrolledOver(target, this.parallaxStart, this.parallaxEnd),
                    this.parallaxEasing,
                ),
            };
        },

        events: ['scroll', 'resize', 'scrollRange'],
    },
};
