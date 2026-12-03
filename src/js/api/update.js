import { assign, isPlainObject } from 'uikit-util';

export function initUpdates(instance) {
    instance._data = {};
    instance._updates = [...(instance.$options.update || [])];

    instance._disconnect.push(() => (instance._updates = instance._data = null));
}

export function prependUpdate(instance, update) {
    instance._updates.unshift(update);
}

// Updates of all instances queued in the same task are batched: all reads run before all writes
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

    // Updates queued while reading are read in this same pass. An instance stays queued until
    // its reads are done, so updates it queues itself join the types currently being read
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
