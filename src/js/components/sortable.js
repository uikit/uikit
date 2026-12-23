import {
    $,
    $$,
    addClass,
    append,
    attr,
    children,
    clamp,
    css,
    dimensions,
    getEventPos,
    height,
    index,
    isTag,
    offsetViewport,
    parent,
    pointerDown,
    pointInRect,
    remove,
    removeClass,
    resetProps,
    scrollParents,
    toggleClass,
    trigger,
} from 'uikit-util';
import Animate, { animate, animating } from '../mixin/animate';
import Class from '../mixin/class';
import { drag } from '../mixin/internal/drag';

export default {
    mixins: [Class, Animate],

    props: {
        group: [String, false],
        threshold: [Number, 5],
        clsItem: [String, 'uk-sortable-item'],
        clsPlaceholder: [String, 'uk-sortable-placeholder'],
        clsDrag: [String, 'uk-sortable-drag'],
        clsDragState: [String, 'uk-drag'],
        clsNoDrag: [String, 'uk-sortable-nodrag'],
        clsEmpty: [String, 'uk-sortable-empty'],
        clsCustom: [String, ''],
        handle: [String, false],
    },

    connected() {
        // An aborted drag does not call `end`
        this.$scope.add(() => end(this));
    },

    events: {
        name: pointerDown,
        passive: false,
        handler(e) {
            init(this, e);
        },
    },

    computed: {
        target: (_, $el) => ($el.tBodies || [$el])[0],

        items() {
            return children(this.target);
        },

        isEmpty() {
            return !this.items.length;
        },

        handles({ handle }, $el) {
            return handle ? $$(handle, $el) : this.items;
        },
    },

    watch: {
        isEmpty(empty) {
            toggleClass(this.target, this.clsEmpty, empty);
        },

        handles(handles, prev) {
            const props = { touchAction: 'none', userSelect: 'none' };
            resetProps(prev, props);
            css(handles, props);
        },
    },

    update: {
        write() {
            const { drag } = this;

            if (!drag || !parent(drag.placeholder)) {
                return;
            }

            sort(this);

            // Write after the layout reads above
            css(drag.el, {
                top: drag.pos.y - drag.offsetTop,
                left: drag.pos.x - drag.offsetLeft,
            });
        },

        events: ['move'],
    },
};

function init(instance, e) {
    const { target } = e;
    const placeholder = instance.items.find((el) => el.contains(target));
    const handle = instance.handle ? target.closest(instance.handle) : null;

    if (!placeholder || target.closest(`.${instance.clsNoDrag}`) || (instance.handle && !handle)) {
        return;
    }

    const state = { placeholder, pos: getEventPos(e) };
    const tracked = drag(e, instance.$el, {
        threshold: instance.threshold,
        handle,
        selectable: false,
        // Scroll parents scroll while dragging near their edges
        cancelOnScroll: false,
        axes: ['x', 'y'],
        inertia: 0,
        scope: instance.$scope,
        move: (deltaX, deltaY) => move(instance, state, deltaX, deltaY),
        end: () => end(instance),
    });

    if (!tracked) {
        return;
    }

    // Keeps parent components from dragging too
    e.preventDefault();

    if (!instance.threshold) {
        move(instance, state, 0, 0);
    }
}

function start(instance, state) {
    const { placeholder, pos } = state;
    const el = appendDrag(instance.$container, placeholder);
    const { left, top } = dimensions(placeholder);
    instance.drag = Object.assign(state, {
        el,
        offsetLeft: pos.x - left,
        offsetTop: pos.y - top,
        touched: new Set([instance]),
    });
    // Used by event listeners, also after the drag
    instance.origin = { index: index(placeholder) };

    addClass(el, instance.clsDrag, instance.clsCustom);
    addClass(placeholder, instance.clsPlaceholder);
    addClass(instance.items, instance.clsItem);
    addClass(document.documentElement, instance.clsDragState);

    trackScroll(instance);

    trigger(instance.$el, 'start', [instance, placeholder]);
}

function move(instance, state, deltaX, deltaY) {
    state.pos.x += deltaX;
    state.pos.y += deltaY;

    if (!instance.drag) {
        start(instance, state);
    }

    instance.$emit('move');
}

function end(instance) {
    const { drag, origin } = instance;

    if (!drag) {
        return;
    }

    // Listeners may disconnect the component
    instance.drag = null;

    const { el, placeholder, touched } = drag;

    const sortable = getSortable(instance, placeholder);

    if (instance === sortable) {
        if (origin.index !== index(placeholder)) {
            trigger(instance.$el, 'moved', [instance, placeholder]);
        }
    } else if (sortable) {
        trigger(sortable.$el, 'added', [sortable, placeholder]);
        trigger(instance.$el, 'removed', [instance, placeholder]);
    }

    trigger(instance.$el, 'stop', [instance, placeholder]);

    remove(el);

    // Items may have classes of any list they were dragged through
    const classes = [...touched].flatMap(({ clsPlaceholder, clsItem }) => [
        clsPlaceholder,
        clsItem,
    ]);
    for (const { items } of touched) {
        removeClass(items, ...classes);
    }
    removeClass(document.documentElement, instance.clsDragState);
}

function insertItem(instance, element, target) {
    addClass(instance.items, instance.clsItem);

    const previous = target ? target.previousElementSibling : instance.target.lastElementChild;
    if (previous !== element) {
        animate(
            instance,
            () => instance.target.insertBefore(element, target || null),
            instance.target,
            element,
        );
    }
}

