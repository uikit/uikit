import { children, dimensions, includes, isRtl, position, sumBy } from 'uikit-util';

// Slides fully in view when `el` is the leading (or centered) slide
export function getActives(list, el, center) {
    return inView(list, getLeft(el, list, center));
}

// Slides in view at `prev`, and the first slides coming into and leaving view moving to `next`
export function getItems(list, prev, next, center) {
    const actives = getActives(list, prev || next, center);
    const nextActives = getActives(list, next || prev, center);

    return {
        actives,
        itemIn: firstNotIn(nextActives, actives),
        itemOut: firstNotIn(actives, nextActives),
    };
}

function firstNotIn(items, exclude) {
    return items.find((el) => !includes(exclude, el));
}

export function getLeft(el, list, center) {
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

export function getElLeft(el, list) {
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
