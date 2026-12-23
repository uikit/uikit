import { css, isTouch, pointerDown } from 'uikit-util';
import { drag } from '../mixin/internal/drag';

export default {
    data: {
        threshold: 5,
    },

    events: {
        name: pointerDown,

        handler(e) {
            // Touch scrolls natively
            if (isTouch(e)) {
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

            drag(e, el, {
                threshold,
                // Drag on text instead of selecting it
                selectable: false,
                axes,
                scope: this.$scope,
                move: (...delta) => {
                    let moved = false;

                    for (const [i, axis] of axes.entries()) {
                        const prop = axis === 'x' ? 'scrollLeft' : 'scrollTop';
                        const prev = el[prop];
                        el[prop] -= delta[i];
                        moved ||= el[prop] !== prev;
                    }

                    // Ends the release at the edges
                    return moved;
                },
            });
        },
    },
};
