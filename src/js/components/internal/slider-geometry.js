import { css, dimensions, getIndex, includes, isRtl, toFloat } from 'uikit-util';

// Both read the DOM on every call, slide sizes and order may change at any time
export function measureWidths(list, slides) {
    return getWidths(slides, dimensions(list), getRects(slides));
}

// Adds the distances of the slides from the start of the list
export function measure(list, slides) {
    const listRect = dimensions(list);
    const rects = getRects(slides);
    const borderLeft = toFloat(css(list, 'borderLeftWidth'));

    return {
        ...getWidths(slides, listRect, rects),
        offsets: rects.map((rect, i) => {
            const marginLeft = toFloat(css(slides[i], 'marginLeft'));
            return isRtl
                ? listRect.right - rect.right + borderLeft + marginLeft
                : rect.left - listRect.left - borderLeft - marginLeft;
        }),
    };
}

function getWidths(slides, { width }, rects) {
    const widths = rects.map((rect) => rect.width);
    const totalWidth = sum(widths);

    return { slides, width, widths, totalWidth, max: Math.max(0, totalWidth - width) };
}

function getRects(slides) {
    return slides.map((slide) => dimensions(slide));
}

// Slides fully in view when `el` is the leading (or centered) slide
export function getActives(geometry, el, center) {
    const { slides, width, widths, offsets } = geometry;
    const left = getLeft(geometry, el, center) - 1;
    const right = left + width + 2;

    return slides.filter(
        (_, i) => offsets[i] >= left && offsets[i] + Math.min(widths[i], width) <= right,
    );
}

// Slides in view at `prev`, and the first ones entering and leaving when moving to `next`
export function getItems(geometry, prev, next, center) {
    const actives = getActives(geometry, prev || next, center);
    const nextActives = getActives(geometry, next || prev, center);

    return {
        actives,
        itemIn: firstNotIn(nextActives, actives),
        itemOut: firstNotIn(actives, nextActives),
    };
}

function firstNotIn(items, exclude) {
    return items.find((el) => !includes(exclude, el));
}

// List position at which `el` is the leading (or centered) slide
export function getLeft({ slides, width, widths, offsets, max }, el, center) {
    const index = slides.indexOf(el);
    const left = offsets[index] ?? 0;

    return center ? left - (width - (widths[index] ?? 0)) / 2 : Math.min(left, max);
}

// Whether there are too few slides to fill the list while looping
export function isFinite({ slides, width, widths, totalWidth }, center) {
    if (slides.length < 2) {
        return true;
    }

    if (!center) {
        return Math.ceil(totalWidth) < Math.trunc(width + Math.max(...widths));
    }

    const listHalf = Math.trunc(width / 2);
    for (const [index, slideWidth] of widths.entries()) {
        const slidesInView = new Set([index]);

        let diff = 0;
        for (const i of [-1, 1]) {
            let left = slideWidth / 2;

            let j = 0;

            while (left < listHalf) {
                const nextIndex = getIndex(index + i + j++ * i, slides);

                if (slidesInView.has(nextIndex)) {
                    return true;
                }

                left += widths[nextIndex];
                slidesInView.add(nextIndex);
            }
            diff = Math.max(
                diff,
                (slideWidth + widths[getIndex(index + i, slides)]) / 2 - (left - listHalf),
            );
        }

        if (Math.trunc(diff) > sum(widths.filter((_, i) => !slidesInView.has(i)))) {
            return true;
        }
    }

    return false;
}

export function sum(values) {
    return values.reduce((total, value) => total + value, 0);
}
