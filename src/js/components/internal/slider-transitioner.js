import { children, clamp, css, dimensions, includes, isRtl, noop, Transition } from 'uikit-util';
import { translate, triggerUpdate, withResolvers } from '../../mixin/internal/transition-utils';
import { getElLeft, getItems, getLeft, getWidth } from './slider-geometry';

export default function (prev, next, dir, { center, easing, list }) {
    const from = prev
        ? getLeft(prev, list, center)
        : getLeft(next, list, center) + dimensions(next).width * dir;
    const to = next
        ? getLeft(next, list, center)
        : from + dimensions(prev).width * dir * (isRtl ? -1 : 1);

    const { promise, resolve } = withResolvers();

    return {
        dir,

        show(duration, percent = 0, linear) {
            const timing = linear ? 'linear' : easing;
            duration -= Math.round(duration * clamp(percent, -1, 1));

            this.cancel();
            this.translate(percent);

            const { itemIn, itemOut } = getItems(list, prev, next, center);
            percent = prev ? percent : clamp(percent, 0, 1);
            triggerUpdate(itemIn, 'itemin', { percent, duration, timing, dir });
            prev &&
                triggerUpdate(itemOut, 'itemout', {
                    percent: 1 - percent,
                    duration,
                    timing,
                    dir,
                });

            Transition.start(
                list,
                { transform: translate(-to * (isRtl ? -1 : 1), 'px') },
                duration,
                timing,
            ).then(resolve, noop);

            return promise;
        },

        cancel() {
            const promise = Transition.cancel(list);

            // Force the transition to be canceled in Safari
            css(list, 'transitionProperty', 'none');
            list.offsetHeight; // force reflow
            css(list, 'transitionProperty', '');

            return promise;
        },

        reset() {
            css(list, 'transform', '');
        },

        forward(duration, percent = this.percent()) {
            return this.show(duration, percent, true);
        },

        translate(percent) {
            if (percent !== this.percent()) {
                const distance = this.getDistance() * dir * (isRtl ? -1 : 1);

                css(
                    list,
                    'transform',
                    translate(
                        clamp(
                            -to + (distance - distance * percent),
                            -getWidth(list),
                            dimensions(list).width,
                        ) * (isRtl ? -1 : 1),
                        'px',
                    ),
                );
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
                        (isActive ||
                            (dir * (isRtl ? -1 : 1) === -1) ^ (getElLeft(slide, list) > refLeft)));

                triggerUpdate(slide, `itemtranslate${translateIn ? 'in' : 'out'}`, {
                    dir,
                    percent: isOut ? 1 - percent : isIn ? percent : isActive ? 1 : 0,
                });
            }
        },

        percent() {
            return Math.abs(
                (new DOMMatrix(css(list, 'transform')).m41 * (isRtl ? -1 : 1) + from) / (to - from),
            );
        },

        getDistance() {
            return Math.abs(to - from);
        },
    };
}
