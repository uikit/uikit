import {
    children,
    clamp,
    css,
    dimensions,
    includes,
    isRtl,
    noop,
    position,
    sumBy,
    Transition,
} from 'uikit-util';
import { translate } from '../../mixin/internal/slideshow-animations';
import { triggerUpdate, withResolvers } from '../../mixin/internal/slideshow-transitioner';

export default function (prev, next, dir, { center, easing, list }) {
    const from = prev
        ? getLeft(prev, list, center)
        : getLeft(next, list, center) + dimensions(next).width * dir;
    const to = next
        ? getLeft(next, list, center)
        : from + dimensions(prev).width * dir * (isRtl ? -1 : 1);

    const { promise, resolve } = withResolvers();
    const getNextActives = () => inView(list, getLeft(next || prev, list, center));

    return {
        dir,

        show(duration, percent = 0, linear) {
            const timing = linear ? 'linear' : easing;
            duration -= Math.round(duration * clamp(percent, -1, 1));

            this.cancel();
            this.translate(percent);

            percent = prev ? percent : clamp(percent, 0, 1);
            triggerUpdate(this.getItemIn(), 'itemin', { percent, duration, timing, dir });
            prev &&
                triggerUpdate(this.getItemIn(true), 'itemout', {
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

            const actives = this.getActives();
            const nextActives = getNextActives();
            const itemIn = firstNotIn(nextActives, actives);
            const itemOut = firstNotIn(actives, nextActives);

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

        getItemIn(out = false) {
            const actives = this.getActives();
            const nextActives = getNextActives();

            return out ? firstNotIn(actives, nextActives) : firstNotIn(nextActives, actives);
        },

        getActives() {
            return inView(list, getLeft(prev || next, list, center));
        },
    };
}

function firstNotIn(items, exclude) {
    return items.find((el) => !includes(exclude, el));
}

function getLeft(el, list, center) {
    const left = getElLeft(el, list);

    return center ? left - centerEl(el, list) : Math.min(left, getMax(list));
}

export function getMax(list) {
    return Math.max(0, getWidth(list) - dimensions(list).width);
}

export function getWidth(list, index) {
    return sumBy(children(list).slice(0, index), (el) => dimensions(el).width);
}

function centerEl(el, list) {
    return (dimensions(list).width - dimensions(el).width) / 2;
}

function getElLeft(el, list) {
    return (
        (el &&
            (position(el).left + (isRtl ? dimensions(el).width - dimensions(list).width : 0)) *
                (isRtl ? -1 : 1)) ||
        0
    );
}

function inView(list, listLeft) {
    listLeft -= 1;
    const listWidth = dimensions(list).width;
    const listRight = listLeft + listWidth + 2;

    return children(list).filter((slide) => {
        const slideLeft = getElLeft(slide, list);
        const slideRight = slideLeft + Math.min(dimensions(slide).width, listWidth);

        return slideLeft >= listLeft && slideRight <= listRight;
    });
}
