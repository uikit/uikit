export function awaitFrame() {
    return new Promise((resolve) => requestAnimationFrame(resolve));
}

export function awaitTimeout(timeout) {
    return new Promise((resolve) => setTimeout(resolve, timeout));
}

// Resolves to true once all animations finish, or false as soon as one is canceled
export function awaitAnimations(animations) {
    return Promise.all(animations.map(({ finished }) => finished)).then(
        () => true,
        () => false,
    );
}
