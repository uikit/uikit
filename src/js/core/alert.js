import { css, toFloat } from 'uikit-util';
import Class from '../mixin/class';
import { maybeDefaultPreventClick } from '../mixin/event';
import Togglable, { toggleMotion } from '../mixin/togglable';

export default {
    mixins: [Class, Togglable],

    args: 'animation',

    props: {
        close: String,
    },

    data: {
        animation: [true],
        selClose: '.uk-alert-close',
        duration: 150,
    },

    events: {
        name: 'click',

        delegate: ({ selClose }) => selClose,

        handler(e) {
            maybeDefaultPreventClick(e);
            this.close();
        },
    },

    methods: {
        async close() {
            const closed = await this.toggleElement(
                this.$el,
                false,
                this.animation[0] === true || this.animation[0] === 1 ? animate : true,
            );
            if (closed) {
                this.$destroy(true);
            }
        },
    },
};

function animate(el, show, { duration, transition, velocity }) {
    const to = { height: 0, marginBlock: 0, paddingBlock: 0, borderBlockWidth: 0, opacity: 0 };
    const from = css(el, Object.keys(to));
    return toggleMotion.play(el, [from, to], {
        duration: velocity * toFloat(from.height) + duration,
        easing: transition,
    });
}
