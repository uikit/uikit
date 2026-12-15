import { css, toFloat, Transition } from 'uikit-util';
import Class from '../mixin/class';
import { maybeDefaultPreventClick } from '../mixin/event';
import Togglable from '../mixin/togglable';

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
            await this.toggleElement(
                this.$el,
                false,
                this.animation[0] === true || this.animation[0] === 1 ? animate : true,
            );
            this.$destroy(true);
        },
    },
};

function animate(el, show, { duration, transition, velocity }) {
    const height = toFloat(css(el, 'height'));
    css(el, 'height', height);
    return Transition.start(
        el,
        {
            height: 0,
            marginBlock: 0,
            paddingBlock: 0,
            borderBlockWidth: 0,
            opacity: 0,
        },
        velocity * height + duration,
        transition,
    );
}
