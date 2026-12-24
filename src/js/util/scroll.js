import { css, getEventPos, matches, on, once, scrollParents, width } from 'uikit-util';

let scrollLocks = 0;
let prevStyle;
export function preventBackgroundScroll(el) {
    // 'overscroll-behavior: contain' only works consistently if el overflows (Safari)
    const off = on(
        el,
        'touchstart',
        (e) => {
            if (e.targetTouches.length !== 1 || matches(e.target, 'input[type="range"]')) {
                return;
            }

            let prev = getEventPos(e).y;

            const offMove = on(
                el,
                'touchmove',
                (e) => {
                    const pos = getEventPos(e).y;
                    if (pos === prev) {
                        return;
                    }
                    prev = pos;

                    if (
                        !scrollParents(e.target).some((scrollParent) => {
                            if (!el.contains(scrollParent)) {
                                return false;
                            }

                            let { scrollHeight, clientHeight } = scrollParent;
                            return clientHeight < scrollHeight;
                        })
                    ) {
                        e.preventDefault();
                    }
                },
                { passive: false },
            );

            once(el, 'scroll touchend touchcancel', offMove, { capture: true });
        },
        { passive: true },
    );

    const { scrollingElement } = document;
    const props = {
        overflowY: CSS.supports('overflow', 'clip') ? 'clip' : 'hidden',
        touchAction: 'none',
        scrollbarGutter: width(window) - scrollingElement.clientWidth ? 'stable' : '',
    };

    if (!scrollLocks++) {
        // Keep the page's own inline styles to restore them on release
        prevStyle = {};
        for (const prop in props) {
            prevStyle[prop] = scrollingElement.style[prop];
        }
        css(scrollingElement, props);
    }

    let released = false;
    return () => {
        if (released) {
            return;
        }
        released = true;
        off();
        if (!--scrollLocks) {
            css(scrollingElement, prevStyle);
        }
    };
}
