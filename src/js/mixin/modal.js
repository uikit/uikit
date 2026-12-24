import {
    $,
    addClass,
    append,
    css,
    dimensions,
    includes,
    isFocusable,
    matches,
    on,
    once,
    parent,
    removeClass,
    toFloat,
} from 'uikit-util';
import { defineEvents, selfEvent } from '../api/events';
import { awaitAnimations, awaitFrame } from '../util/await';
import { addLayer } from '../util/layer';
import { createScope } from '../util/scope';
import { preventBackgroundScroll } from '../util/scroll';
import Class from './class';
import Container from './container';
import { isHashTargetOutside, maybeDefaultPreventClick, onOutsidePointer } from './event';
import Togglable from './togglable';

const active = [];

export default {
    mixins: [Class, Container, Togglable],

    props: {
        selPanel: String,
        selClose: String,
        escClose: [Boolean, true],
        bgClose: [Boolean, true],
        stack: [Boolean, false],
        role: [String, 'dialog'],
    },

    data: {
        cls: 'uk-open',
        overlay: true,
    },

    computed: {
        panel: ({ selPanel }, $el) => $(selPanel, $el),

        transitionElement() {
            return this.panel;
        },
    },

    connected() {
        const el = this.panel || this.$el;
        el.role = this.role;

        if (this.overlay) {
            el.ariaModal = true;
        }
    },

    beforeDisconnect() {
        if (includes(active, this)) {
            this.toggleElement(this.$el, false, false);
        }
    },

    events: [
        {
            name: 'click',

            delegate: ({ selClose }) => `${selClose},a[href*="#"]`,

            handler(e) {
                if (isHashTargetOutside(e, this.$el)) {
                    this.hide();
                } else if (matches(e.current, this.selClose)) {
                    maybeDefaultPreventClick(e);
                    this.hide();
                }
            },
        },

        ...defineEvents(selfEvent, {
            toggle(e, toggle) {
                if (e.defaultPrevented) {
                    return;
                }

                e.preventDefault();

                this.target = toggle?.$el;
                if (this.isToggled() === includes(active, this)) {
                    this.toggle();
                }
            },

            beforeshow(e) {
                if (includes(active, this)) {
                    // Still allow reversing a hide
                    if (this.isToggled()) {
                        e.preventDefault();
                    }
                    return;
                }

                if (!this.stack && active.length) {
                    e.preventDefault();
                    const hiding = active.map((modal) => modal.hide());
                    // Don't retry if `beforehide` was prevented
                    if (!active.some((modal) => modal.isToggled())) {
                        Promise.all(hiding).then(this.show);
                    }
                }
            },

            show() {
                if (!includes(active, this)) {
                    active.push(this);
                }

                if (this.stack) {
                    css(this.$el, 'zIndex', toFloat(css(this.$el, 'zIndex')) + active.length);
                }

                const scope = createScope().add(
                    this.overlay && preventBackgroundFocus(this),
                    this.overlay && preventBackgroundScroll(this.$el),
                    this.bgClose && listenForBackgroundClose(this),
                    // Without `escClose`, Escape still must not close the layers below
                    addLayer(this.$el, () => this.escClose && this.hide()),
                );

                once(this.$el, 'hidden', scope.dispose, { self: true });

                addClass(document.documentElement, this.clsPage);

                setAriaExpanded(this.target, true);
            },

            shown() {
                if (!isFocusable(this.$el)) {
                    this.$el.tabIndex = -1;
                }

                if (!matches(this.$el, ':focus-within')) {
                    this.$el.focus();
                }
            },

            hidden() {
                if (includes(active, this)) {
                    active.splice(active.indexOf(this), 1);
                }

                css(this.$el, 'zIndex', '');

                const { target } = this;
                if (!active.some((modal) => modal.clsPage === this.clsPage)) {
                    removeClass(document.documentElement, this.clsPage);

                    queueMicrotask(() => {
                        if (isFocusable(target)) {
                            target.focus({ preventScroll: true });
                        }
                    });
                }

                setAriaExpanded(target, false);

                this.target = null;
            },
        }),
    ],

    methods: {
        toggle() {
            return this.isToggled() ? this.hide() : this.show();
        },

        async show() {
            if (this.container && parent(this.$el) !== this.container) {
                append(this.container, this.$el);
                await awaitFrame();
            }

            return this.toggleElement(this.$el, true, animate);
        },

        hide() {
            return this.toggleElement(this.$el, false, animate);
        },
    },
};

function animate(el, show, { transitionElement, _toggle }) {
    // Reversing the CSS transitions cancels them, which settles a superseded toggle
    return new Promise((resolve) =>
        once(el, 'show hide', () => {
            _toggle(el, show);
            resolve(awaitAnimations(transitionElement?.getAnimations() ?? []));
        }),
    );
}

function preventBackgroundFocus(modal) {
    return on(document, 'focusin', (e) => {
        if (active.at(-1) !== modal || modal.$el.contains(e.target)) {
            return;
        }

        const { left, top, width, height } = dimensions(e.target);
        const topEl = document.elementFromPoint(left + width / 2, top + height / 2);

        if (topEl && (e.target.contains(topEl) || topEl.contains(e.target))) {
            return;
        }

        modal.$el.focus();
    });
}

function listenForBackgroundClose(modal) {
    return onOutsidePointer(
        () => modal.hide(),
        (target) =>
            (!modal.overlay || modal.$el.contains(target)) &&
            Boolean(modal.panel) &&
            !modal.panel.contains(target),
        () => active.at(-1) === modal,
    );
}

function setAriaExpanded(el, toggled) {
    if (el?.ariaExpanded) {
        el.ariaExpanded = toggled;
    }
}
