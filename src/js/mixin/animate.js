import fade from './internal/animate-fade';
import slide from './internal/animate-slide';

export { animating } from './internal/animate-utils';

export default {
    props: {
        duration: Number,
        animation: Boolean,
    },

    data: {
        duration: 150,
        animation: 'slide',
    },

    methods: {
        animate(action, target = this.$el, placeholder) {
            const { animation, duration } = this;
            if (animation === 'fade' || animation === 'delayed-fade') {
                const stagger = animation === 'fade' ? 0 : 40;
                return fade(action, target, duration / 2, stagger, placeholder);
            }
            if (animation) {
                return slide(action, target, duration);
            }
            action();
            return Promise.resolve();
        },
    },
};
