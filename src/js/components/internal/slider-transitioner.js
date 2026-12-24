import { clamp, createAnimation, css, includes, isRtl } from 'uikit-util';
import {
    followLatest,
    notifyTransition,
    translate,
    triggerUpdate,
} from '../../mixin/internal/transition-utils';
import { getItems, getLeft } from './slider-geometry';

const transition = createAnimation();
const sign = isRtl ? -1 : 1;

export default function createTransitioner(prev, next, dir, { center, easing, geometry, list }) {
    const { slides, width, widths, offsets, totalWidth } = geometry;
    const prevIndex = slides.indexOf(prev);
    const nextIndex = slides.indexOf(next);
    const from = prev
        ? getLeft(geometry, prev, center)
        : getLeft(geometry, next, center) - widths[nextIndex] * dir * sign;
    const to = next ? getLeft(geometry, next, center) : from + widths[prevIndex] * dir * sign;
    const follow = followLatest();

    return {
        show(duration, percent = 0, linear) {
            const timing = linear ? 'linear' : easing;

            // The transition starts from the inline transform at percent
            this.cancel();
            this.translate(percent);

            const { itemIn, itemOut } = getItems(geometry, prev, next, center);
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
                const x = clamp(remaining - to, -totalWidth, width);
                css(list, 'transform', translate(x * sign, 'px'));
            }

            const { actives, itemIn, itemOut } = getItems(geometry, prev, next, center);

            percent = prev ? clamp(percent, -1, 1) : 0;

            const refLeft = offsets[prev ? prevIndex : nextIndex];
            for (const [i, slide] of slides.entries()) {
                const isActive = includes(actives, slide);
                const isIn = slide === itemIn;
                const isOut = slide === itemOut;
                const translateIn =
                    isIn || (!isOut && (isActive || (dir * sign === -1) ^ (offsets[i] > refLeft)));

                triggerUpdate(slide, `itemtranslate${translateIn ? 'in' : 'out'}`, {
                    dir,
                    percent: isOut ? 1 - percent : isIn ? percent : isActive ? 1 : 0,
                });
            }
        },

        percent() {
            const x = new DOMMatrix(css(list, 'transform')).m41 * sign;
            // Negative if dragged past an edge by more than a slide
            return (x + from) / (from - to);
        },

        getDistance() {
            return Math.abs(to - from);
        },
    };
}
