import { hasClass } from './class';
import { dimensions, offset, offsetPosition, toPx } from './dimensions';
import { isVisible, parent, parents } from './filter';
import {
    clamp,
    findIndex,
    includes,
    intersectRect,
    isNode,
    toFloat,
    toWindow,
    ucfirst,
} from './lang';
import { css } from './style';

export function isInView(element, offsetTop = 0, offsetLeft = 0) {
    if (!isVisible(element)) {
        return false;
    }

    const rects = overflowParents(element).map((parent) => {
        const { top, left, bottom, right } = offsetViewport(parent);

        return {
            top: top - offsetTop,
            left: left - offsetLeft,
            bottom: bottom + offsetTop,
            right: right + offsetLeft,
        };
    });

    return intersectRect(...rects, offset(element));
}

export function scrollIntoView(element, { offset: offsetBy = 0 } = {}) {
    const scrollElements = isVisible(element) ? scrollParents(element, false, ['hidden']) : [];
    return scrollElements.reduce(
        (fn, scrollElement, i) => {
            const { scrollTop, scrollHeight, offsetHeight } = scrollElement;
            const viewport = offsetViewport(scrollElement);
            const maxScroll = scrollHeight - viewport.height;
            const { height: elHeight, top: elTop } = scrollElements[i - 1]
                ? offsetViewport(scrollElements[i - 1])
                : offset(element);

            let top = Math.ceil(elTop - viewport.top - offsetBy + scrollTop);

            if (offsetBy > 0 && offsetHeight < elHeight + offsetBy) {
                top += offsetBy;
            } else {
                offsetBy = 0;
            }

            if (top > maxScroll) {
                offsetBy -= top - maxScroll;
                top = maxScroll;
            } else if (top < 0) {
                offsetBy -= top;
                top = 0;
            }

            return () => scrollTo(scrollElement, top - scrollTop, element, maxScroll).then(fn);
        },
        () => Promise.resolve(),
    )();

    function scrollTo(scrollElement, top, targetEl, maxScroll) {
        return new Promise((resolve) => {
            const scroll = scrollElement.scrollTop;
            const duration = getDuration(Math.abs(top));
            const start = Date.now();
            const isScrollingElement = scrollingElement(scrollElement) === scrollElement;
            const getTargetTop = () =>
                offset(targetEl).top + (isScrollingElement ? 0 : scrollElement.scrollTop);
            const targetTop = getTargetTop();
            const trackTarget = scrollElements[0] === scrollElement && scroll + top < maxScroll;

            let prev = 0;
            let frames = 15;

            (function step() {
                const percent = ease(clamp((Date.now() - start) / duration));
                const diff = trackTarget
                    ? getTargetTop() - targetTop - dimensions(getCoveringElement(targetEl)).height
                    : 0;

                if (css(scrollElement, 'scrollBehavior') !== 'auto') {
                    css(scrollElement, 'scrollBehavior', 'auto');
                }

                scrollElement.scrollTop = scroll + (top + diff) * percent;

                css(scrollElement, 'scrollBehavior', '');

                // scroll more if we have not reached our destination
                // if element changes position during scroll try another step
                if (percent === 1 && (prev === diff || !frames--)) {
                    resolve();
                } else {
                    prev = diff;
                    requestAnimationFrame(step);
                }
            })();
        });
    }
}

function getDuration(dist) {
    return 40 * Math.pow(dist, 0.375);
}

function ease(k) {
    return 0.5 * (1 - Math.cos(Math.PI * k));
}

export function scrolledOver(element, startOffset = 0, endOffset = 0) {
    if (!isVisible(element)) {
        return 0;
    }

    return scrollRange(element, startOffset, endOffset).percent;
}

