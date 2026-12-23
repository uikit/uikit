import fade from './internal/animate-fade';
import slide from './internal/animate-slide';

export { animating } from './internal/animate-utils';

export default {
    props: {
        duration: [Number, 150],
        animation: [Boolean, 'slide'],
    },
};

export function animate({ animation, duration }, action, target, placeholder) {
    if (animation === 'fade' || animation === 'delayed-fade') {
        const stagger = animation === 'fade' ? 0 : 40;
        return fade(action, target, duration / 2, stagger, placeholder);
    }
    if (animation) {
        return slide(action, target, duration);
    }
    action();
    return Promise.resolve();
}
