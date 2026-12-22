// Collects cleanup functions and observers to dispose them together, skips falsy values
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
