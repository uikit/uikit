import { children, clamp, createAnimation, css, dimensions, includes, isRtl } from 'uikit-util';
import {
    followLatest,
    notifyTransition,
    translate,
    triggerUpdate,
} from '../../mixin/internal/transition-utils';
import { getElLeft, getItems, getLeft, getWidth } from './slider-geometry';

const transition = createAnimation();
const sign = isRtl ? -1 : 1;

export default function (prev, next, dir, { center, easing, list }) {
    const from = prev
        ? getLeft(prev, list, center)
        : getLeft(next, list, center) + dimensions(next).width * dir;
    const to = next ? getLeft(next, list, center) : from + dimensions(prev).width * dir * sign;
    const follow = followLatest();

    return {
        dir,

        show(duration, percent = 0, linear) {
            const timing = linear ? 'linear' : easing;

            // The transition starts from the inline transform at percent
            this.cancel();
            this.translate(percent);

            const { itemIn, itemOut } = getItems(list, prev, next, center);
            const options = notifyTransition(itemOut, itemIn, dir, percent, duration, timing);

            const transform = translate(-to * sign, 'px');
            return follow(transition.to(list, { transform }, options));
        },

        cancel() {
            transition.cancel(list);
        },

        reset() {
            css(list, 'transform', '');
        },

        translate(percent) {
            if (percent !== this.percent()) {
                const remaining = this.getDistance() * dir * sign * (1 - percent);
                const x = clamp(remaining - to, -getWidth(list), dimensions(list).width);
                css(list, 'transform', translate(x * sign, 'px'));
            }

            const { actives, itemIn, itemOut } = getItems(list, prev, next, center);

            percent = prev ? clamp(percent, -1, 1) : 0;

            const refLeft = getElLeft(prev || next, list);
            for (const slide of children(list)) {
                const isActive = includes(actives, slide);
                const isIn = slide === itemIn;
                const isOut = slide === itemOut;
                const translateIn =
                    isIn ||
                    (!isOut &&
                        (isActive || (dir * sign === -1) ^ (getElLeft(slide, list) > refLeft)));

                triggerUpdate(slide, `itemtranslate${translateIn ? 'in' : 'out'}`, {
                    dir,
                    percent: isOut ? 1 - percent : isIn ? percent : isActive ? 1 : 0,
                });
            }
        },

        percent() {
            const x = new DOMMatrix(css(list, 'transform')).m41 * sign;
            return Math.abs((x + from) / (to - from));
        },

        getDistance() {
            return Math.abs(to - from);
        },
    };
}
