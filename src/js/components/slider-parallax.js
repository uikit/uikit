import { createAnimation, css, endsWith, startsWith } from 'uikit-util';
import Parallax, { resetCss } from '../mixin/parallax';

const parallaxTransition = createAnimation();

export default {
    mixins: [Parallax],

    beforeConnect() {
        this.item = this.$el.closest(`.${this.$options.id.replace('parallax', 'items')} > *`);
    },

    disconnected() {
        parallaxTransition.cancel(this.$el);
        this.item = null;
    },

    events: [
        {
            name: 'itemin itemout itemtranslatein itemtranslateout',

            self: true,

            el: ({ item }) => item,

            handler({ type, detail: { percent, duration, timing, dir } }) {
                const translating = startsWith(type, 'itemtranslate');
                if (translating) {
                    parallaxTransition.cancel(this.$el);
                }
                if (!this.matchMedia) {
                    if (translating) {
                        resetCss(this);
                    }
                    return;
                }

                const entering = endsWith(type, 'in');
                const backwards = dir < 0;
                const from = entering !== backwards ? percent / 2 : 1 - percent / 2;
                if (translating) {
                    css(this.$el, this.getCss(from));
                    return;
                }

                const to = entering ? 0.5 : dir > 0 ? 1 : 0;
                const stops = this.keyframes
                    .map((frame) => ({ ...frame, offset: (frame.offset - from) / (to - from) }))
                    .filter(({ offset }) => offset > 0 && offset < 1)
                    .sort((a, b) => a.offset - b.offset);
                const frames = [this.getCss(from), ...stops, this.getCss(to)];
                css(this.$el, this.getCss(to));
                parallaxTransition.play(this.$el, frames, { duration, easing: timing });
            },
        },
    ],
};
