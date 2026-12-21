import { includes, isFunction, isString } from 'uikit-util';
import { registerTargets } from './targets';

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

    handler = isString(handler) ? instance[handler] : handler.bind(instance);

    if (isFunction(options)) {
        options = options.call(instance, instance);
    }

    let observer;
    target = registerTargets(instance, target, key, (targets, prev) => {
        for (const target of prev) {
            if (!includes(targets, target)) {
                if (observer.unobserve) {
                    observer.unobserve(target);
                } else {
                    observer.disconnect();
                }
            }
        }

        for (const target of targets) {
            if (!includes(prev, target) || !observer.unobserve) {
                observer.observe(target, options);
            }
        }
    });

    observer = observe(target, handler, options, args);

    instance._scope.add(observer);
}
