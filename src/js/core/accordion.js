import {
    $,
    $$,
    attr,
    css,
    dimensions,
    filter,
    findIndex,
    getIndex,
    hasClass,
    includes,
    index,
    isTag,
    scrollParent,
    sumBy,
    toFloat,
    toggleClass,
    Transition,
    unwrap,
    wrapAll,
} from 'uikit-util';
import { generateId } from '../api/instance';
import { lazyload } from '../api/observables';
import Class from '../mixin/class';
import Connect from '../mixin/connect';
import { maybeDefaultPreventClick } from '../mixin/event';
import { keyMap } from '../util/keys';

const wrappers = new WeakMap();

export default {
    mixins: [Class, Connect],

    props: {
        targets: String,
        active: null,
        collapsible: Boolean,
        multiple: Boolean,
        toggle: String,
        content: String,
        offset: Number,
        switcherConnect: String,
    },

    data: {
        targets: '> *',
        active: false,
        animation: [true],
        collapsible: true,
        multiple: false,
        clsOpen: 'uk-open',
        cls: 'uk-active',
        toggle: '.uk-accordion-title',
        content: '.uk-accordion-content',
        offset: 0,
        switcherConnect: '',
    },

    beforeConnect() {
        this.connect = this.$props.connect = this.switcherConnect;
    },

    computed: {
        items: ({ targets }, $el) => $$(targets, $el),

        toggles({ toggle }) {
            return this.items.map((item) => $(toggle, item));
        },

        contents({ content }) {
            return this.items.map(
                (item) => wrappers.get(item)?.firstElementChild || $(content, item),
            );
        },
    },

    watch: {
        items(items, prev) {
            if (prev) {
                return;
            }

            for (const item of filter(items, 'details')) {
                item.open ||= hasClass(item, this.clsOpen);
                toggleClass(item, this.clsOpen, item.open);
            }

            if (hasClass(items, this.clsOpen)) {
                return;
            }

            const active =
                (this.active !== false && items[Number(this.active)]) ||
                (!this.collapsible && items[0]);

            if (active) {
                this.toggle(active, false);
            }
        },

        connectChildren() {
            this.showConnects(
                findIndex(this.items, (el) => hasClass(el, this.clsOpen)),
                false,
            );
        },

        toggles() {
            this.$emit();
        },

        contents(items) {
            for (const el of items) {
                const isOpen = hasClass(
                    this.items.find((item) => item.contains(el)),
                    this.clsOpen,
                );

                setHidden(el, !isOpen);
            }
            this.$emit();
        },
    },

    observe: lazyload(),

    events: [
        {
            name: 'click keydown',

            delegate: ({ targets, $props }) => `${targets} ${$props.toggle}`,

            handler(e) {
                if (
                    !e.target.closest('a,button,summary') ||
                    (e.type === 'keydown' && e.keyCode !== keyMap.SPACE)
                ) {
                    return;
                }

                const item = index(this.toggles, e.current);

                if (item === -1) {
                    return;
                }

                maybeDefaultPreventClick(e);
                if (isTag(e.current, 'summary')) {
                    e.preventDefault();
                }

                const off = keepScrollPosition(e.target);
                this.toggle(item).finally(off);
            },
        },
        {
            name: 'show hide shown hidden',

            self: true,

            delegate: ({ targets }) => targets,

            handler() {
                this.$emit();
            },
        },
    ],

    update() {
        const activeItems = filter(this.items, `.${this.clsOpen}`);

        for (const index in this.items) {
            const toggle = this.toggles[index];
            const content = this.contents[index];

            if (!toggle || !content) {
                continue;
            }

            const active = includes(activeItems, this.items[index]);

            attr(content, {
                id: generateId(this, content),
                'aria-labelledby': toggle.id,
            });
            if (isTag(content, 'ul')) {
                if (!content.hasAttribute('role')) {
                    attr(content, 'role', 'list');
                }
            } else {
                attr(content, 'role', 'region');
            }

            const controls = [
                content.id,
                ...this.connects.map(({ children }) => children[index]?.id).filter(Boolean),
            ];

            attr(toggle, {
                role: isTag(toggle, 'a') ? 'button' : null,
                'aria-controls': controls.join(' '),
                'aria-expanded': active,
                'aria-disabled': !this.collapsible && activeItems.length < 2 && active,
            });
        }
    },

    methods: {
        async toggle(item, animate) {
            animate = animate !== false;

            const next = getIndex(item, this.items);

            item = this.items[next];
            let items = [item];
            const activeItems = filter(this.items, `.${this.clsOpen}`);
            const isActive = includes(activeItems, item);

            if (isActive && !this.collapsible && activeItems.length < 2) {
                return;
            }

            if (!isActive && !this.multiple) {
                items.push(...activeItems);
            }

            const toggle = (el) =>
                this.toggleElement(el, !includes(activeItems, el), (el, show) => {
                    toggleClass(el, this.clsOpen, show);

                    if (!animate || !this.hasAnimation) {
                        setHidden($(this.content, el), !show, el);
                        return;
                    }

                    return transition(el, show, this);
                });

            const hideIndex = () =>
                findIndex(this.items, (i) => i !== item && includes(activeItems, i));

            return Promise.all([
                ...items.map(toggle),
                this.showConnects(isActive ? hideIndex() : next, animate),
            ]);
        },
    },
};

function setHidden(content, hidden, item) {
    if (content) {
        content.hidden = hidden;
    }
    if (isTag(item, 'details')) {
        item.open = !hidden;
    }
}

async function transition(el, show, { content, duration, velocity, transition }) {
    let wrapper = wrappers.get(el);
    content = wrapper?.firstElementChild || $(content, el);

    if (!wrapper) {
        wrapper = wrapAll(content, '<div>');
        wrappers.set(el, wrapper);
    }
    css(wrapper, 'overflow', 'hidden');
    const currentHeight = toFloat(css(wrapper, 'height'));

    await Transition.cancel(wrapper);
    setHidden(content, false, el);

    const endHeight =
        sumBy(['marginTop', 'marginBottom'], (prop) => css(content, prop)) +
        dimensions(content).height;

    const percent = currentHeight / endHeight;
    duration = endHeight ? (velocity * endHeight + duration) * (show ? 1 - percent : percent) : 0;
    css(wrapper, 'height', currentHeight);

    await Transition.start(wrapper, { height: show ? endHeight : 0 }, duration, transition);

    unwrap(content);
    wrappers.delete(el);

    if (!show) {
        setHidden(content, true, el);
    }
}

function keepScrollPosition(el) {
    const scrollElement = scrollParent(el, true);
    let frame;
    (function scroll() {
        frame = requestAnimationFrame(() => {
            const { top } = dimensions(el);
            if (top < 0) {
                scrollElement.scrollTop += top;
            }
            scroll();
        });
    })();

    return () => requestAnimationFrame(() => cancelAnimationFrame(frame));
}
