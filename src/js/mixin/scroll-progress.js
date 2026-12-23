import { query, scrolledOver } from 'uikit-util';
import { scroll } from '../api/events';
import { scrollRangeResize } from '../api/observables';
import { ease } from '../util/ease';

// Scroll progress for effects which cannot run on a scroll timeline
export default {
    props: {
        parallaxTarget: [Boolean, false],
        parallaxStart: [String, 0],
        parallaxEnd: [String, 0],
        parallaxEasing: [Number, 0],
    },

    data: {
        parallax: false,
    },

    observe: [
        scrollRangeResize({
            target: ({ parallaxTarget }) => parallaxTarget,
            filter: ({ parallax }) => parallax,
        }),
    ],

    events: [scroll({ filter: ({ parallax }) => parallax })],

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
