import { css } from 'uikit-util';
import { translate } from './transition-utils';

export default {
    slide: {
        percent: translated,

        translate: (percent, dir) => [
            { transform: translate(dir * -100 * percent) },
            { transform: translate(dir * 100 * (1 - percent)) },
        ],
    },
};

export function translated(el) {
    return Math.abs(new DOMMatrix(css(el, 'transform')).m41 / el.offsetWidth);
}
