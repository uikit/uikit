import { css, endsWith, noop, Transition } from 'uikit-util';
import Parallax from '../mixin/parallax';

export default {
    mixins: [Parallax],

    beforeConnect() {
        this.item = this.$el.closest(`.${this.$options.id.replace('parallax', 'items')} > *`);
    },

    disconnected() {
        this.item = null;
    },

    events: [
        {
            name: 'itemin itemout',

            self: true,

            el: ({ item }) => item,

            handler({ type, detail: { percent, duration, timing, dir } }) {
                if (!this.matchMedia) {
                    return;
                }

                const propsFrom = this.getCss(getCurrentPercent(type, dir, percent));
                const propsTo = this.getCss(isIn(type) ? 0.5 : dir > 0 ? 1 : 0);
                css(this.$el, propsFrom);
                Transition.start(this.$el, propsTo, duration, timing).catch(noop);
            },
        },

        {
            name: 'transitioncanceled transitionend',

            self: true,

            el: ({ item }) => item,

            handler() {
                Transition.cancel(this.$el);
            },
        },

        {
            name: 'itemtranslatein itemtranslateout',

            self: true,

            el: ({ item }) => item,

            handler({ type, detail: { percent, dir } }) {
                if (!this.matchMedia) {
                    this.reset();
                    return;
                }

                css(this.$el, this.getCss(getCurrentPercent(type, dir, percent)));
            },
        },
    ],
};

function isIn(type) {
    return endsWith(type, 'in');
}

function getCurrentPercent(type, dir, percent) {
    percent /= 2;

    return isIn(type) ^ (dir < 0) ? percent : 1 - percent;
}
