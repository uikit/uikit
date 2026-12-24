import {
    $$,
    addClass,
    append,
    attr,
    css,
    hasClass,
    includes,
    isTouch,
    matches,
    observeResize,
    observeViewportResize,
    offset,
    offsetViewport,
    on,
    once,
    overflowParents,
    parent,
    pick,
    pointerEnter,
    pointerLeave,
    query,
    removeClass,
} from 'uikit-util';
import { defineEvents, selfEvent } from '../api/events';
import { generateId } from '../api/instance';
import Class from '../mixin/class';
import Container from '../mixin/container';
import {
    isHashTargetOutside,
    maybeDefaultPreventClick,
    onOutsidePointer,
    onParentScroll,
    selFocusVisible,
} from '../mixin/event';
import Position, {
    commonScrollParents,
    dirs,
    getPositionArea,
    storeScrollPosition,
} from '../mixin/position';
import Togglable from '../mixin/togglable';
import { addLayer } from '../util/layer';
import { createScope } from '../util/scope';
import { preventBackgroundScroll } from '../util/scroll';
import { MouseTracker } from './internal/mouse-tracker';

let active;

export default {
    mixins: [Class, Container, Position, Togglable],

    args: 'pos',

    props: {
        mode: ['list', ['click', 'hover']],
        toggle: [Boolean, '- *'],
        boundary: [Boolean, false],
        boundaryX: [Boolean, false],
        boundaryY: [Boolean, false],
        target: [Boolean, false],
        targetX: [Boolean, false],
        targetY: [Boolean, false],
        stretch: [Boolean, false],
        delayShow: [Number, 0],
        delayHide: [Number, 800],
        autoUpdate: [Boolean, true],
        animateOut: [Boolean, false],
        bgScroll: [Boolean, true],
        closeOnScroll: [Boolean, false],
    },

    data: {
        animation: ['uk-animation-fade'],
        cls: 'uk-open',
        container: false,
        selClose: '.uk-drop-close',
    },

    computed: {
        boundary({ boundary, boundaryX, boundaryY }, $el) {
            return [
                query(boundaryX || boundary, $el) || window,
                query(boundaryY || boundary, $el) || window,
            ];
        },

        target({ target, targetX, targetY }, $el) {
            targetX ||= target || this.targetEl;
            targetY ||= target || this.targetEl;

            return [
                targetX === true ? window : query(targetX, $el),
                targetY === true ? window : query(targetY, $el),
            ];
        },
    },

    created() {
        this.tracker = new MouseTracker();
    },

    connected() {
        addClass(this.$el, 'uk-drop');

        if (this.toggle && !this.targetEl) {
            this.targetEl = createToggleComponent(this);
        }
        attr(this.targetEl, 'aria-expanded', false);

        this._style = pick(this.$el.style, ['width', 'height']);
    },

    beforeDisconnect() {
        if (!this.$el.isConnected || isActive(this)) {
            this.hide(false, false);
        }
        css(this.$el, this._style);
    },

    events: [
        {
            name: 'click',

            delegate: ({ selClose }) => selClose,

            handler(e) {
                maybeDefaultPreventClick(e);
                this.hide(false);
            },
        },

        {
            name: 'click',

            delegate: () => 'a[href*="#"]',

            handler(e) {
                if (isHashTargetOutside(e, this.$el)) {
                    this.hide(false);
                }
            },
        },

        {
            name: 'beforescroll',

            handler() {
                this.hide(false);
            },
        },

        {
            name: `${pointerEnter} focusin`,

            filter: ({ mode }) => includes(mode, 'hover'),

            handler(e) {
                if (!isTouch(e)) {
                    clearTimers(this);
                }
            },
        },

        {
            name: pointerLeave,

            filter: ({ mode }) => includes(mode, 'hover'),

            handler(e) {
                if (!isTouch(e) && e.relatedTarget && !matches(this.$el, selFocusVisible)) {
                    this.hide();
                }
            },
        },

        ...defineEvents(selfEvent, {
            toggle(e, toggle) {
                e.preventDefault();

                if (this.isToggled()) {
                    this.hide(false);
                } else {
                    this.show(toggle?.$el, false);
                }
            },

            toggleshow(e, toggle) {
                e.preventDefault();
                this.show(toggle?.$el);
            },

            togglehide(e) {
                e.preventDefault();
                // Ignore the focus of a clicked link or button
                if (!matches(this.$el, `${selFocusVisible},:hover`)) {
                    this.hide();
                }
            },

            toggled(e, toggled) {
                if (toggled) {
                    clearTimers(this);
                    position(this);
                }
            },

            show() {
                active = this;

                this.tracker.init();
                attr(this.targetEl, 'aria-expanded', true);
                setAriaOwns(this);

                const scope = createScope().add(
                    ...listenForResize(this),
                    addLayer(this.$el, (e) => closeOnEscape(this, e)),
                    listenForFocusClose(this),
                    listenForBackgroundClose(this),
                    this.autoUpdate && listenForScroll(this),
                    this.closeOnScroll && listenForScrollClose(this),
                );

                once(this.$el, 'hide', scope.dispose, { self: true });

                if (!this.bgScroll) {
                    once(this.$el, 'hidden', preventBackgroundScroll(this.$el), { self: true });
                }
            },

            beforehide() {
                clearTimers(this);
            },
        }),

        {
            name: 'hide',

            handler({ target }) {
                if (this.$el !== target) {
                    active =
                        active === null && this.$el.contains(target) && this.isToggled()
                            ? this
                            : active;
                    return;
                }

                active = isActive(this) ? null : active;
                this.tracker.cancel();
                attr(this.targetEl, 'aria-expanded', false);
                attr(parent(this.targetEl), 'aria-owns', null);
            },
        },
    ],

    update: {
        write() {
            if (this.isToggled() && !hasClass(this.$el, this.clsEnter)) {
                position(this);
            }
        },
    },

    methods: {
        show(target = this.targetEl, delay = true) {
            if (this.isToggled() && target && this.targetEl && target !== this.targetEl) {
                this.hide(false, false);
            }

            this.targetEl = target;
            this.target = undefined; // reset cached value

            clearTimers(this);

            if (isActive(this)) {
                return;
            }

            if (active) {
                if (delay && isDelaying(active)) {
                    this.showTimer = setTimeout(() => matches(target, ':hover') && this.show(), 10);
                    return;
                }

                let prev;
                while (active && prev !== active && !active.$el.contains(this.$el)) {
                    prev = active;
                    active.hide(false, false);
                }

                // Hiding a nested drop reactivates this one
                if (isActive(this)) {
                    return;
                }
                delay = false;
            }

            if (this.container && parent(this.$el) !== this.container) {
                append(this.container, this.$el);
            }

            // Lets isToggled() detect the show during delayShow
            addClass(this.$el, this.clsEnter);

            this.showTimer = setTimeout(
                () => {
                    this.toggleElement(this.$el, true);
                    // `beforeshow` was prevented
                    if (!isActive(this)) {
                        removeClass(this.$el, this.clsEnter);
                    }
                },
                (delay && this.delayShow) || 0,
            );
        },

        hide(delay = true, animate = true) {
            const hide = () => {
                // Show may be canceled during its delay
                removeClass(this.$el, this.clsEnter);
                this.toggleElement(this.$el, false, this.animateOut && animate);
            };

            clearTimers(this);

            this.isDelayedHide = delay;

            if (delay && isDelaying(this)) {
                this.hideTimer = setTimeout(this.hide, 50);
            } else if (delay && this.delayHide) {
                this.hideTimer = setTimeout(hide, this.delayHide);
            } else {
                hide();
            }
        },
    },
};

