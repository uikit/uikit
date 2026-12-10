import {
    $,
    $$,
    addClass,
    append,
    assign,
    attr,
    before,
    children,
    clamp,
    css,
    dimensions,
    getEventPos,
    height,
    index,
    isInput,
    isTag,
    off,
    offsetViewport,
    on,
    parent,
    pointerCancel,
    pointerDown,
    pointerMove,
    pointerUp,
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

const pointerEnd = [pointerUp, pointerCancel];

export default {
    mixins: [Class, Animate],

    props: {
        group: String,
        threshold: Number,
        clsItem: String,
        clsPlaceholder: String,
        clsDrag: String,
        clsDragState: String,
        clsBase: String,
        clsNoDrag: String,
        clsEmpty: String,
        clsCustom: String,
        handle: String,
    },

    data: {
        group: false,
        threshold: 5,
        clsItem: 'uk-sortable-item',
        clsPlaceholder: 'uk-sortable-placeholder',
        clsDrag: 'uk-sortable-drag',
        clsDragState: 'uk-drag',
        clsBase: 'uk-sortable',
        clsNoDrag: 'uk-sortable-nodrag',
        clsEmpty: 'uk-sortable-empty',
        clsCustom: '',
        handle: false,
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

    update: [
        {
            write() {
                if (!this.drag || !parent(this.placeholder)) {
                    return;
                }

                const { x, y } = this.pos;
                const { placeholder } = this;

                const sortable = this.getSortable(document.elementFromPoint(x, y));

                if (!sortable) {
                    return;
                }

                const { items } = sortable;

                // Wait for the slide or fade animation of a previous move
                if (animating(sortable.target)) {
                    return;
                }

                const target = findTarget(items, { x, y });

                if (items.length && (!target || target === placeholder)) {
                    return;
                }

                const previous = this.getSortable(placeholder);
                const insertTarget = findInsertTarget(
                    sortable.target,
                    target,
                    placeholder,
                    { x, y },
                    sortable === previous && this.moved !== target,
                );

                if (insertTarget === false || insertTarget === placeholder) {
                    return;
                }

                if (sortable !== previous) {
                    previous.remove(placeholder);
                    this.moved = target;
                } else {
                    this.moved = null;
                }

                sortable.insert(placeholder, insertTarget);

                this.touched.add(sortable);
            },

            events: ['move'],
        },
        {
            // Position the drag element after the layout reads above (it has `pointer-events: none`)
            write() {
                const { drag, pos, origin } = this;
                if (drag && parent(this.placeholder)) {
                    css(drag, { top: pos.y - origin.offsetTop, left: pos.x - origin.offsetLeft });
                }
            },

            events: ['move'],
        },
    ],

    methods: {
        init(e) {
            const { target, button, defaultPrevented } = e;
            const placeholder = this.items.find((el) => el.contains(target));

            if (
                !placeholder ||
                defaultPrevented ||
                button > 0 ||
                isInput(target) ||
                target.closest(`.${this.clsNoDrag}`) ||
                (this.handle && !target.closest(this.handle))
            ) {
                return;
            }

            e.preventDefault();

            this.pos = getEventPos(e);
            this.touched = new Set([this]);
            this.placeholder = placeholder;
            this.origin = { target, index: index(placeholder), ...this.pos };

            on(document, pointerMove, this.move);
            on(document, pointerEnd, this.end);

            if (!this.threshold) {
                this.start(e);
            }
        },

        start(e) {
            this.drag = appendDrag(this.$container, this.placeholder);
            const { left, top } = dimensions(this.placeholder);
            assign(this.origin, { offsetLeft: this.pos.x - left, offsetTop: this.pos.y - top });

            addClass(this.drag, this.clsDrag, this.clsCustom);
            addClass(this.placeholder, this.clsPlaceholder);
            addClass(this.items, this.clsItem);
            addClass(document.documentElement, this.clsDragState);

            trigger(this.$el, 'start', [this, this.placeholder]);

            trackScroll(this.pos);

            this.move(e);
        },

        move(e) {
            assign(this.pos, getEventPos(e));

            if (
                !this.drag &&
                (Math.abs(this.pos.x - this.origin.x) > this.threshold ||
                    Math.abs(this.pos.y - this.origin.y) > this.threshold)
            ) {
                this.start(e);
            }
            this.$emit('move');
        },

        end() {
            off(document, pointerMove, this.move);
            off(document, pointerEnd, this.end);

            if (!this.drag) {
                return;
            }

            untrackScroll();

            const sortable = this.getSortable(this.placeholder);

            if (this === sortable) {
                if (this.origin.index !== index(this.placeholder)) {
                    trigger(this.$el, 'moved', [this, this.placeholder]);
                }
            } else {
                trigger(sortable.$el, 'added', [sortable, this.placeholder]);
                trigger(this.$el, 'removed', [this, this.placeholder]);
            }

            trigger(this.$el, 'stop', [this, this.placeholder]);

            remove(this.drag);
            this.drag = this.moved = null;

            // Items may carry the classes of any list they were dragged through
            const classes = [...this.touched].flatMap(({ clsPlaceholder, clsItem }) => [
                clsPlaceholder,
                clsItem,
            ]);
            for (const { items } of this.touched) {
                removeClass(items, ...classes);
            }
            this.touched = null;
            removeClass(document.documentElement, this.clsDragState);
        },

        insert(element, target) {
            addClass(this.items, this.clsItem);

            if (target && target.previousElementSibling !== element) {
                this.animate(() => before(target, element), this.target, element);
            } else if (!target && this.target.lastElementChild !== element) {
                this.animate(() => append(this.target, element), this.target, element);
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

let trackFrame;
function trackScroll(pos) {
    let last = performance.now();
    // Sub-pixel scroll distance dropped by browsers rounding `scrollTop`
    let rest = 0;
    const step = (now) => {
        trackFrame = requestAnimationFrame(step);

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

                // Hand over to the outer scroll parent once the edge is reached
                return clamped === scroll || scrollEl.scrollTop !== scrollTop;
            });
    };
    trackFrame = requestAnimationFrame(step);
}

function untrackScroll() {
    cancelAnimationFrame(trackFrame);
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

function findTarget(items, point) {
    return items.find((item) => pointInRect(point, dimensions(item)));
}

function findInsertTarget(list, target, placeholder, point, sameList) {
    if (!children(list).length) {
        return;
    }

    const rect = dimensions(target);
    if (!sameList) {
        const horizontal = isHorizontal(list);
        const [pointerPos, startProp, lengthProp] = horizontal
            ? [point.x, 'left', 'width']
            : [point.y, 'top', 'height'];

        // In RTL, the next sibling of a horizontal item is on its left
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

    const diff =
        placeholderRect[lengthProp] < rect[lengthProp]
            ? rect[lengthProp] - placeholderRect[lengthProp]
            : 0;

    if (placeholderRect[startProp] < rect[startProp]) {
        if (diff && pointerPos < rect[startProp] + diff) {
            return false;
        }

        return target.nextElementSibling;
    }

    if (diff && pointerPos > rect[endProp] - diff) {
        return false;
    }

    return target;
}

function isHorizontal(list) {
    const rects = children(list).map(dimensions);

    if (rects.length === 1) {
        // A second item of the same width would fit beside it in a flex row or grid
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

// Ignore subpixel overlaps from rounded layouts, e.g. thirds in Firefox
function linesIntersect(lineA, lineB) {
    return lineA[1] - lineB[0] > 1 && lineB[1] - lineA[0] > 1;
}
