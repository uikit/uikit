import { hasOwn, isArray, isFunction } from 'uikit-util';
import { registerComputed } from './computed';
import { registerWatch } from './watch';

// Resolves a target option, calls `update(targets, prev)` on changes if it is a function returning an array
export function registerTargets(instance, target, key, update) {
    if (!isFunction(target)) {
        return target;
    }

    // Persists across reconnects
    if (!hasOwn(instance, key)) {
        const targets = target.call(instance, instance);

        if (!isArray(targets)) {
            return targets;
        }

        registerComputed(instance, key, () => toTargets(target.call(instance, instance)));
    }

    registerWatch(instance, { handler: update, immediate: false }, key);

    return instance[key];
}

// Not `toNodes()`, targets may be non-nodes, e.g. `window`, or a single target on reconnect
function toTargets(targets) {
    return (isArray(targets) ? targets : [targets]).filter(Boolean);
}