function clearTimers(drop) {
    clearTimeout(drop.showTimer);
    clearTimeout(drop.hideTimer);
    drop.showTimer = null;
    drop.hideTimer = null;
}

export function isActive(drop) {
    return active === drop;
}

export function isDelaying(drop) {
    return [drop.$el, ...$$('.uk-drop', drop.$el)].some((el) => drop.tracker.movesTo(el));
}

function position(drop) {
    const restoreScrollPosition = storeScrollPosition(drop.$el);

    removeClass(drop.$el, 'uk-drop-stack');
    css(drop.$el, drop._style);

    // Prevent the unpositioned element from causing scrollbars
    drop.$el.hidden = true;

    const viewportOffset = drop.getViewportOffset(drop.$el);
    const [scrollElement] = commonScrollParents(drop.$el, drop.target[0]);
    const maxWidth = offsetViewport(scrollElement).width - 2 * viewportOffset;

    const main = drop.axis === 'x' ? 0 : 1;
    const cross = 1 - main;
    const stretches = (i) => includes([dirs[i][1], true], drop.stretch);

    // Measured while hidden
    const getArea = (i) => getPositionArea(drop, drop.$el, drop.target, drop.boundary, i);
    const area = stretches(main) && getArea(main);

    if (stretches(cross)) {
        const [prop, axis, start, end] = dirs[cross];
        const crossArea = getArea(cross);
        css(drop.$el, {
            [prop]: Math.max(0, crossArea[end] - crossArea[start]),
            [`overflow-${axis}`]: 'auto',
        });
    }

    drop.$el.hidden = false;

    css(drop.$el, 'maxWidth', '');

    if (drop.$el.offsetWidth > maxWidth) {
        addClass(drop.$el, 'uk-drop-stack');
    }

    css(drop.$el, 'maxWidth', maxWidth);

    const place = () => drop.positionAt(drop.$el, drop.target, drop.boundary)[0];

    // Fill the space between target and area on the side the drop landed
    const fill = () => {
        const [prop, axis, start, end] = dirs[main];
        const targetOffset = offset(drop.target[main]);
        const elOffset = offset(drop.$el);

        const size =
            targetOffset[start] > elOffset[start]
                ? targetOffset[drop.inset ? end : start] - area[start]
                : area[end] - targetOffset[drop.inset ? start : end];

        css(drop.$el, {
            [prop]: size - Math.abs(drop.getPositionOffset()),
            [`overflow-${axis}`]: 'auto',
        });

        return place();
    };

    const side = place();

    // Fill again if the drop switches sides with its new size
    if (area && fill() !== side) {
        fill();
    }

    restoreScrollPosition();
}

