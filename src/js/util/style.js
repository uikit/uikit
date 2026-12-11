import {
    hyphenate,
    isArray,
    isNumber,
    isNumeric,
    isObject,
    isString,
    isUndefined,
    memoize,
    startsWith,
    toNodes,
} from './lang';

// Properties that accept plain numbers (e.g. opacity, z-index, flex) don't get a px unit.
// Cached manually, because memoize() does not cache false results.
const unitless = Object.create(null);
const isUnitless = (property) => (unitless[property] ??= CSS.supports(property, '1'));

export function css(element, property, value, priority) {
    const elements = toNodes(element);
    for (const element of elements) {
        if (isString(property)) {
            property = propName(property);

            if (isUndefined(value)) {
                return getComputedStyle(element).getPropertyValue(property);
            }
            element.style.setProperty(
                property,
                isNumeric(value) && !isUnitless(property)
                    ? `${value}px`
                    : value || isNumber(value)
                      ? value
                      : '',
                priority,
            );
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
