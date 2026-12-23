import {
    $,
    $$,
    addClass,
    after,
    createAnimation,
    css,
    hasClass,
    height,
    includes,
    isRtl,
    isVisible,
    matches,
    observeResize,
    offset,
    on,
    once,
    parents,
    pointerEnter,
    pointerLeave,
    pointerMove,
    query,
    remove,
    selFocusable,
    toFloat,
} from 'uikit-util';
import { defineEvents } from '../api/events';
import Class from '../mixin/class';
import Container from '../mixin/container';
import { isTransition } from '../mixin/togglable';
import { keyMap } from '../util/keys';
import { createScope } from '../util/scope';
import { isActive, isDelaying } from './drop';

const clipTransition = createAnimation();

const dropbarEvent = {
    el: ({ dropContainer }) => dropContainer,
    filter: ({ dropbar }) => dropbar,
};

export default {
    mixins: [Class, Container],

    props: {
        align: [String, isRtl ? 'right' : 'left'],
        boundary: [Boolean, true],
        dropbar: [Boolean, false],
        dropbarAnchor: [Boolean, false],
        duration: [Number, 200],
        mode: Boolean,
        offset: Boolean,
        stretch: Boolean,
        delayShow: [Boolean, 160],
        delayHide: Boolean,
        target: Boolean,
        targetX: Boolean,
        targetY: Boolean,
        animation: Boolean,
        animateOut: Boolean,
        closeOnScroll: Boolean,
    },

    data: {
        clsDrop: 'uk-dropdown',
        clsDropbar: 'uk-dropnav-dropbar',
        flip: true,
        container: false,
        selNavItem: '> li > a, > li > button, > ul > li > a, > ul > li > button',
    },

    computed: {
        dropbarAnchor: ({ dropbarAnchor }, $el) => query(dropbarAnchor, $el) || $el,

        dropbar({ dropbar }) {
            if (!dropbar) {
                return null;
            }

            dropbar =
                this._dropbar || query(dropbar, this.$el) || $(`+ .${this.clsDropbar}`, this.$el);

            return dropbar || (this._dropbar = $('<div>'));
        },

        dropContainer(_, $el) {
            return this.container || $el;
        },

        dropdowns({ clsDrop }, $el) {
            const dropdowns = $$(`.${clsDrop}`, $el);

            if (this.dropContainer !== $el) {
                for (const el of $$(`.${clsDrop}`, this.dropContainer)) {
                    const target = this.getDropdown(el)?.targetEl;
                    if (!includes(dropdowns, el) && target && this.$el.contains(target)) {
                        dropdowns.push(el);
                    }
                }
            }

            return dropdowns;
        },

        items({ selNavItem }, $el) {
            return $$(selNavItem, $el);
        },
    },

    watch: {
        dropbar(dropbar) {
            addClass(
                dropbar,
                'uk-dropbar',
                'uk-dropbar-top',
                this.clsDropbar,
                `uk-${this.$options.name}-dropbar`,
            );
        },

        dropdowns() {
            this.initializeDropdowns();
        },
    },

    connected() {
        this.initializeDropdowns();

        this.$scope.add(preventInitialPointerEnter(this.$el), () => {
            this._observer?.disconnect();
            remove(this._dropbar);
            delete this._dropbar;
        });
    },

    events: [
        {
            name: 'mouseover',

            delegate: ({ selNavItem }) => selNavItem,

            handler({ current }) {
                const active = this.getActive();
                if (
                    active &&
                    includes(active.mode, 'hover') &&
                    active.targetEl &&
                    !current.contains(active.targetEl) &&
                    !isDelaying(active)
                ) {
                    active.hide(false);
                }
            },
        },

        {
            name: 'keydown',

            self: true,

            delegate: ({ selNavItem }) => selNavItem,

            handler(e) {
                if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) {
                    return;
                }

                const { current, keyCode, shiftKey } = e;
                const active = this.getActive();

                if (keyCode === keyMap.ESC && active) {
                    closeDropdown(e, active);
                    return;
                }

                if (active?.targetEl === current && keyCode === keyMap.TAB && !shiftKey) {
                    const [first] = getFocusableElements(active.$el);
                    if (first) {
                        e.preventDefault();
                        first.focus();
                    }
                }
            },
        },

        {
            name: 'keydown',

            el: ({ dropContainer }) => dropContainer,

            delegate: ({ clsDrop }) => `.${clsDrop}`,

            handler(e) {
                if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) {
                    return;
                }

                const { current, keyCode, target } = e;

                const active = this.getActive();
                if (!active || active.$el !== current) {
                    return;
                }

                if (keyCode === keyMap.ESC) {
                    closeDropdown(e, active);
                    return;
                }

                if (keyCode !== keyMap.TAB) {
                    return;
                }

                const elements = getFocusableElements(current);
                if (target === elements.at(e.shiftKey ? 0 : -1)) {
                    active.targetEl.focus();
                    if (e.shiftKey) {
                        e.preventDefault();
                    } else {
                        // Continue native Tab navigation after the toggle
                        active.hide(false, false);
                    }
                }
            },
        },

        {
            name: 'mouseleave',

            el: ({ dropbar }) => dropbar,

            filter: ({ dropbar }) => dropbar,

            handler() {
                const active = this.getActive();

                if (
                    active &&
                    includes(active.mode, 'hover') &&
                    !this.dropdowns.some((el) => matches(el, ':hover'))
                ) {
                    active.hide();
                }
            },
        },

        ...defineEvents(dropbarEvent, {
            beforeshow({ target }) {
                if (!this.isDropbarDrop(target)) {
                    return;
                }

                if (this.dropbar.previousElementSibling !== this.dropbarAnchor) {
                    after(this.dropbarAnchor, this.dropbar);
                }

                addClass(target, `${this.clsDrop}-dropbar`);
            },

            show({ target }) {
                if (!this.isDropbarDrop(target)) {
                    return;
                }

                const drop = this.getDropdown(target);
                const adjustHeight = () => {
                    const maxBottom = Math.max(
                        ...[...parents(target, `.${this.clsDrop}`), target].map(
                            (el) => offset(el).bottom,
                        ),
                    );

                    offset(this.dropbar, {
                        left: offset(this.dropbar).left,
                        top: this.getDropbarOffset(drop.getPositionOffset()),
                    });
                    this.transitionTo(
                        maxBottom - offset(this.dropbar).top + toFloat(css(target, 'marginBottom')),
                        target,
                    );
                };
                this._observer?.disconnect();
                this._observer = observeResize([drop.$el, ...drop.target], adjustHeight);
                adjustHeight();
            },

            beforehide(e) {
                const active = this.getActive();

                if (
                    matches(this.dropbar, ':hover') &&
                    active?.$el === e.target &&
                    this.isDropbarDrop(active.$el) &&
                    includes(active.mode, 'hover') &&
                    active.isDelayedHide &&
                    !this.items.some(
                        (el) => active.targetEl !== el && matches(el, ':focus-visible'),
                    )
                ) {
                    e.preventDefault();
                }
            },

            hide({ target }) {
                if (!this.isDropbarDrop(target)) {
                    return;
                }

                this._observer?.disconnect();
                clipTransition.cancel(target);

                const active = this.getActive();

                if (!active || active.$el === target) {
                    this.transitionTo(0);
                }
            },
        }),
    ],

    methods: {
        getActive() {
            return this.dropdowns.map(this.getDropdown).find((drop) => drop && isActive(drop));
        },

        transitionTo(newHeight, el) {
            const { dropbar, duration } = this;
            const oldHeight = height(dropbar);

            // The CSS transition continues from the current height
            css(dropbar, 'transitionDuration', `${duration}ms`);
            height(dropbar, newHeight);

            if (oldHeight >= newHeight || !el) {
                return;
            }

            // Clip at the edge of the dropbar, in the dropdown's coordinates
            const top = offset(el).top - offset(dropbar).top;
            const clipAt = (height) =>
                `polygon(0 0,100% 0,100% ${height - top}px,0 ${height - top}px)`;

            return clipTransition.play(
                el,
                [{ clipPath: clipAt(oldHeight) }, { clipPath: clipAt(newHeight) }],
                { duration },
            );
        },

        getDropdown(el) {
            return this.$getComponent(el, 'drop') || this.$getComponent(el, 'dropdown');
        },

        isDropbarDrop(el) {
            return includes(this.dropdowns, el) && hasClass(el, this.clsDrop);
        },

        getDropbarOffset(offsetTop) {
            const { $el, target, targetY } = this;
            const { top, height } = offset(query(targetY || target || $el, $el));
            return top + height + offsetTop;
        },

        initializeDropdowns() {
            const { animation, dropbar } = this.$props;
            this.$create(
                'drop',
                this.dropdowns.filter((el) => !this.getDropdown(el)),
                {
                    ...this.$props,
                    // The dropbar already reveals its dropdowns
                    animation: dropbar && isTransition(animation) ? false : animation,
                    flip: this.flip && !dropbar,
                    shift: true,
                    pos: `bottom-${this.align}`,
                    boundary: false,
                    boundaryX: this.boundary === true ? this.$el : this.boundary,
                },
            );
        },
    },
};

function closeDropdown(e, drop) {
    e.preventDefault();
    drop.hide(false);
    drop.targetEl?.focus();
}

function getFocusableElements(el) {
    return $$(selFocusable, el).filter(
        (el) =>
            el.tabIndex >= 0 &&
            !matches(el, ':disabled') &&
            !el.closest('[inert]') &&
            isVisible(el),
    );
}

// Prevents opening dropdowns on page load (Safari/Firefox)
function preventInitialPointerEnter(el) {
    const scope = createScope().add(
        once(el.ownerDocument, pointerMove, (e) => el.contains(e.target) || scope.dispose()),
        on(el, `mouseenter ${pointerEnter}`, (e) => e.stopPropagation(), true),
        on(el, `mouseleave ${pointerLeave}`, () => scope.dispose(), true),
    );
    return scope.dispose;
}
