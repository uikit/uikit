import {
    $,
    addClass,
    after,
    before,
    clamp,
    createAnimation,
    css,
    dimensions,
    height as getHeight,
    offset as getOffset,
    hasClass,
    index,
    intersectRect,
    isNumeric,
    isString,
    isVisible,
    parent,
    query,
    remove,
    removeClass,
    replaceClass,
    toFloat,
    toPx,
    toggleClass,
    trigger,
} from 'uikit-util';
import { resize, scroll, viewport } from '../api/observables';
import Class from '../mixin/class';
import Media from '../mixin/media';
import { awaitFrame, awaitTimeout } from '../util/await';

export default {
    mixins: [Class, Media],

    props: {
        position: String,
        top: null,
        bottom: null,
        start: null,
        end: null,
        offset: String,
        offsetEnd: String,
        overflowFlip: Boolean,
        animation: Boolean,
        clsActive: String,
        clsInactive: String,
        clsFixed: String,
        clsBelow: String,
        selTarget: String,
        showOnUp: Boolean,
        targetOffset: Number,
    },

    data: {
        position: 'top',
        top: false,
        bottom: false,
        start: false,
        end: false,
        offset: 0,
        offsetEnd: 0,
        overflowFlip: false,
        animation: false,
        clsActive: 'uk-active',
        clsInactive: '',
        clsFixed: 'uk-sticky-fixed',
        clsBelow: 'uk-sticky-below',
        selTarget: '',
        showOnUp: false,
        targetOffset: false,
    },

    computed: {
        target: ({ selTarget }, $el) => (selTarget && $(selTarget, $el)) || $el,
    },

    connected() {
        this.start = coerce(this.start || this.top);
        this.end = coerce(this.end || this.bottom);

        this.placeholder =
            $('+ .uk-sticky-placeholder', this.$el) ||
            $('<div class="uk-sticky-placeholder"></div>');
        this.isFixed = false;
        this.setActive(false);
    },

    beforeDisconnect() {
        slideTransition.cancel(this.$el);
        if (this.isFixed) {
            this.hide();
            removeClass(this.target, this.clsInactive);
        }
        reset(this.$el);

        remove(this.placeholder);
        this.placeholder = null;
    },

    observe: [
        viewport(),
        scroll({ target: () => document.scrollingElement }),
        resize({
            target: ({ $el }) => [$el, getVisibleParent($el), document.scrollingElement],
            handler(entries) {
                this.$emit(
                    this._data.resized &&
                        entries.some(({ target }) => target === getVisibleParent(this.$el))
                        ? 'update'
                        : 'resize',
                );
                this._data.resized = true;
            },
        }),
    ],

    events: [
        {
            name: 'load hashchange popstate',

            el: () => window,

            filter: ({ targetOffset }) => targetOffset !== false,

            async handler() {
                const { scrollingElement } = document;

                if (!location.hash || scrollingElement.scrollTop === 0) {
                    return;
                }

                await awaitTimeout();

                const targetOffset = getOffset($(location.hash));
                const elOffset = getOffset(this.$el);

                if (this.isFixed && intersectRect(targetOffset, elOffset)) {
                    scrollingElement.scrollTop = Math.ceil(
                        targetOffset.top -
                            elOffset.height -
                            toPx(this.targetOffset, 'height', this.placeholder) -
                            toPx(this.offset, 'height', this.placeholder),
                    );
                }
            },
        },
    ],

    update: [
        {
            read({ height, width, margin, sticky }, types) {
                this.inactive = !this.matchMedia || !isVisible(this.$el) || !this.$el.offsetHeight;

                if (this.inactive) {
                    return;
                }

                const dynamicViewport = getHeight(window);
                const maxScrollHeight = Math.max(
                    0,
                    document.scrollingElement.scrollHeight - dynamicViewport,
                );

                if (!maxScrollHeight) {
                    this.inactive = true;
                    return;
                }

                const hide = this.isFixed && types.has('update');
                if (hide) {
                    preventTransition(this.target);
                    this.hide();
                }

                if (!this.active) {
                    ({ height, width } = dimensions(this.$el));
                    margin = css(this.$el, 'margin');
                }

                if (hide) {
                    this.show();
                }

                const viewport = toPx('100vh', 'height');

                let position = this.position;
                if (this.overflowFlip && height > viewport) {
                    position = position === 'top' ? 'bottom' : 'top';
                }

                const referenceElement = this.isFixed ? this.placeholder : this.$el;
                let [offset, offsetEnd] = [this.offset, this.offsetEnd].map((value) =>
                    toPx(value, 'height', sticky ? this.$el : referenceElement),
                );

                if (position === 'bottom' && (height < dynamicViewport || this.overflowFlip)) {
                    offset += dynamicViewport - height;
                }

                const elementBox = height + offset + offsetEnd;
                const overflow = this.overflowFlip ? 0 : Math.max(0, elementBox - viewport);
                const topOffset =
                    getOffset(referenceElement).top -
                    // Offset possible slide animations while hiding.
                    new DOMMatrix(css(referenceElement, 'transform')).m42 -
                    toPx(
                        css(referenceElement, 'translate').split(' ')[1],
                        'height',
                        referenceElement,
                        true,
                    );
                const elHeight = dimensions(this.$el).height;

                const start =
                    (this.start === false
                        ? topOffset
                        : parseProp(this.start, this.$el, topOffset)) - offset;
                const end =
                    this.end === false
                        ? maxScrollHeight
                        : Math.min(
                              maxScrollHeight,
                              parseProp(this.end, this.$el, topOffset + height, true) -
                                  elHeight -
                                  offset +
                                  overflow,
                          );

                sticky =
                    !this.showOnUp &&
                    start + offset === topOffset &&
                    end ===
                        Math.min(
                            maxScrollHeight,
                            parseProp(true, this.$el, 0, true) - elHeight - offset + overflow,
                        ) &&
                    css(getVisibleParent(this.$el), 'overflowY') !== 'hidden';

                return {
                    start,
                    end,
                    offset,
                    overflow,
                    height,
                    elHeight,
                    width,
                    margin,
                    sticky,
                    viewport,
                    maxScrollHeight,
                    position,
                };
            },

            write({ height, width, margin, offset, sticky }) {
                if (this.inactive || sticky || !this.isFixed) {
                    reset(this.$el);
                }

                if (this.inactive) {
                    return;
                }

                if (sticky) {
                    height = width = margin = 0;
                    css(this.$el, { position: 'sticky', top: offset });
                }

                const { placeholder } = this;

                css(placeholder, { height, width, margin });

                if (
                    parent(placeholder) !== parent(this.$el) ||
                    sticky ^ (index(placeholder) < index(this.$el))
                ) {
                    (sticky ? before : after)(this.$el, placeholder);
                    placeholder.hidden = true;
                }
            },

            events: ['resize'],
        },

        {
            read({
                scroll: prevScroll = 0,
                dir: prevDir = 'down',
                overflow,
                overflowScroll = 0,
                start,
                end,
                elHeight,
                height,
                sticky,
                maxScrollHeight,
            }) {
                const scroll = Math.min(document.scrollingElement.scrollTop, maxScrollHeight);
                const dir = prevScroll <= scroll ? 'down' : 'up';
                const referenceElement = this.isFixed ? this.placeholder : this.$el;

                return {
                    dir,
                    prevDir,
                    scroll,
                    prevScroll,
                    below:
                        scroll >
                        getOffset(referenceElement).top +
                            (sticky ? Math.min(height, elHeight) : height),
                    offsetParentTop: getOffset(referenceElement.offsetParent).top,
                    overflowScroll: clamp(
                        overflowScroll + clamp(scroll, start, end) - clamp(prevScroll, start, end),
                        0,
                        overflow,
                    ),
                };
            },

            write(data, types) {
                const isScrollUpdate = types.has('scroll');
                const {
                    initTimestamp = 0,
                    dir,
                    prevDir,
                    scroll,
                    prevScroll = 0,
                    position,
                    start,
                    below,
                } = data;

                if (
                    scroll < 0 ||
                    (scroll === prevScroll && isScrollUpdate) ||
                    (this.showOnUp && !isScrollUpdate && !this.isFixed)
                ) {
                    return;
                }

                const now = Date.now();
                if (now - initTimestamp > 300 || dir !== prevDir) {
                    data.initScroll = scroll;
                    data.initTimestamp = now;
                }

                if (
                    this.showOnUp &&
                    !this.isFixed &&
                    Math.abs(data.initScroll - scroll) <= 30 &&
                    Math.abs(prevScroll - scroll) <= 10
                ) {
                    return;
                }

                if (
                    this.inactive ||
                    scroll < start ||
                    (this.showOnUp &&
                        (scroll <= start ||
                            (dir === 'down' && isScrollUpdate) ||
                            (dir === 'up' && !this.isFixed && !below)))
                ) {
                    if (!this.isFixed) {
                        return;
                    }

                    if (this.animation && below) {
                        if (isLeaving(this)) {
                            return;
                        }
                        slide(this, false, position).then((completed) => completed && this.hide());
                    } else {
                        slideTransition.cancel(this.$el);
                        this.hide();
                    }
                } else if (this.isFixed) {
                    // Back in range while leaving, reverse the leave animation
                    // Ignore non-scroll updates, e.g. a resizing navbar
                    if (isScrollUpdate && isLeaving(this)) {
                        slide(this, true, position);
                    }

                    this.update();
                } else if (this.animation && below) {
                    this.show();
                    slide(this, true, position);
                } else {
                    slideTransition.cancel(this.$el);
                    preventTransition(this.target);
                    this.show();
                }
            },

            events: ['resize', 'resizeViewport', 'scroll'],
        },
    ],

    methods: {
        show() {
            this.isFixed = true;
            this.update();
            this.placeholder.hidden = false;
        },

        hide() {
            const { offset, sticky } = this._data;
            this.setActive(false);
            removeClass(this.$el, this.clsFixed, this.clsBelow);
            if (sticky) {
                css(this.$el, 'top', offset);
            } else {
                reset(this.$el);
            }
            this.placeholder.hidden = true;
            this.isFixed = false;
        },

        update() {
            let {
                width,
                scroll = 0,
                overflow,
                overflowScroll = 0,
                start,
                end,
                offset,
                offsetParentTop,
                sticky,
                below,
            } = this._data;
            const active = start !== 0 || scroll > start;

            if (!sticky) {
                let position = 'fixed';

                if (scroll > end) {
                    offset += end - offsetParentTop + overflowScroll - overflow;
                    position = 'absolute';
                }

                css(this.$el, { position, width, marginTop: 0 }, 'important');
            }

            css(this.$el, 'top', offset - overflowScroll);

            this.setActive(active);
            toggleClass(this.$el, this.clsBelow, below);
            addClass(this.$el, this.clsFixed);
        },

        setActive(active) {
            const prev = this.active;
            this.active = active;
            if (active) {
                replaceClass(this.target, this.clsInactive, this.clsActive);
                prev !== active && trigger(this.$el, 'active');
            } else {
                replaceClass(this.target, this.clsActive, this.clsInactive);
                if (prev !== active) {
                    preventTransition(this.target);
                    trigger(this.$el, 'inactive');
                }
            }
        },
    },
};

