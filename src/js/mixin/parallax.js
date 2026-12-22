import {
    clamp,
    coverDimensions,
    createEvent,
    css,
    findIndex,
    isString,
    isUndefined,
    memoize,
    noop,
    once,
    propName,
    resetProps,
    toFloat,
    toPx,
    trigger,
    ucfirst,
} from 'uikit-util';
import Media from '../mixin/media';
import { getMaxPathLength } from '../util/svg';

const props = {
    x: transformFn,
    y: transformFn,
    rotate: transformFn,
    scale: transformFn,
    color: colorFn,
    backgroundColor: colorFn,
    borderColor: colorFn,
    blur: filterFn,
    hue: filterFn,
    fopacity: filterFn,
    grayscale: filterFn,
    invert: filterFn,
    saturate: filterFn,
    sepia: filterFn,
    opacity: cssPropFn,
    stroke: strokeFn,
    bgx: backgroundFn,
    bgy: backgroundFn,
};

const { keys } = Object;

export default {
    mixins: [Media],

    props: { ...fillObject(keys(props), ['list', undefined]), bgSize: 'list' },

    computed: {
        props(properties, $el) {
            // Parsing reads computed styles, which must not include the animation
            const parse = () => {
                const stops = {};
                for (const prop in properties) {
                    if (prop in props && !isUndefined(properties[prop])) {
                        stops[prop] = parseStops(
                            properties[prop].length === 1
                                ? [getInitialValue(prop, $el), ...properties[prop]]
                                : properties[prop],
                        );
                    }
                }
                const result = {};
                for (const prop in stops) {
                    result[prop] = {
                        offsets: stops[prop].map(([, percent]) => percent),
                        setCss: props[prop](prop, $el, stops[prop], stops, properties),
                    };
                }
                return result;
            };

            return this.withoutAnimation ? this.withoutAnimation($el, parse) : parse();
        },

        // Keyframes at the stops, the browser interpolates in between
        keyframes() {
            const offsets = new Set([0, 1]);
            for (const prop in this.props) {
                this.props[prop].offsets.forEach((percent, i, percents) =>
                    // Two stops at the same percent jump right after it
                    offsets.add(clamp(percent === percents[i - 1] ? percent + 1e-9 : percent)),
                );
            }

            return [...offsets]
                .sort((a, b) => a - b)
                .map((offset) => ({ ...this.getCss(offset, false), offset }));
        },
    },

    events: {
        load() {
            this.$emit();
        },
    },

    methods: {
        reset() {
            resetProps(this.$el, this.getCss(0));
        },

        getCss(percent, willChange = true) {
            const css = {};
            for (const prop in this.props) {
                this.props[prop].setCss(css, clamp(percent));
            }
            if (willChange) {
                css.willChange = Object.keys(css).map(propName).join(',');
            }
            return css;
        },
    },
};

function transformFn(prop, el, stops) {
    let unit = getUnit(stops) || { x: 'px', y: 'px', rotate: 'deg' }[prop] || '';
    let transformFn;

    if (prop === 'x' || prop === 'y') {
        prop = `translate${ucfirst(prop)}`;
        transformFn = (stop) => toFloat(toFloat(stop).toFixed(unit === 'px' ? 0 : 6));
    } else if (prop === 'scale') {
        unit = '';
        transformFn = (stop) =>
            getUnit([[stop]])
                ? toPx(stop, 'width', el, true) /
                  el[`offset${stop.endsWith?.('vh') ? 'Height' : 'Width'}`]
                : toFloat(stop);
    }

    stops = mapStops(stops, transformFn);

    return (css, percent) => {
        css.transform = `${css.transform || ''} ${prop}(${getValue(stops, percent)}${unit})`;
    };
}

function colorFn(prop, el, stops) {
    stops = mapStops(stops, (stop) => parseColor(el, stop));

    return (css, percent) => {
        const [start, end, p] = getStop(stops, percent);
        const value = start
            .map((value, i) => {
                value += p * (end[i] - value);
                return i === 3 ? toFloat(value) : parseInt(value, 10);
            })
            .join(',');
        css[prop] = `rgba(${value})`;
    };
}

