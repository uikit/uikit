import {
    css,
    getEventPos,
    isTag,
    matches,
    on,
    once,
    resetProps,
    scrollParents,
    width,
} from 'uikit-util';

let scrollLocks = 0;
export function preventBackgroundScroll(el) {
    // `overscroll-behavior: contain` only works if el overflows (Safari)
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
                        ![e.target, ...scrollParents(e.target)].some(
                            (node) =>
                                el.contains(node) &&
                                node.clientHeight < node.scrollHeight &&
                                // Firefox reports `visible` for textareas
                                ['auto', 'scroll', isTag(node, 'textarea') && 'visible'].includes(
                                    css(node, 'overflowY'),
                                ),
                        )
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
        overflowY: 'hidden',
        touchAction: 'none',
        scrollbarGutter: width(window) - scrollingElement.clientWidth ? 'stable' : '',
    };

    if (!scrollLocks++) {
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
            resetProps(scrollingElement, props);
        }
    };
}
