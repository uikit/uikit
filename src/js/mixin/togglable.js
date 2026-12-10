import {
    $$,
    createAnimation,
    css,
    dimensions,
    hasClass,
    includes,
    isBoolean,
    isFunction,
    isVisible,
    pick,
    removeClass,
    replaceClass,
    startsWith,
    toFloat,
    toggleClass,
    toNode,
    toNodes,
    trigger,
    wrapInner,
} from 'uikit-util';

export const toggleMotion = createAnimation();

export default {
    props: {
        cls: Boolean,
        animation: 'list',
        duration: Number,
        velocity: Number,
        origin: String,
        transition: String,
    },

    data: {
        cls: false,
        animation: [false],
        duration: 200,
        velocity: 0.2,
        origin: false,
        transition: 'ease',
        clsEnter: 'uk-togglable-enter',
        clsLeave: 'uk-togglable-leave',
    },

    computed: {
        hasAnimation: ({ animation }) => !!animation[0],

        hasTransition: ({ animation }) => isTransition(animation[0]),
    },

    methods: {
        async toggleElement(targets, toggle, animate) {
            const toggleFn = isFunction(animate)
                ? animate
                : animate === false || !this.hasAnimation
                  ? toggleInstant
                  : this.hasTransition
                    ? toggleTransition
                    : toggleAnimation;

            const toggleOne = async (el) => {
                const show = isBoolean(toggle) ? toggle : !this.isToggled(el);
                if (!trigger(el, `before${show ? 'show' : 'hide'}`, [this])) {
                    return false;
                }

                const call = {};
                pending.set(el, call);
                const isCurrent = () => pending.get(el) === call;

                const promise = toggleFn(el, show, this);
                if (!isCurrent()) {
                    return false;
                }

                const cls = show ? this.clsEnter : this.clsLeave;
                replaceClass(el, show ? this.clsLeave : this.clsEnter, cls);
                trigger(el, show ? 'show' : 'hide', [this]);

                const completed = !promise || (await promise) !== false;
                // A newer toggle took over, it cleans up
                if (!isCurrent()) {
                    return false;
                }

                pending.delete(el);
                removeClass(el, cls);
                if (!completed) {
                    return false;
                }

                trigger(el, show ? 'shown' : 'hidden', [this]);
                if (show) {
                    $$('[autofocus]', el).find(isVisible)?.focus({ preventScroll: true });
                }
                return true;
            };

            return (await Promise.all(toNodes(targets).map(toggleOne))).every(Boolean);
        },

        isToggled(el = this.$el) {
            el = toNode(el);
            return hasClass(el, this.clsEnter)
                ? true
                : hasClass(el, this.clsLeave)
                  ? false
                  : this.cls
                    ? hasClass(el, this.cls.split(' ')[0])
                    : isVisible(el);
        },

        _toggle(el, toggled) {
            if (!el) {
                return;
            }

            toggled = Boolean(toggled);

            let changed;
            if (this.cls) {
                changed = includes(this.cls, ' ') || toggled !== hasClass(el, this.cls);
                changed && toggleClass(el, this.cls, includes(this.cls, ' ') ? undefined : toggled);
            } else {
                changed = toggled === el.hidden;
                changed && (el.hidden = !toggled);
            }

            if (changed) {
                trigger(el, 'toggled', [toggled, this]);
            }
        },
    },
};

// Slide and reveal animations transition the element's dimensions
export function isTransition(animation) {
    return ['slide', 'reveal'].some((name) => startsWith(animation, name));
}

const pending = new WeakMap();
const restores = new WeakMap();

function toggleInstant(el, show, { _toggle }) {
    cancelToggle(el);
    return _toggle(el, show);
}

// Unwrap right away, so a new toggle measures the element in its own state
function cancelToggle(el) {
    toggleMotion.cancel(el);
    restores.get(el)?.();
}

// A synchronous toggled handler may start another toggle.
function toggle(el, show, _toggle) {
    const call = pending.get(el);
    _toggle(el, show);
    return pending.get(el) === call;
}

// Hide once the leave animation completes, unless a newer toggle took over
async function hideAfter(el, animation, _toggle) {
    const call = pending.get(el);
    return (await animation) && pending.get(el) === call && toggle(el, false, _toggle);
}

function toggleTransition(el, show, { animation, duration, velocity, transition, _toggle }) {
    const [mode = 'reveal', startProp = 'top'] = animation[0]?.split('-') || [];

    const horizontal = startProp === 'left' || startProp === 'right';
    const end = startProp === 'right' || startProp === 'bottom';
    const dimProp = horizontal ? 'width' : 'height';
    const marginProp = horizontal ? 'margin-left' : 'margin-top';
    const marginStartProp = `margin-${startProp}`;

    // Measure slides and closing alerts before cancellation, class animations after any scale is gone.
    const wrapped = restores.has(el);
    const current = hasClass(el, 'uk-animation') ? null : dimensions(el);
    cancelToggle(el);
    let currentDim = (current ?? dimensions(el))[dimProp];

    if (show && !toggle(el, true, _toggle)) {
        return false;
    }

    const prevProps = pick(el.style, [
        'padding',
        'border',
        'width',
        'height',
        'minWidth',
        'minHeight',
        'overflowY',
        'overflowX',
        marginProp,
        marginStartProp,
    ]);

    const dim = dimensions(el);
    const currentMargin = toFloat(css(el, marginProp));
    const marginStart = toFloat(css(el, marginStartProp));
    const endDim = dim[dimProp] + marginStart;

    if (!wrapped && !show) {
        currentDim += marginStart;
    }

    const [wrapper] = wrapInner(el, '<div>');
    css(wrapper, {
        boxSizing: 'border-box',
        height: dim.height,
        width: dim.width,
        ...css(el, [
            'overflow',
            'padding',
            'borderTop',
            'borderRight',
            'borderBottom',
            'borderLeft',
            'borderImage',
            marginStartProp,
        ]),
    });

    css(el, {
        padding: 0,
        border: 0,
        minWidth: 0,
        minHeight: 0,
        [marginStartProp]: 0,
        width: dim.width,
        height: dim.height,
        overflow: 'hidden',
        [dimProp]: currentDim,
    });

    const restore = () => {
        if (restores.get(el) === restore) {
            restores.delete(el);
            toggleMotion.cancel(wrapper);
            css(el, prevProps);
            wrapper.replaceWith(...wrapper.childNodes);
        }
    };
    restores.set(el, restore);

    const percent = currentDim / endDim;
    duration = (velocity * endDim + duration) * (show ? 1 - percent : percent);
    const endProps = { [dimProp]: show ? endDim : 0 };

    if (end) {
        css(el, marginProp, endDim - currentDim + currentMargin);
        endProps[marginProp] = show ? currentMargin : endDim + currentMargin;
    }

    const options = { duration, easing: transition };
    if (end === (mode === 'reveal')) {
        css(wrapper, marginProp, -endDim + currentDim);
        toggleMotion.to(wrapper, { [marginProp]: show ? 0 : -endDim }, options);
    }

    const running = toggleMotion.to(el, endProps, options).finally(restore);
    return show ? running : hideAfter(el, running, _toggle);
}

function toggleAnimation(el, show, cmp) {
    const { animation, duration, _toggle } = cmp;
    cancelToggle(el);
    if (show && !toggle(el, true, _toggle)) {
        return false;
    }

    // Tooltip sets the origin in its synchronous toggled handler.
    const options = { duration, origin: cmp.origin };
    return show
        ? toggleMotion.in(el, animation[0], options)
        : hideAfter(el, toggleMotion.out(el, animation[1] || animation[0], options), _toggle);
}