function parseColor(el, color) {
    return getCssValue(el, 'color', color)
        .split(/[(),]/g)
        .slice(1, -1)
        .concat(1)
        .slice(0, 4)
        .map(toFloat);
}

function filterFn(prop, el, stops) {
    const unit = getUnit(stops) || { blur: 'px', hue: 'deg' }[prop] || '%';
    prop = { fopacity: 'opacity', hue: 'hue-rotate' }[prop] || prop;
    stops = mapStops(stops);

    return (css, percent) => {
        const value = getValue(stops, percent);
        css.filter = `${css.filter || ''} ${prop}(${value + unit})`;
    };
}

function cssPropFn(prop, el, stops) {
    stops = mapStops(stops);

    return (css, percent) => {
        css[prop] = getValue(stops, percent);
    };
}

function strokeFn(prop, el, stops) {
    const unit = getUnit(stops);
    const length = getMaxPathLength(el);
    stops = mapStops(stops, (stop) => {
        stop = toFloat(stop);
        return unit === '%' ? (stop * length) / 100 : stop;
    });

    if (!stops.some(([value]) => value)) {
        return noop;
    }

    css(el, 'strokeDasharray', length);

    // Stops are the drawn length, the dash offset hides the rest
    return (css, percent) => {
        css.strokeDashoffset = length - getValue(stops, percent);
    };
}

function backgroundFn(prop, el, stops, props, { bgSize: [width, height] = [] }) {
    const attr = prop === 'bgy' ? 'height' : 'width';
    props[prop] = mapStops(stops, (stop) => toPx(stop, attr, el));

    const bgProps = ['bgx', 'bgy'].filter((prop) => prop in props);
    if (bgProps.length === 2 && prop === 'bgx') {
        return noop;
    }

    if (getCssValue(el, 'backgroundSize', '') === 'cover') {
        const dimImage = width && height ? { width, height } : getBackgroundImageDimensions(el);
        return backgroundCoverFn(dimImage, el, props);
    }

    const positions = {};
    for (const prop of bgProps) {
        positions[prop] = getBackgroundPos(el, prop);
    }

    return setBackgroundPosFn(bgProps, positions, props);
}

function backgroundCoverFn(dimImage, el, props) {
    if (!dimImage.width) {
        return noop;
    }

    const dimEl = {
        width: el.offsetWidth,
        height: el.offsetHeight,
    };

    const bgProps = ['bgx', 'bgy'].filter((prop) => prop in props);

    const positions = {};
    for (const prop of bgProps) {
        const values = props[prop].map(([value]) => value);
        const min = Math.min(...values);
        const max = Math.max(...values);
        const down = values.indexOf(min) < values.indexOf(max);
        const diff = max - min;

        positions[prop] = `${(down ? -diff : 0) - (down ? min : max)}px`;
        dimEl[prop === 'bgy' ? 'height' : 'width'] += diff;
    }

    const dim = coverDimensions(dimImage, dimEl);

    for (const prop of bgProps) {
        const attr = prop === 'bgy' ? 'height' : 'width';
        const overflow = dim[attr] - dimEl[attr];
        positions[prop] = `max(${getBackgroundPos(el, prop)},${-overflow}px) + ${positions[prop]}`;
    }

    const fn = setBackgroundPosFn(bgProps, positions, props);
    return (css, percent) => {
        fn(css, percent);
        css.backgroundSize = `${dim.width}px ${dim.height}px`;
        css.backgroundRepeat = 'no-repeat';
    };
}

function getBackgroundPos(el, prop) {
    return getCssValue(el, `background-position-${prop.slice(-1)}`, '');
}

function setBackgroundPosFn(bgProps, positions, props) {
    return function (css, percent) {
        for (const prop of bgProps) {
            const value = getValue(props[prop], percent);
            css[`backgroundPosition${ucfirst(prop.slice(-1))}`] =
                `calc(${positions[prop]} + ${value}px)`;
        }
    };
}

