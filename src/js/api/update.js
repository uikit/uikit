import { assign, isFunction, isPlainObject } from 'uikit-util';

export function initUpdates(instance) {
    instance._data = {};
    instance._updates = (instance.$options.update || []).map((update) =>
        isFunction(update) ? { read: update } : update,
    );

    instance.$scope.add(() => (instance._updates = instance._data = null));
}

// Batches the updates of all instances queued in a task: all reads run before all writes
const queue = new Map();
let scheduled = false;

export function callUpdate(instance, e = 'update') {
    if (!instance._connected || !instance._updates.length) {
        return;
    }

    if (!scheduled) {
        scheduled = true;
        queueMicrotask(flush);
    }

    let types = queue.get(instance);
    if (!types) {
        queue.set(instance, (types = new Set()));
    }

    types.add(e.type || e);
}

function flush() {
    scheduled = false;
    const writes = [];

    // Updates queued while reading join this pass. Instances stay queued until read,
    // so updates they queue themselves join too.
    for (const [instance, types] of queue) {
        try {
            if (!instance._connected) {
                continue;
            }

            if (!instance._updateCount) {
                instance._updateCount = 0;
                requestAnimationFrame(() => (instance._updateCount = 0));
            }

            if (instance._updateCount < 10) {
                instance._updateCount++;
                runReads(instance, types, writes);
            }
        } catch (e) {
            console.error(e);
        } finally {
            queue.delete(instance);
        }
    }

    for (const write of writes) {
        try {
            write();
        } catch (e) {
            console.error(e);
        }
    }
}

function runReads(instance, types, writes) {
    for (const { read, write, events = [] } of instance._updates) {
        if (!types.has('update') && !events.some((type) => types.has(type))) {
            continue;
        }

        let result;
        if (read) {
            try {
                result = read.call(instance, instance._data, types);
            } catch (e) {
                console.error(e);
                continue;
            }

            if (result && isPlainObject(result)) {
                assign(instance._data, result);
            }
        }

        if (write && result !== false) {
            writes.push(() => instance._connected && write.call(instance, instance._data, types));
        }
    }
}
