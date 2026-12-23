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
import Animate, { animating } from '../mixin/animate';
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
        this.$scope.add(this.end);
    },

    events: {
        name: pointerDown,
        passive: false,
        handler(e) {
            this.init(e);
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
            if (!this.drag || !parent(this.placeholder)) {
                return;
            }

            sort(this);

            // Write after the layout reads above
            const { pos, origin } = this;
            css(this.drag, { top: pos.y - origin.offsetTop, left: pos.x - origin.offsetLeft });
        },

        events: ['move'],
    },

    methods: {
        init(e) {
            const { target } = e;
            const placeholder = this.items.find((el) => el.contains(target));
            const handle = this.handle ? target.closest(this.handle) : null;

            if (!placeholder || target.closest(`.${this.clsNoDrag}`) || (this.handle && !handle)) {
                return;
            }

            const tracked = drag(e, this.$el, {
                threshold: this.threshold,
                handle,
                selectable: false,
                // Scroll parents scroll while dragging near their edges
                cancelOnScroll: false,
                axes: ['x', 'y'],
                inertia: 0,
                scope: this.$scope,
                move: this.move,
                end: this.end,
            });

            if (!tracked) {
                return;
            }

            // Keeps parent components from dragging too
            e.preventDefault();

            this.pos = getEventPos(e);
            this.placeholder = placeholder;

            if (!this.threshold) {
                this.move(0, 0);
            }
        },

        start() {
            this.drag = appendDrag(this.$container, this.placeholder);
            const { left, top } = dimensions(this.placeholder);
            this.origin = {
                index: index(this.placeholder),
                offsetLeft: this.pos.x - left,
                offsetTop: this.pos.y - top,
            };
            this.touched = new Set([this]);

            addClass(this.drag, this.clsDrag, this.clsCustom);
            addClass(this.placeholder, this.clsPlaceholder);
            addClass(this.items, this.clsItem);
            addClass(document.documentElement, this.clsDragState);

            trackScroll(this);

            trigger(this.$el, 'start', [this, this.placeholder]);
        },

        move(deltaX, deltaY) {
            this.pos.x += deltaX;
            this.pos.y += deltaY;

            if (!this.drag) {
                this.start();
            }

            this.$emit('move');
        },

        end() {
            const { drag, origin, placeholder, touched } = this;

            if (!drag) {
                return;
            }

            // Listeners may disconnect the component
            this.drag = this.moved = this.touched = null;

            const sortable = this.getSortable(placeholder);

            if (this === sortable) {
                if (origin.index !== index(placeholder)) {
                    trigger(this.$el, 'moved', [this, placeholder]);
                }
            } else if (sortable) {
                trigger(sortable.$el, 'added', [sortable, placeholder]);
                trigger(this.$el, 'removed', [this, placeholder]);
            }

            trigger(this.$el, 'stop', [this, placeholder]);

            remove(drag);

            // Items may have classes of any list they were dragged through
            const classes = [...touched].flatMap(({ clsPlaceholder, clsItem }) => [
                clsPlaceholder,
                clsItem,
            ]);
            for (const { items } of touched) {
                removeClass(items, ...classes);
            }
            removeClass(document.documentElement, this.clsDragState);
        },

        insert(element, target) {
            addClass(this.items, this.clsItem);

            const previous = target ? target.previousElementSibling : this.target.lastElementChild;
            if (previous !== element) {
                this.animate(
                    () => this.target.insertBefore(element, target || null),
                    this.target,
                    element,
                );
            }
        },

        remove(element) {
            if (this.target.contains(element)) {
                this.animate(() => remove(element), this.target, element);
            }
        },

        getSortable(element) {
            do {
                const sortable = this.$getComponent(element, 'sortable');

                if (
                    sortable &&
                    (sortable === this || (this.group !== false && sortable.group === this.group))
                ) {
                    return sortable;
                }
            } while ((element = parent(element)));
        },
    },
};

function sort(instance) {
    const { pos, placeholder, moved } = instance;
    const sortable = instance.getSortable(document.elementFromPoint(pos.x, pos.y));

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

    const previous = instance.getSortable(placeholder);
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
        previous?.remove(placeholder);
        instance.moved = target;
    } else {
        instance.moved = null;
    }

    sortable.insert(placeholder, insertTarget);

    instance.touched.add(sortable);
}

function trackScroll(instance) {
    const { drag: current, pos } = instance;
    let last = performance.now();
    // Sub-pixel distance lost as browsers round `scrollTop`
    let rest = 0;
    const step = (now) => {
        if (instance.drag !== current) {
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
