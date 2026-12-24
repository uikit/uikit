import { addClass, removeClass } from 'uikit-util';
import { resize } from '../api/observables.js';
import Animations from './internal/slideshow-animations';
import createTransitioner from './internal/slideshow-transitioner';
import Slider from './slider.js';

export default {
    mixins: [Slider],

    props: {
        animation: [String, 'slide'],
    },

    data: {
        clsActivated: 'uk-transition-active',
        Animations,
    },

    computed: {
        animation({ animation, Animations }) {
            return { ...(Animations[animation] || Animations.slide), name: animation };
        },
    },

    observe: resize(),

    methods: {
        _createTransitioner(prev, next, dir, options) {
            return createTransitioner(prev, next, dir, { ...options, animation: this.animation });
        },
    },

    events: {
        itemshow({ target }) {
            addClass(target, this.clsActive);
        },

        itemshown({ target }) {
            addClass(target, this.clsActivated);
        },

        itemhidden({ target }) {
            removeClass(target, this.clsActive, this.clsActivated);
        },
    },
};