// Offsets are pixels or `toPx()` values, `%` relates to the element's height
export function scrollRange(element, startOffset = 0, endOffset = 0) {
    startOffset = toPx(startOffset, 'height', element, true);
    endOffset = toPx(endOffset, 'height', element, true);

    const scrollElement = scrollParent(element, true);
    const { height: viewportHeight } = offsetViewport(scrollElement);
    const max = scrollElement.scrollHeight - viewportHeight;
    const elementOffsetTop = offsetPosition(element)[0] - offsetPosition(scrollElement)[0];

    const start = Math.max(0, elementOffsetTop - viewportHeight + startOffset);
    const end = Math.min(max, elementOffsetTop + element.offsetHeight - endOffset);
    const percent = start < end ? clamp((scrollElement.scrollTop - start) / (end - start)) : 1;

    return { start, end, percent, scrollElement };
}

export function scrollParents(element, scrollable = false, props = []) {
    const scrollEl = scrollingElement(element);
    const overflowValues = ['auto', 'scroll', ...props];

    let ancestors = parents(element).reverse();
    ancestors = ancestors.slice(ancestors.indexOf(scrollEl) + 1);

    const fixedIndex = findIndex(ancestors, (el) => hasPosition(el, 'fixed'));
    if (~fixedIndex) {
        ancestors = ancestors.slice(fixedIndex);
    }

    return [
        scrollEl,
        ...ancestors.filter(
            (parent) =>
                css(parent, 'overflow')
                    .split(' ')
                    .some((prop) => includes(overflowValues, prop)) &&
                (!scrollable || parent.scrollHeight > offsetViewport(parent).height),
        ),
    ].reverse();
}

export function scrollParent(...args) {
    return scrollParents(...args)[0];
}

export function overflowParents(element) {
    return scrollParents(element, false, ['hidden', 'clip']);
}

export function offsetViewport(scrollElement) {
    const window = toWindow(scrollElement);
    const documentScrollingElement = scrollingElement(scrollElement);
    const useWindow = !isNode(scrollElement) || scrollElement.contains(documentScrollingElement);

    if (useWindow) {
        let { height, width, scale, pageTop: top, pageLeft: left } = window.visualViewport;
        height = Math.round(height * scale);
        width = Math.round(width * scale);
        return { height, width, top, left, bottom: top + height, right: left + width };
    }

    const rect = offset(scrollElement);
    if (css(scrollElement, 'display') === 'inline') {
        return rect;
    }

    for (const [prop, dir, start, end] of [
        ['width', 'x', 'left', 'right'],
        ['height', 'y', 'top', 'bottom'],
    ]) {
        const subpixel = rect[prop] % 1;

        rect[start] += toFloat(css(scrollElement, `border-${start}-width`));
        rect[prop] = rect[dir] =
            scrollElement[`client${ucfirst(prop)}`] - Math.round(subpixel) + subpixel;
        rect[end] = rect[prop] + rect[start];
    }

    return rect;
}

export function getCoveringElement(target) {
    const { document } = toWindow(target);
    const reference = target || document.body;
    const { left, width, top } = dimensions(reference);
    const ancestors = parents(reference).reverse();

    const isCovering = (el) => {
        if (
            el.contains(reference) ||
            // If e.g. Offcanvas is not yet closed
            hasClass(el, 'uk-togglable-leave')
        ) {
            return false;
        }

        if (hasPosition(el, 'sticky')) {
            return parent(el).contains(reference);
        }

        if (hasPosition(el, 'fixed')) {
            const context = ancestors.find((p) => !p.contains(el) && !hasPosition(p, 'static'));
            return zIndex(context) < zIndex(el);
        }

        return false;
    };

    for (const y of top > 0 ? [0, top] : [0]) {
        const covering = document.elementsFromPoint(left + width / 2, y).filter(isCovering);

        if (covering.length) {
            return covering.reduce((a, b) => (dimensions(a).height < dimensions(b).height ? b : a));
        }
    }
}

function zIndex(element) {
    return toFloat(css(element, 'zIndex'));
}

function hasPosition(element, position) {
    return css(element, 'position') === position;
}

function scrollingElement(element) {
    return toWindow(element).document.scrollingElement;
}
