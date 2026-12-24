import {
    clamp,
    css,
    flipPosition,
    isArray,
    offset,
    offsetViewport,
    overflowParents,
    ucfirst,
} from 'uikit-util';

export const dirs = [
    ['width', 'x', 'left', 'right'],
    ['height', 'y', 'top', 'bottom'],
];

// Returns where the element landed as `[dir, align]`, `align` is `center` if it was shifted
export function positionAt(element, target, options) {
    const { attach, main, position, shifted } = shift(
        flip(
            attachTo({ ...options, element, target: isArray(target) ? target : [target, target] }),
        ),
    );

    offset(element, position);

    return [attach.target[main], shifted ? 'center' : attach.target[1 - main]];
}

function attachTo(state) {
    const { element, target, attach, offset: offsetBy } = state;
    let position = offset(element);

    for (const [i, [prop, , start, end]] of dirs.entries()) {
        const targetOffset =
            attach.target[i] === attach.element[i] ? offsetViewport(target[i]) : offset(target[i]);

        position = applyOffset(
            position,
            targetOffset[start] -
                position[start] +
                moveBy(attach.target[i], end, targetOffset[prop]) -
                moveBy(attach.element[i], end, position[prop]) +
                offsetBy[i],
            i,
        );
    }

    return { ...state, position };
}

// Tries the opposite side first, then the other axis
function flip(state) {
    if (!state.flip) {
        return state;
    }

    const flipped = flipSide(state);
    if (flipped) {
        return flipped;
    }

    const swapped = flipSide(attachTo(swapAxes(state)));
    return swapped && isWithin(swapped.position, getScrollArea(state), swapped.main)
        ? swapped
        : state;
}

// Returns nothing if the element can't be scrolled into view on either side
function flipSide(state) {
    const { element, target, attach, main, position, viewportOffset, boundary } = state;
    const [, , start, end] = dirs[main];
    const viewport = getViewport(element, target[main], viewportOffset, boundary, main);
    const side = attach.target[main];

    if (
        isWithin(position, viewport, main) ||
        (side === end && position[end] <= viewport[end]) ||
        (side === start && position[start] >= viewport[start])
    ) {
        return state;
    }

    const scrollArea = getScrollArea(state);
    return [attachTo(oppositeSide(state)), state].find(({ position }) =>
        isWithin(position, scrollArea, main),
    );
}

function shift(state) {
    const { element, target, main, position, viewportOffset, boundary } = state;
    const i = 1 - main;
    const [prop, , start, end] = dirs[i];
    const viewport = state.shift && getViewport(element, target[i], viewportOffset, boundary, i);

    if (!viewport || isWithin(position, viewport, i)) {
        return state;
    }

    const targetOffset = offset(target[i]);
    const axisOffset = state.offset[i];
    const offsetBy =
        clamp(
            clamp(position[start], viewport[start], viewport[end] - position[prop]),
            targetOffset[start] - position[prop] + axisOffset,
            targetOffset[end] - axisOffset,
        ) - position[start];

    return { ...state, position: applyOffset(position, offsetBy, i), shifted: offsetBy !== 0 };
}

function oppositeSide({ attach, offset, main, ...state }) {
    const flipMain = (sides) => sides.map((side, i) => (i === main ? flipPosition(side) : side));
    return {
        ...state,
        main,
        attach: { element: flipMain(attach.element), target: flipMain(attach.target) },
        offset: offset.map((value, i) => (i === main ? -value : value)),
    };
}

const swappedSides = { left: 'top', top: 'left', right: 'bottom', bottom: 'right' };

function swapAxes({ attach, offset, main, ...state }) {
    const swap = (sides) => sides.map((side) => swappedSides[side] || side).reverse();
    return {
        ...state,
        main: 1 - main,
        attach: { element: swap(attach.element), target: swap(attach.target) },
        offset: [...offset].reverse(),
    };
}

function applyOffset(position, offset, i) {
    const [, dir, start, end] = dirs[i];
    const newPos = { ...position };
    newPos[start] = newPos[dir] = position[start] + offset;
    newPos[end] += offset;
    return newPos;
}

function moveBy(attach, end, dim) {
    return attach === 'center' ? dim / 2 : attach === end ? dim : 0;
}

export function getViewport(element, target, viewportOffset, boundary, i) {
    let viewport = getIntersectionArea(...commonScrollParents(element, target).map(offsetViewport));

    if (viewportOffset) {
        viewport[dirs[i][2]] += viewportOffset;
        viewport[dirs[i][3]] -= viewportOffset;
    }

    if (boundary) {
        viewport = getIntersectionArea(viewport, offset(boundary[i]));
    }

    return viewport;
}

// Area the element can be scrolled into view along the main axis
function getScrollArea({ element, target, main, viewportOffset }) {
    const [prop, axis, start, end] = dirs[main];
    const [scrollElement] = commonScrollParents(element, target[main]);
    const viewport = offsetViewport(scrollElement);

    if (['auto', 'scroll'].includes(css(scrollElement, `overflow-${axis}`))) {
        viewport[start] -= scrollElement[`scroll${ucfirst(start)}`];
        viewport[end] = viewport[start] + scrollElement[`scroll${ucfirst(prop)}`];
    }

    viewport[start] += viewportOffset;
    viewport[end] -= viewportOffset;

    return viewport;
}

export function commonScrollParents(element, target) {
    return overflowParents(target).filter((parent) => parent.contains(element));
}

function getIntersectionArea(...rects) {
    const area = {};
    for (const [, , start, end] of dirs) {
        area[start] = Math.max(...rects.map((rect) => rect[start]));
        area[end] = Math.min(...rects.map((rect) => rect[end]));
    }
    return area;
}

function isWithin(positionA, positionB, i) {
    const [, , start, end] = dirs[i];
    return positionA[start] >= positionB[start] && positionA[end] <= positionB[end];
}
