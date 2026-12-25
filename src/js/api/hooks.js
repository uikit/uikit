import LOG from 'virtual:log';
import { createScope } from '../util/scope';
import { initComputedUpdates } from './computed';
import { initEvents } from './events';
import { log } from './log';
import { initObservers } from './observer';
import { initProps, initPropsObserver } from './props';
import { callUpdate, initUpdates } from './update';
import { initWatches } from './watch';

export function callHook(instance, hook) {
    LOG && log(instance, hook);
    instance.$options[hook]?.forEach((handler) => handler.call(instance));
}

export function callConnected(instance) {
    // The element may already be removed again
    if (instance._connected || !instance.$el?.isConnected) {
        return;
    }

    initProps(instance);

    // Components must not dispose their scope
    const { dispose, ...scope } = createScope();
    instance.$scope = scope;
    instance._disposeScope = dispose;

    callHook(instance, 'beforeConnect');
    instance._connected = true;

    // Before events and observers, which may register watches
    initWatches(instance);
    initEvents(instance);
    initUpdates(instance);
    initObservers(instance);

    initPropsObserver(instance);
    // After events and observers, which may register computed targets
    initComputedUpdates(instance);

    callHook(instance, 'connected');
    callUpdate(instance);
}

export function callDisconnected(instance) {
    if (!instance._connected) {
        return;
    }

    callHook(instance, 'beforeDisconnect');

    // The hook may have destroyed the instance
    if (!instance._connected) {
        return;
    }

    instance._connected = false;

    instance._disposeScope();
    instance.$scope = instance._disposeScope = null;

    callHook(instance, 'disconnected');
}
