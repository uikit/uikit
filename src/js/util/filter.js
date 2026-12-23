import { inBrowser } from './env.js';
import { toArray, toNode, toNodes } from './lang';

const isVisibleFn =
    (inBrowser && Element.prototype.checkVisibility) ||
    function () {
        return this.offsetWidth || this.offsetHeight || this.getClientRects().length;
    };
export function isVisible(element) {
    return toNodes(element).some((element) => isVisibleFn.call(element));
}

export const selInput = 'input,select,textarea,button';
export function isInput(element) {
    return toNodes(element).some((element) => matches(element, selInput));
}

export const selFocusable = `${selInput},a[href],[tabindex]`;
export function isFocusable(element) {
    return matches(element, selFocusable);
}

export function parent(element) {
    return toNode(element)?.parentElement;
}

export function filter(element, selector) {
    return toNodes(element).filter((element) => matches(element, selector));
}

export function matches(element, selector) {
    return toNodes(element).some((element) => element.matches(selector));
}

export function parents(element, selector) {
    const elements = [];

    while ((element = parent(element))) {
        if (!selector || matches(element, selector)) {
            elements.push(element);
        }
    }

    return elements;
}

export function children(element, selector) {
    element = toNode(element);
    const children = element ? toArray(element.children) : [];
    return selector ? filter(children, selector) : children;
}

export function index(element, ref) {
    return ref ? toNodes(element).indexOf(toNode(ref)) : children(parent(element)).indexOf(element);
}

export function isSameSiteAnchor(el) {
    el = toNode(el);
    return el && ['origin', 'pathname', 'search'].every((part) => el[part] === location[part]);
}

export function getTargetedElement(el) {
    if (isSameSiteAnchor(el)) {
        const { hash, ownerDocument } = toNode(el);
        let id = hash.slice(1);
        try {
            id = decodeURIComponent(id);
        } catch {
            // Malformed encoding, use the literal fragment
        }
        return id
            ? ownerDocument.getElementById(id) ||
                  toArray(ownerDocument.getElementsByName(id)).find((el) => matches(el, 'a'))
            : ownerDocument.documentElement;
    }
}
