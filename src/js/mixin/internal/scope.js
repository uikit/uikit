// Collects cleanup functions and observers, skipping falsy values, and disposes them together
export function createScope() {
    const cleanups = [];
    return {
        add(...items) {
            cleanups.push(...items.filter(Boolean));
            return this;
        },
        dispose: () => cleanups.splice(0).forEach((fn) => (fn.disconnect ? fn.disconnect() : fn())),
    };
}