function removeItem(instance, element) {
    if (instance.target.contains(element)) {
        animate(instance, () => remove(element), instance.target, element);
    }
}

function getSortable(instance, element) {
    do {
        const sortable = instance.$getComponent(element, 'sortable');

        if (
            sortable &&
            (sortable === instance ||
                (instance.group !== false && sortable.group === instance.group))
        ) {
            return sortable;
        }
    } while ((element = parent(element)));
}

function sort(instance) {
    const { drag } = instance;
    const { pos, placeholder, moved } = drag;
    const sortable = getSortable(instance, document.elementFromPoint(pos.x, pos.y));

    if (!sortable) {
        return;
    }

    const { items } = sortable;

    // Wait for the animation of a previous move
    if (animating(sortable.target)) {
        return;
    }

    const target = items.find((item) => pointInRect(pos, dimensions(item)));

    if (items.length && (!target || target === placeholder)) {
        return;
    }

    const previous = getSortable(instance, placeholder);
    const insertTarget =
        target &&
        findInsertTarget(
            sortable.target,
            target,
            placeholder,
            pos,
            sortable === previous && moved !== target,
        );

    if (insertTarget === placeholder) {
        return;
    }

    if (sortable !== previous) {
        if (previous) {
            removeItem(previous, placeholder);
        }
        drag.moved = target;
    } else {
        drag.moved = null;
    }

    insertItem(sortable, placeholder, insertTarget);

    drag.touched.add(sortable);
}

function trackScroll(instance) {
    const { drag } = instance;
    const { pos } = drag;
    let last = performance.now();
    // Sub-pixel distance lost as browsers round `scrollTop`
    let rest = 0;
    const step = (now) => {
        if (instance.drag !== drag) {
            return;
        }

        requestAnimationFrame(step);

        let { x, y } = pos;
        y += document.scrollingElement.scrollTop;

        const dist = (now - last) * 0.3;
        last = now;

        scrollParents(document.elementFromPoint(x, pos.y))
            .reverse()
            .some((scrollEl) => {
                const { scrollTop, scrollHeight } = scrollEl;
                const { top, bottom, height } = offsetViewport(scrollEl);

                let scroll;
                if (top < y && top + 35 > y) {
                    scroll = scrollTop - dist + rest;
                } else if (bottom > y && bottom - 35 < y) {
                    scroll = scrollTop + dist + rest;
                } else {
                    return;
                }

                const clamped = clamp(scroll, 0, scrollHeight - height);
                scrollEl.scrollTop = clamped;
                rest = clamped - scrollEl.scrollTop;

                // At the edge, continue with the outer scroll parent
                return clamped === scroll || scrollEl.scrollTop !== scrollTop;
            });
    };
    requestAnimationFrame(step);
}

function appendDrag(container, element) {
    let clone;
    if (isTag(element, 'li', 'tr')) {
        clone = $('<div>');
        append(clone, element.cloneNode(true).children);
        for (const attribute of element.getAttributeNames()) {
            attr(clone, attribute, element.getAttribute(attribute));
        }
    } else {
        clone = element.cloneNode(true);
    }

    append(container, clone);

    css(clone, 'margin', '0', 'important');
    css(clone, {
        boxSizing: 'border-box',
        width: element.offsetWidth,
        height: element.offsetHeight,
        padding: css(element, 'padding'),
    });

    height(clone.firstElementChild, height(element.firstElementChild));

    return clone;
}

function findInsertTarget(list, target, placeholder, point, sameList) {
    const rect = dimensions(target);
    if (!sameList) {
        const horizontal = isHorizontal(list);
        const [pointerPos, startProp, lengthProp] = horizontal
            ? [point.x, 'left', 'width']
            : [point.y, 'top', 'height'];

        // In RTL, the next sibling is on the left
        const before = pointerPos < rect[startProp] + rect[lengthProp] / 2;
        return before !== (horizontal && css(list, 'direction') === 'rtl')
            ? target
            : target.nextElementSibling;
    }

    const placeholderRect = dimensions(placeholder);
    const sameRow = linesIntersect(
        [rect.top, rect.bottom],
        [placeholderRect.top, placeholderRect.bottom],
    );

    const [pointerPos, lengthProp, startProp, endProp] = sameRow
        ? [point.x, 'width', 'left', 'right']
        : [point.y, 'height', 'top', 'bottom'];

    const farEdge = rect[placeholderRect[startProp] < rect[startProp] ? endProp : startProp];
    if (Math.abs(pointerPos - farEdge) > placeholderRect[lengthProp]) {
        return placeholder;
    }

    return index(placeholder) < index(target) ? target.nextElementSibling : target;
}

function isHorizontal(list) {
    const rects = children(list).map(dimensions);

    if (rects.length === 1) {
        // Would a second item of the same width fit beside it?
        const { display, flexDirection } = css(list, ['display', 'flexDirection']);
        return (
            /flex|grid/.test(display) &&
            !flexDirection.startsWith('column') &&
            Math.round(rects[0].width * 2) <= Math.round(dimensions(list).width)
        );
    }

    return rects.some((rectA, i) =>
        rects
            .slice(i + 1)
            .some((rectB) => !linesIntersect([rectA.left, rectA.right], [rectB.left, rectB.right])),
    );
}

// Ignore subpixel overlaps, e.g. thirds in Firefox
function linesIntersect(lineA, lineB) {
    return lineA[1] - lineB[0] > 1 && lineB[1] - lineA[0] > 1;
}