const loading = {};
const dimensions = {};
function getBackgroundImageDimensions(el) {
    const src = css(el, 'backgroundImage').replace(/^none|url\(["']?(.+?)["']?\)$/, '$1');

    if (dimensions[src]) {
        return dimensions[src];
    }

    const image = new Image();
    if (src) {
        image.src = src;

        if (!image.naturalWidth) {
            // Notify all elements sharing the image, don't cache dimensions while loading
            loading[src] ||= new Promise((resolve) =>
                once(image, 'error load', () => resolve((dimensions[src] = toDimensions(image)))),
            );
            loading[src].then(() => trigger(el, createEvent('load', false)));

            return toDimensions(image);
        }
    }

    return (dimensions[src] = toDimensions(image));
}

function toDimensions(image) {
    return {
        width: image.naturalWidth,
        height: image.naturalHeight,
    };
}

// The value a single stop animates from
function getInitialValue(prop, el) {
    if (props[prop] === colorFn || props[prop] === cssPropFn) {
        return getCssValue(el, prop, '');
    }
    return prop === 'scale' ? 1 : 0;
}

// Resolves stops to [value, percent] pairs, covering the range from 0 to 1
function parseStops(stops) {
    const result = stops.map((stop) => {
        const [value, percent] = isString(stop) ? stop.trim().split(/ (?![^(]*\))/) : [stop];
        return [value, percent ? toFloat(percent) / 100 : null];
    });

    const first = result[0];
    const last = result[result.length - 1];
    first[1] ??= 0;
    last[1] ??= 1;

    // Distribute stops without a percentage evenly between their neighbors
    let prev = 0;
    result.forEach(([, percent], i) => {
        if (percent === null) {
            return;
        }
        const start = result[prev][1];
        const step = (percent - start) / (i - prev);
        for (let j = prev + 1; j < i; j++) {
            result[j][1] = start + step * (j - prev);
        }
        prev = i;
    });

    if (first[1] !== 0) {
        result.unshift([first[0], 0]);
    }
    if (last[1] !== 1) {
        result.push([last[0], 1]);
    }

    return result;
}

function mapStops(stops, fn = toFloat) {
    return stops.map(([value, percent]) => [fn(value), percent]);
}

function getStop(stops, percent) {
    const index = findIndex(stops.slice(1), ([, targetPercent]) => percent <= targetPercent) + 1;
    return [
        stops[index - 1][0],
        stops[index][0],
        // Two stops at 0% divide zero by zero
        (percent - stops[index - 1][1]) / (stops[index][1] - stops[index - 1][1]) || 0,
    ];
}

function getValue(stops, percent) {
    const [start, end, p] = getStop(stops, percent);
    return start + (end - start) * p;
}

const unitRe = /^-?\d+(?:\.\d+)?(\S+)?/;
function getUnit(stops) {
    for (const [value] of stops) {
        const match = value.match?.(unitRe);
        if (match?.[1]) {
            return match[1];
        }
    }
}

function getCssValue(el, prop, value) {
    const prev = el.style[prop];
    const val = css(css(el, prop, value), prop);
    el.style[prop] = prev;
    return val;
}

function fillObject(keys, value) {
    return Object.fromEntries(keys.map((prop) => [prop, value]));
}

// Positive values ease in, negative ones ease out:
// 0: linear, 0.5: sine, 1: quad, 2: cubic, 3: quart, 4: quint
// https://gist.github.com/gre/1650294?permalink_comment_id=3477425#gistcomment-3477425
export function ease(percent, easing) {
    return easing >= 0 ? Math.pow(percent, easing + 1) : 1 - Math.pow(1 - percent, 1 - easing);
}

// Samples `ease()` as a `linear()` easing
export const toEasing = memoize((easing) => {
    if (!easing) {
        return 'linear';
    }

    const steps = 50;
    const points = Array.from({ length: steps + 1 }, (_, i) => +ease(i / steps, easing).toFixed(4));
    return `linear(${points})`;
});
