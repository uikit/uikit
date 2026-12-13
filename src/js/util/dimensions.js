import { $, append, remove } from './dom';
import {
    isDocument,
    isElement,
    isString,
    isUndefined,
    isWindow,
    memoize,
    sumBy,
    toFloat,
    toNode,
    toWindow,
    ucfirst,
} from './lang';
import { css } from './style';

export function dimensions(element) {
    const rect = isElement(element)
        ? element.getBoundingClientRect()
        : { height: height(element), width: width(element), top: 0, left: 0 };

    return {
        height: rect.height,
        width: rect.width,
        top: rect.top,
        left: rect.left,
        bottom: rect.top + rect.height,
        right: rect.left + rect.width,
    };
}

export function offset(element, coordinates) {
    if (coordinates) {
        css(element, { left: 0, top: 0 });
    }

    const currentOffset = dimensions(element);

    if (element) {
        const { scrollY, scrollX } = toWindow(element);
        currentOffset.top += scrollY;
        currentOffset.bottom += scrollY;
        currentOffset.left += scrollX;
        currentOffset.right += scrollX;
    }

    if (!coordinates) {
        return currentOffset;
    }

    for (const prop of ['left', 'top']) {
        css(element, prop, coordinates[prop] - currentOffset[prop]);
    }
}

export function position(element) {
    let { top, left } = offset(element);

    const {
        ownerDocument: { body, documentElement },
        offsetParent,
    } = toNode(element);
    let parent = offsetParent || documentElement;

    while (
        parent &&
        (parent === body || parent === documentElement) &&
        css(parent, 'position') === 'static'
    ) {
        parent = parent.parentNode;
    }

    if (isElement(parent)) {
        const parentOffset = offset(parent);
        top -= parentOffset.top + toFloat(css(parent, 'borderTopWidth'));
        left -= parentOffset.left + toFloat(css(parent, 'borderLeftWidth'));
    }

    return {
        top: top - toFloat(css(element, 'marginTop')),
        left: left - toFloat(css(element, 'marginLeft')),
    };
}

export function offsetPosition(element) {
    element = toNode(element);

    const offset = [element.offsetTop, element.offsetLeft];

    while ((element = element.offsetParent)) {
        offset[0] += element.offsetTop + toFloat(css(element, 'borderTopWidth'));
        offset[1] += element.offsetLeft + toFloat(css(element, 'borderLeftWidth'));

        if (css(element, 'position') === 'fixed') {
            const win = toWindow(element);
            offset[0] += win.scrollY;
            offset[1] += win.scrollX;
            break;
        }
    }

    return offset;
}

export const height = dimension('height');
export const width = dimension('width');

function dimension(prop) {
    const propName = ucfirst(prop);
    return (element, value) => {
        if (isUndefined(value)) {
            if (isWindow(element)) {
                return element[`inner${propName}`];
            }

            if (isDocument(element)) {
                const doc = element.documentElement;
                return Math.max(doc[`offset${propName}`], doc[`scroll${propName}`]);
            }

            element = toNode(element);

            value = css(element, prop);
            value = value === 'auto' ? element[`offset${propName}`] : toFloat(value);

            return value - boxModelAdjust(element, prop);
        } else {
            return css(
                element,
                prop,
                !value && value !== 0 ? '' : +value + boxModelAdjust(element, prop) + 'px',
            );
        }
    };
}

const sides = {
    width: ['left', 'right'],
    height: ['top', 'bottom'],
};

export function boxModelAdjust(element, prop, sizing = 'border-box') {
    return css(element, 'boxSizing') === sizing
        ? sumBy(
              sides[prop],
              (prop) =>
                  toFloat(css(element, `padding-${prop}`)) +
                  toFloat(css(element, `border-${prop}-width`)),
          )
        : 0;
}

const flipped = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' };

export function flipPosition(pos) {
    return flipped[pos] || pos;
}

export function toPx(value, property = 'width', element = window, offsetDim = false) {
    if (!isString(value)) {
        return toFloat(value);
    }

    return sumBy(parseCalc(value), ([number, unit]) =>
        unit ? (getBase(unit, property, element, offsetDim) * number) / 100 : number,
    );
}

function getBase(unit, property, element, offsetDim) {
    switch (unit) {
        case 'vh':
            return getViewportHeight();
        case 'vw':
            return width(toWindow(element));
        default:
            return offsetDim
                ? element[`offset${ucfirst(property)}`]
                : dimensions(element)[property];
    }
}

// Captures the number and a relative unit (`px` is matched but not captured)
const calcRe = /(-?\d+(?:\.\d+)?)(?:px|(v[wh]|%))?/g;
const parseCalc = memoize((calc) =>
    Array.from(calc.replace(/\s/g, '').matchAll(calcRe), ([, number, unit]) => [
        toFloat(number),
        unit,
    ]),
);

let vh;
let vhKey;
let vhEl;

// Measured per window size, independent of the order of resize listeners
function getViewportHeight() {
    const key = `${window.innerWidth}x${window.innerHeight}`;
    if (vh && vhKey === key) {
        return vh;
    }
    if (!vhEl) {
        vhEl = $('<div>');
        css(vhEl, {
            height: '100vh',
            position: 'fixed',
        });
    }

    append(document.body, vhEl);
    vh = vhEl.clientHeight;
    vhKey = key;
    remove(vhEl);
    return vh;
}
