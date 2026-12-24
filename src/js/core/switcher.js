import {
    $$,
    attr,
    children,
    css,
    data,
    endsWith,
    findIndex,
    getIndex,
    hasClass,
    isNumeric,
    isTag,
    matches,
    queryAll,
    toArray,
    toggleClass,
} from 'uikit-util';
import { generateId } from '../api/instance';
import { lazyload, swipe } from '../api/observables';
import { maybeDefaultPreventClick } from '../mixin/event';
import Togglable from '../mixin/togglable';
import { getNavigationIndex, keyMap } from '../util/keys';

const selDisabled = '.uk-disabled *, .uk-disabled, [disabled]';

export default {
    mixins: [Togglable],

    args: 'connect',

    props: {
        connect: String,
        toggle: String,
        itemNav: String,
        active: Number,
        followFocus: Boolean,
        swiping: Boolean,
    },

    data: {
        connect: '~.uk-switcher',
        toggle: '> * > :first-child',
        itemNav: false,
        active: 0,
        cls: 'uk-active',
        attrItem: 'uk-switcher-item',
        selVertical: '.uk-nav',
        followFocus: false,
        swiping: true,
    },

    computed: {
        connects: {
            get: ({ connect }, $el) => queryAll(connect, $el),
            observe: ({ connect }) => connect,
        },

        connectChildren() {
            return this.connects.flatMap((el) => children(el));
        },

        toggles: ({ toggle }, $el) => $$(toggle, $el),

        children(_, $el) {
            return children($el).filter((child) =>
                this.toggles.some((toggle) => child.contains(toggle)),
            );
        },
    },

    watch: {
        connects(connects) {
            if (this.swiping) {
                css(connects, 'touchAction', 'pan-y pinch-zoom');
            }
            this.$emit();
        },

        connectChildren() {
            let index = Math.max(0, this.index());
            for (const el of this.connects) {
                children(el).forEach((child, i) => toggleClass(child, this.cls, i === index));
            }
            this.$emit();
        },

        toggles() {
            this.$emit();
            const active = this.index();
            this.show(~active ? active : this.next(this.active));
        },
    },

    connected() {
        this.$el.role = 'tablist';
    },

    observe: [
        lazyload({ targets: ({ connectChildren }) => connectChildren }),
        swipe({ target: ({ connects }) => connects, filter: ({ swiping }) => swiping }),
    ],

    events: [
        {
            name: 'click keydown',

            delegate: ({ toggle }) => toggle,

            handler(e) {
                if (
                    !e.defaultPrevented &&
                    !matches(e.current, selDisabled) &&
                    (e.type === 'click' || e.keyCode === keyMap.SPACE)
                ) {
                    maybeDefaultPreventClick(e);
                    this.show(e.current);
                }
            },
        },

        {
            name: 'keydown',

            delegate: ({ toggle }) => toggle,

            handler(e) {
                const { current, keyCode } = e;
                const isVertical = matches(this.$el, this.selVertical);

                const i = getNavigationIndex(
                    keyCode,
                    isVertical ? keyMap.UP : keyMap.LEFT,
                    isVertical ? keyMap.DOWN : keyMap.RIGHT,
                );

                if (~i) {
                    e.preventDefault();
                    const next = this.toggles[this.next(i, this.toggles.indexOf(current))];
                    next.focus();
                    if (this.followFocus) {
                        this.show(next);
                    }
                }
            },
        },

        {
            name: 'click',

            el: ({ $el, connects, itemNav }) =>
                connects.concat(itemNav ? queryAll(itemNav, $el) : []),

            delegate: ({ attrItem }) => `[${attrItem}],[data-${attrItem}]`,

            handler(e) {
                if (e.target.closest('a,button')) {
                    maybeDefaultPreventClick(e);
                    this.show(data(e.current, this.attrItem));
                }
            },
        },

        {
            name: 'swipeRight swipeLeft',

            filter: ({ swiping }) => swiping,

            el: ({ connects }) => connects,

            handler({ type }) {
                this.show(endsWith(type, 'Left') ? 'next' : 'previous');
            },
        },
    ],

    update() {
        for (const el of this.connects) {
            if (isTag(el, 'ul')) {
                el.role = 'presentation';
            }
        }
        attr(children(this.$el), 'role', 'presentation');

        for (const index in this.toggles) {
            const toggle = this.toggles[index];
            const item = this.connects[0]?.children[index];

            toggle.role = 'tab';

            if (!item) {
                continue;
            }

            toggle.id = generateId(this, toggle);
            item.id = generateId(this, item);

            attr(toggle, 'aria-controls', item.id);
            attr(item, { role: 'tabpanel', 'aria-labelledby': toggle.id });
        }
        attr(this.$el, 'aria-orientation', matches(this.$el, this.selVertical) ? 'vertical' : null);
    },

    methods: {
        index() {
            return findIndex(this.children, (el) => hasClass(el, this.cls));
        },

        next(item, prev = this.index()) {
            if (isNumeric(item)) {
                for (let i = 0; i < this.toggles.length; i++) {
                    let index = getIndex(i + +item, this.toggles);
                    if (!matches(this.toggles[index], selDisabled)) {
                        return index;
                    }
                }
            }

            const toggles = this.toggles.filter((el) => !matches(el, selDisabled));
            return getIndex(
                toggles[getIndex(item, toggles, toggles.indexOf(this.toggles[prev]))],
                this.toggles,
            );
        },

        async show(item) {
            const prev = this.index();
            const next = this.next(item);

            setActive(this, next);

            const call = {};
            calls.set(this, call);

            const animate = prev >= 0 && prev !== next;
            const switched = await Promise.all(
                this.connects.map(async ({ children }) => {
                    const actives = toArray(children).filter(
                        (child, i) => i !== next && hasClass(child, this.cls),
                    );

                    if (await this.toggleElement(actives, false, animate)) {
                        await this.toggleElement(children[next], true, animate);
                        return true;
                    }

                    return false;
                }),
            );

            // Keep the previous item active if hiding was prevented, unless a newer call took over
            if (
                prev >= 0 &&
                switched.length &&
                !switched.some(Boolean) &&
                calls.get(this) === call
            ) {
                setActive(this, prev);
            }
        },
    },
};

const calls = new WeakMap();

function setActive({ children, toggles, cls }, index) {
    children.forEach((child, i) => {
        toggleClass(child, cls, index === i);
        attr(toggles[i], {
            'aria-selected': index === i,
            tabindex: index === i ? null : -1,
        });
    });
}
