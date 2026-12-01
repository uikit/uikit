import {
    css,
    getEventPos,
    isInput,
    isTouch,
    on,
    once,
    pointerCancel,
    pointerDown,
    pointerMove,
    pointerUp,
    selInput,
} from 'uikit-util';

export default {
    data: {
        threshold: 5,
    },

    events: {
        name: pointerDown,

        handler: handleMouseDrag,
    },
};

function handleMouseDrag(e) {
    const { target, button, defaultPrevented } = e;

    if (
        defaultPrevented ||
        button > 0 ||
        isTouch(e) ||
        target.closest(selInput) ||
        isInput(target)
    ) {
        return;
    }

    const { $el: el, threshold } = this;
    const axes = ['x', 'y'].filter((axis) => {
        const size = axis === 'x' ? 'Width' : 'Height';
        return (
            el[`scroll${size}`] > el[`client${size}`] &&
            /auto|scroll/.test(css(el, `overflow-${axis}`))
        );
    });

    if (!axes.length) {
        return;
    }

    e.preventDefault();

    const pointerOptions = { passive: false, capture: true };
    let started;

    const origin = getEventPos(e);
    let pos = origin;

    const off = on(document, pointerMove, move, pointerOptions);
    once(document, [pointerUp, pointerCancel], end, true);

    function move(e) {
        const lastPos = pos;
        pos = getEventPos(e);

        started ||= axes.some((axis) => Math.abs(pos[axis] - origin[axis]) > threshold);

        if (started) {
            for (const axis of axes) {
                el[axis === 'x' ? 'scrollLeft' : 'scrollTop'] += lastPos[axis] - pos[axis];
            }
        }
    }

    function end() {
        off();

        if (started) {
            setTimeout(on(el, 'click', (e) => e.preventDefault(), pointerOptions));
        }
    }
}
