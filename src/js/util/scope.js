// Collects cleanup functions and observers, skips falsy values
export function createScope() {
    const cleanups = new Set();
    return {
        add(...items) {
            items.filter(Boolean).forEach((item) => cleanups.add(item));
            return this;
        },
        delete: (item) => cleanups.delete(item),
        dispose() {
            // Later cleanups may depend on earlier ones
            for (const item of [...cleanups].reverse()) {
                if (cleanups.delete(item)) {
                    item.disconnect ? item.disconnect() : item();
                }
            }
        },
    };
}
