import {
    hyphenate,
    isArray,
    isObject,
    isString,
    isUndefined,
    memoize,
    startsWith,
    toNodes,
} from './lang';
import { propValue } from './unit';

export function css(element, property, value, priority) {
    const elements = toNodes(element);
    for (const element of elements) {
        if (isString(property)) {
            property = propName(property);

            if (isUndefined(value)) {
                return getComputedStyle(element).getPropertyValue(property);
            }
            element.style.setProperty(property, propValue(property, value), priority);
        } else if (isArray(property)) {
            const values = {};
            for (const prop of property) {
                values[prop] = css(element, prop);
            }
            return values;
        } else if (isObject(property)) {
            for (const prop in property) {
                css(element, prop, property[prop], value);
            }
        }
    }
    return elements[0];
}

export function resetProps(element, props) {
    for (const prop in props) {
        css(element, prop, '');
    }
}

// https://drafts.csswg.org/cssom/#dom-cssstyledeclaration-setproperty
export const propName = memoize((name) => {
    if (isCustomProperty(name)) {
        return name;
    }

    name = hyphenate(name);

    const { style } = document.documentElement;

    if (name in style) {
        return name;
    }

    for (const prefix of ['webkit', 'moz']) {
        const prefixedName = `-${prefix}-${name}`;
        if (prefixedName in style) {
            return prefixedName;
        }
    }
});

function isCustomProperty(name) {
    return startsWith(name, '--');
}
