import { isNumber, isNumeric } from './lang';

// Properties accepting plain numbers, e.g. opacity. Not using memoize(), it doesn't cache `false`.
const unitless = Object.create(null);
const isUnitless = (property) => (unitless[property] ??= CSS.supports(property, '1'));

// Expects a hyphenated property, returns '' for unset values
export function propValue(property, value) {
    return isNumeric(value) && !isUnitless(property)
        ? `${value}px`
        : value || isNumber(value)
          ? value
          : '';
}
