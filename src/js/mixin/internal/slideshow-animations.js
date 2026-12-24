import { css } from 'uikit-util';
import { translate } from './transition-utils';

// `percent` gets no current slide if the next one only animates in,
// e.g. the first Lightbox slide or when bouncing back from an edge
export default {
    slide: {
        percent: (current, next) => (current ? translated(current) : 1 - translated(next)),

        translate: (percent, dir) => [
            { transform: translate(dir * -100 * percent) },
            { transform: translate(dir * 100 * (1 - percent)) },
        ],
    },
};

export function translated(el, distance = 100) {
    const { m41 } = new DOMMatrix(css(el, 'transform'));
    return Math.abs(m41 / el.offsetWidth) * (100 / distance);
}
