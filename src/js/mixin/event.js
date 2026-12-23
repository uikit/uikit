import {
    getTargetedElement,
    isSameSiteAnchor,
    on,
    once,
    overflowParents,
    pointerCancel,
    pointerDown,
    pointerUp,
} from 'uikit-util';
import { keyMap } from '../util/keys';

// Matches keyboard focus on or inside an element, unlike `:focus-within`
export const selFocusVisible = ':focus-visible,:has(:focus-visible)';

export const selDisabled = '.uk-disabled *, .uk-disabled, [disabled]';

export function isClickOrSpace({ type, keyCode }) {
    return type === 'click' || keyCode === keyMap.SPACE;
}

export function maybeDefaultPreventClick(e) {
    if (
        (e.type === 'keydown' && e.keyCode === keyMap.SPACE) ||
        e.target.closest('a[href="#"],a[href=""]')
    ) {
        e.preventDefault();
    }
}

export function isHashTargetOutside({ defaultPrevented, current }, el) {
    const { hash } = current;
    return (
        !defaultPrevented &&
        hash &&
        isSameSiteAnchor(current) &&
        !el.contains(getTargetedElement(current))
    );
}

export function onEscape(handler, isEligible = () => true) {
    return on(document, 'keydown', (e) => {
        if (e.keyCode === keyMap.ESC && isEligible()) {
            handler(e);
        }
    });
}

export function onOutsidePointer(handler, isOutside, isEligible) {
    return on(document, pointerDown, ({ target }) => {
        if (!isOutside(target) || (isEligible && !isEligible())) {
            return;
        }

        once(
            document,
            `${pointerUp} ${pointerCancel} scroll`,
            ({ defaultPrevented, type, target: newTarget }) => {
                if (!defaultPrevented && type === pointerUp && target === newTarget) {
                    handler(target);
                }
            },
            true,
        );
    });
}

export function onParentScroll(el, handler) {
    return on([document, ...overflowParents(el)], 'scroll', handler, { passive: true });
}
