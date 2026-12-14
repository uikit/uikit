import { hasOwn, includes, isArray, isFunction, isString, toNodes } from 'uikit-util';
import { registerComputed } from './computed';
import { registerWatch } from './watch';

export function initObservers(instance) {
    for (const [index, observer] of (instance.$options.observe || []).entries()) {
        registerObservable(instance, observer, `_observe${index}`);
    }
}

function registerObservable(instance, observable, key) {
    let { observe, target = instance.$el, handler, options, filter, args } = observable;

    if (filter && !filter.call(instance, instance)) {
        return;
    }

    const isDynamic = isFunction(target);

    if (isDynamic) {
        // Registered once per instance, it persists across reconnects
        if (!hasOwn(instance, key)) {
            const getTargets = target;
            registerComputed(instance, key, () => {
                const targets = getTargets.call(instance, instance);
                return isArray(targets) ? toNodes(targets) : targets;
            });
        }

        target = instance[key];
    }

    handler = isString(handler) ? instance[handler] : handler.bind(instance);

    if (isFunction(options)) {
        options = options.call(instance, instance);
    }

    const observer = observe(target, handler, options, args);

    if (isDynamic && isArray(target)) {
        registerWatch(
            instance,
            { handler: updateTargets(observer, options), immediate: false },
            key,
        );
    }

    instance._disconnect.push(() => observer.disconnect());
}

function updateTargets(observer, options) {
    return (targets, prev) => {
        for (const target of prev) {
            if (!includes(targets, target)) {
                if (observer.unobserve) {
                    observer.unobserve(target);
                } else if (observer.observe) {
                    observer.disconnect();
                }
            }
        }

        for (const target of targets) {
            if (!includes(prev, target) || !observer.unobserve) {
                observer.observe(target, options);
            }
        }
    };
}
