import { awaitAnimations } from './await';
import { addClass, removeClass } from './class';
import { camelize, memoize, startsWith, toNodes } from './lang';
import { css, propName } from './style';
import { propValue } from './unit';

function all(runs) {
    return runs.length === 1
        ? runs[0]
        : Promise.all(runs).then((results) => results.every(Boolean));
}

function runAll(fn) {
    return (elements, ...args) => all(toNodes(elements).map((el) => fn(el, ...args)));
}

const classOwners = new WeakMap();

// Each instance runs one animation per element. Runs resolve to false on cancellation or replacement.
export function createAnimation() {
    const active = new WeakMap();

    function stop(el, completed = false) {
        const run = active.get(el);
        if (run) {
            active.delete(el);
            run.cleanup(completed);
        }
    }

    function cancel(elements) {
        toNodes(elements).forEach((el) => stop(el));
    }

    async function track(el, animations, cleanup, hold) {
        const run = { cleanup, running: true };
        active.set(el, run);
        const completed = await awaitAnimations(animations);
        if (active.get(el) !== run) {
            return false;
        }
        run.running = false;
        if (!completed || !hold) {
            stop(el, completed);
        }
        return completed;
    }

    function play(el, frames, { duration = 200, easing = 'linear', delay = 0 } = {}, hold) {
        stop(el);
        const effect = el.animate(frames.map(keyframe), {
            duration: Math.max(0, Math.round(duration)) || 0,
            easing: validEasing(easing),
            delay,
            fill: 'both',
        });
        return track(el, [effect], () => effect.cancel(), hold);
    }

    function animate(out, el, cls, { duration = 200, origin } = {}) {
        stop(el);
        classOwners.get(el)?.(el);
        const classes = [
            cls,
            'uk-animation',
            out ? 'uk-animation-leave uk-animation-reverse' : 'uk-animation-enter',
            origin && `uk-transform-origin-${origin}`,
        ];
        const existing = el.getAnimations();
        el.style.animationDuration = `${duration}ms`;
        addClass(el, classes);
        const animations = el.getAnimations().filter((effect) => !existing.includes(effect));
        classOwners.set(el, cancel);
        return track(el, animations, (completed) => {
            classOwners.delete(el);
            if (!completed) {
                animations.forEach((animation) => animation.cancel());
            }
            el.style.animationDuration = '';
            removeClass(el, classes);
        });
    }

    return {
        cancel,
        // A held frame stays applied after the animation finishes.
        running: (el) => active.get(el)?.running ?? false,

        // Temporary classes and animation-duration are shared, so in/out replace each other across instances.
        in: runAll(animate.bind(null, false)),
        out: runAll(animate.bind(null, true)),

        // Keyframes are temporary. With hold, the last frame stays until cancel or replacement.
        play: runAll((el, frames, options) => play(el, frames, options, options?.hold)),

        // Animate back to the underlying styles without changing them.
        from: runAll((el, props, options) => play(el, [props, {}], options)),

        // Set the destination inline and keep it even if the animation is canceled.
        to(elements, props, options) {
            const nodes = toNodes(elements);
            const frames = nodes.map((el) => {
                // Prefer the prepared inline start unless continuing a running or held frame.
                const style = active.has(el) ? null : el.style;
                const frame = {};
                for (const name in props) {
                    frame[name] = style?.getPropertyValue(propName(name)) || css(el, name);
                }
                return frame;
            });
            css(nodes, props);
            return all(nodes.map((el, i) => play(el, [frames[i], props], options)));
        },
    };
}

// Validate just the easing. CSS.supports also accepts lists and CSS-wide keywords.
const validEasing = memoize((easing) => {
    try {
        return new KeyframeEffect(null, [], { easing }).getTiming().easing;
    } catch (error) {
        if (!(error instanceof TypeError)) {
            throw error;
        }
        return 'linear';
    }
});

function keyframe({ offset, easing, composite, ...props }) {
    const frame = { offset, easing, composite };
    for (const name in props) {
        const prop = propName(name);
        const value = prop && propValue(prop, props[name]);
        if (prop && value !== '') {
            frame[startsWith(name, '--') ? name : camelize(name)] = value;
        }
    }
    return frame;
}