function createToggleComponent(drop) {
    const target = drop.$el;
    const el = query(drop.toggle, target);

    if (el) {
        drop.$create('toggle', el, { target, mode: drop.mode });

        target.id = generateId(drop, target);
        attr(el, 'aria-controls', target.id);
    }

    return el;
}

function setAriaOwns({ targetEl, $el }) {
    const owner = parent(targetEl);
    if (owner && !owner.contains($el)) {
        attr(owner, 'aria-owns', $el.id);
    }
}

function listenForResize(drop) {
    const update = () => drop.$emit();
    const parents = [drop.$el, ...drop.target].flatMap(overflowParents);
    return [observeViewportResize(update), observeResize(parents.concat(drop.target), update)];
}

function listenForScroll(drop) {
    return onParentScroll([drop.$el, ...drop.target], () => drop.$emit());
}

function closeOnEscape(drop, e) {
    e.preventDefault();

    // Focus before hiding, a toggle with `focus` mode would show the drop again otherwise
    if (matches(drop.$el, ':focus-within')) {
        drop.targetEl?.focus();
    }

    drop.hide(false);
}

function listenForScrollClose(drop) {
    return onParentScroll([drop.$el, ...drop.target], () => drop.hide(false));
}

function listenForFocusClose(drop) {
    return on(document, 'focusin', ({ target }) => {
        // Pointer presses are handled by `listenForBackgroundClose`
        if (
            matches(target, ':focus-visible') &&
            !drop.$el.contains(target) &&
            !drop.targetEl?.contains(target)
        ) {
            drop.hide(false);
        }
    });
}

function listenForBackgroundClose(drop) {
    return onOutsidePointer(
        (target) => {
            if (!drop.targetEl?.contains(target)) {
                drop.hide(false);
            }
        },
        (target) => !drop.$el.contains(target),
    );
}
