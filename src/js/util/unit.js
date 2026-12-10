import { isNumber, isNumeric } from './lang';

// Properties that accept plain numbers (e.g. opacity, z-index, flex) don't get a px unit.
// Cached manually, because memoize() does not cache false results.
const unitless = Object.create(null);
const isUnitless = (property) => (unitless[property] ??= CSS.supports(property, '1'));

// Expects a hyphenated property, adds px to numbers and returns '' for unset values
export function propValue(property, value) {
    return isNumeric(value) && !isUnitless(property)
        ? `${value}px`
        : value || isNumber(value)
          ? value
          : '';
}
