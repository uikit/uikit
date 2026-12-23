import {
    $,
    addClass,
    children,
    clamp,
    getIndex,
    hasClass,
    includes,
    isNumber,
    isRtl,
    removeClass,
    trigger,
} from 'uikit-util';
import { awaitFrame } from '../util/await';
import I18n from './i18n';
import SliderAutoplay from './slider-autoplay';
import SliderDrag from './slider-drag';
import SliderNav from './slider-nav';

const easeOutQuad = 'cubic-bezier(0.25, 0.46, 0.45, 0.94)';
const easeOutQuart = 'cubic-bezier(0.165, 0.84, 0.44, 1)';

export default {
    mixins: [SliderAutoplay, SliderDrag, SliderNav, I18n],

    props: {
        clsActivated: [String, ''],
        easing: [String, 'ease'],
        index: [Number, 0],
        finite: [Boolean, false],
        velocity: [Number, 1],
    },

    data: () => ({
        prevIndex: -1,
        stack: [],
        percent: 0,
        clsActive: 'uk-active',
        clsEnter: 'uk-slide-enter',
        clsLeave: 'uk-slide-leave',
        clsSlideActive: 'uk-slide-active',
    }),

    connected() {
        this.prevIndex = -1;
        this.index = this.getValidIndex(this.$props.index);
        this.stack = [];
    },

    disconnected() {
        this._stop();
        this.dragging = false;
        this.percent = 0;
        removeClass(
            children(this.list),
            this.clsActive,
            this.clsActivated,
            this.clsSlideActive,
            this.clsEnter,
            this.clsLeave,
        );
    },

    computed: {
        duration: ({ velocity }, $el) => speedUp($el.offsetWidth / velocity),

        list: ({ selList }, $el) => $(selList, $el),

        minIndex: () => 0,

        maxIndex() {
            return this.length - 1;
        },

        slides() {
            return children(this.list);
        },

        length() {
            return this.slides.length;
        },
    },

    watch: {
        slides(slides, prev) {
            if (prev) {
                this.$emit();
            }
        },
    },

    events: {
        itemshow({ target }) {
            addClass(target, this.clsEnter, this.clsSlideActive);
        },

        itemshown({ target }) {
            removeClass(target, this.clsEnter);
        },

        itemhide({ target }) {
            addClass(target, this.clsLeave);
        },

        itemhidden({ target }) {
            removeClass(target, this.clsLeave, this.clsSlideActive);
        },
    },

    methods: {
        // Queues after the current transition
        _enqueue(index, count = 1) {
            this.stack.splice(1, 0, ...Array(count).fill(index));
        },

        _stop() {
            this.stack = [];
            this._transitioner?.cancel();
            this._transitioner?.reset();
            this._transitioner = null;
        },

        async show(index, force = false) {
            if (this.dragging || !this.length || this.parallax) {
                return;
            }

            const { stack } = this;
            const reset = () => {
                stack.shift();

                if (stack === this.stack && stack.length) {
                    this.show(stack.shift(), true);
                }
            };

            stack[force ? 'unshift' : 'push'](index);

            if (!force && stack.length > 1) {
                // Speed up the running transition
                const transitioner = this._transitioner;
                if (stack.length === 2 && transitioner) {
                    const duration = Math.min(this.duration, 200);
                    transitioner.show(duration, transitioner.percent(), true);
                }

                return;
            }

            const prevIndex = this.getIndex(this.index);
            const prev = hasClass(this.slides, this.clsActive) && this.slides[prevIndex];
            const dir = getDirection(index, prevIndex);
            let nextIndex = this.getIndex(index, prevIndex);
            // Queued steps may pass slides that are not a valid target
            if (stack.length < 2) {
                nextIndex = this.getValidIndex(nextIndex, prevIndex, dir);
            }
            const next = this.slides[nextIndex];

            if (prev === next) {
                reset();
                return;
            }

            this.dir = dir;
            this.prevIndex = prevIndex;
            this.index = nextIndex;

            if (
                (prev && !trigger(prev, 'beforeitemhide', [this])) ||
                !trigger(next, 'beforeitemshow', [this, prev])
            ) {
                this.index = this.prevIndex;
                reset();
                return;
            }

            prev && trigger(prev, 'itemhide', [this]);
            trigger(next, 'itemshow', [this]);

            await this._show(prev, next, force);
            // Dragging or disconnecting discards the queue
            if (stack !== this.stack) {
                return;
            }
            this._transitioner = null;
            // The index changed even if the animation was canceled
            prev && trigger(prev, 'itemhidden', [this]);
            trigger(next, 'itemshown', [this]);

            await awaitFrame();
            reset();
        },

        getIndex(index = this.index, prev = this.index) {
            return clamp(
                getIndex(index, this.slides, prev, this.finite),
                this.minIndex,
                Math.max(this.minIndex, this.maxIndex),
            );
        },

        getValidIndex(index = this.index, prevIndex = this.prevIndex) {
            return this.getIndex(index, prevIndex);
        },

        _show(prev, next, force) {
            if (!force && !prev) {
                this._translate(1);
                return;
            }

            const transitioner = this._getTransitioner(prev, next, this.dir, {
                easing: force ? (next.offsetWidth < 600 ? easeOutQuad : easeOutQuart) : this.easing,
            });

            const { length } = this.stack;
            const duration =
                length > 1 ? Math.min(this.duration, 75 + 75 / (length - 1)) : this.duration;

            const running = transitioner.show(duration, this.percent, length > 1);
            this._transitioner = transitioner;
            return running;
        },

        // Activates slides without a transition, e.g. while dragging
        _seek(prevIndex, nextIndex) {
            const { slides } = this;
            const { triggerShow, triggerShown, triggerHide, triggerHidden } = useTriggers(this);

            if (~this.prevIndex) {
                for (const i of new Set([this.index, this.prevIndex])) {
                    if (!includes([nextIndex, prevIndex], i)) {
                        triggerHide(slides[i]);
                        triggerHidden(slides[i]);
                    }
                }
            }

            const changed = this.prevIndex !== prevIndex || this.index !== nextIndex;

            this.prevIndex = prevIndex;
            this.index = nextIndex;

            if (prevIndex !== nextIndex) {
                triggerHide(slides[prevIndex]);
            }

            triggerShow(slides[nextIndex]);

            if (changed) {
                triggerShown(slides[prevIndex]);
            }
        },

        _translate(percent, prev = this.prevIndex, next = this.index) {
            const transitioner = this._getTransitioner(prev === next ? false : prev, next);
            transitioner.translate(percent);
            return transitioner;
        },

        _getTransitioner(
            prev = this.prevIndex,
            next = this.index,
            dir = this.dir || 1,
            options = {},
        ) {
            return this._createTransitioner(
                isNumber(prev) ? this.slides[prev] : prev,
                isNumber(next) ? this.slides[next] : next,
                dir * (isRtl ? -1 : 1),
                options,
            );
        },
    },
};