function parseProp(value, el, propOffset, padding) {
    if (!value) {
        return 0;
    }

    if (isNumeric(value) || (isString(value) && /^-?\d/.test(value))) {
        return propOffset + toPx(value, 'height', el, true);
    } else {
        const refElement = value === true ? getVisibleParent(el) : query(value, el);
        return (
            getOffset(refElement).bottom -
            (padding && refElement?.contains(el)
                ? toFloat(css(refElement, 'paddingBottom')) +
                  toFloat(css(refElement, 'borderBottomWidth'))
                : 0)
        );
    }
}

function coerce(value) {
    if (value === 'true') {
        return true;
    } else if (value === 'false') {
        return false;
    }
    return value;
}

function reset(el) {
    css(el, { position: '', top: '', marginTop: '', width: '' });
}

const slideTransition = createAnimation();

function slide(cmp, show, position) {
    const el = cmp.$el;
    const hidden = {
        translate: `0 ${position === 'bottom' ? '' : '-'}100%`,
        opacity: 0,
    };
    const visible = { translate: '0 0', opacity: 1 };
    const [start, to] = show ? [hidden, visible] : [visible, hidden];
    const from = slideTransition.running(el) ? css(el, ['translate', 'opacity']) : start;
    cmp.leaving = !show;
    return slideTransition.play(el, [from, to], {
        duration: 200 * Math.abs(to.opacity - from.opacity),
        easing: show ? 'ease-out' : 'ease-in',
    });
}

function isLeaving(cmp) {
    return cmp.leaving && slideTransition.running(cmp.$el);
}

const clsTransitionDisable = 'uk-transition-disable';
async function preventTransition(element) {
    if (!hasClass(element, clsTransitionDisable)) {
        addClass(element, clsTransitionDisable);
        await awaitFrame();
        removeClass(element, clsTransitionDisable);
    }
}

function getVisibleParent(element) {
    while ((element = parent(element))) {
        if (isVisible(element)) {
            return element;
        }
    }
}
