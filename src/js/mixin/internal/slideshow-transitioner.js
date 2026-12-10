import { createAnimation, css, resetProps } from 'uikit-util';
import { followLatest, notifyTransition, triggerUpdate } from './transition-utils';

const transition = createAnimation();

export default function Transitioner(prev, next, dir, { animation, easing }) {
    const { percent, translate } = animation;
    const to = frames(1);
    const follow = followLatest();

    // Empty transforms reset inline styles during dragging but are invalid in keyframes.
    function frames(progress) {
        return translate(progress, dir).map((frame) =>
            frame.transform === '' ? { ...frame, transform: 'none' } : frame,
        );
    }

    function triggerTranslate(percent) {
        triggerUpdate(next, 'itemtranslatein', { percent, dir });
        triggerUpdate(prev, 'itemtranslateout', { percent: 1 - percent, dir });
    }

    return {
        dir,

        show(duration, percent = 0, linear) {
            const timing = linear ? 'linear' : easing;

            // Keyframes start from percent, leaving no inline styles behind
            this.reset();
            triggerTranslate(percent);
            const options = notifyTransition(prev, next, dir, percent, duration, timing);

            const from = frames(percent);
            return follow(
                Promise.all([
                    transition.play(next, [from[1], to[1]], options),
                    transition.play(prev, [from[0], to[0]], options),
                ]).then((results) => results.every(Boolean)),
            );
        },

        cancel() {
            transition.cancel([next, prev]);
        },

        reset() {
            resetProps([next, prev], to[0]);
        },

        translate(percent) {
            this.reset();
            const props = translate(percent, dir);
            css(next, props[1]);
            css(prev, props[0]);
            triggerTranslate(percent);
        },

        percent() {
            // The first Lightbox slide only has an incoming animation.
            return prev ? percent(prev, next, dir) : 1 - percent(next, next, dir);
        },

        getDistance() {
            return prev?.offsetWidth;
        },
    };
}