function getDirection(index, prevIndex) {
    return index === 'next' ? 1 : index === 'previous' ? -1 : index < prevIndex ? -1 : 1;
}

export function speedUp(x) {
    return 0.5 * x + 300; // parabola through (400,500; 600,600; 1800,1200)
}

function useTriggers(cmp) {
    const { clsSlideActive, clsEnter, clsLeave } = cmp;

    return { triggerShow, triggerShown, triggerHide, triggerHidden };

    function triggerShow(el) {
        if (hasClass(el, clsLeave)) {
            triggerHide(el);
            triggerHidden(el);
        }

        if (!hasClass(el, clsSlideActive)) {
            trigger(el, 'beforeitemshow', [cmp]);
            trigger(el, 'itemshow', [cmp]);
        }
    }

    function triggerShown(el) {
        if (hasClass(el, clsEnter)) {
            trigger(el, 'itemshown', [cmp]);
        }
    }

    function triggerHide(el) {
        if (!hasClass(el, clsSlideActive)) {
            triggerShow(el);
        }

        if (hasClass(el, clsEnter)) {
            triggerShown(el);
        }

        if (!hasClass(el, clsLeave)) {
            trigger(el, 'beforeitemhide', [cmp]);
            trigger(el, 'itemhide', [cmp]);
        }
    }

    function triggerHidden(el) {
        if (hasClass(el, clsLeave)) {
            trigger(el, 'itemhidden', [cmp]);
        }
    }
}
