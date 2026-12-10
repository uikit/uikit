import { children, css, dimensions, index, isVisible, position, trigger } from 'uikit-util';
import { begin, updateComponents } from './animate-utils';

const targetProps = ['height', 'padding'];

export default async function (action, target, duration) {
    // Capture the current layout, including any interrupted animation.
    const before = new Map();
    for (const el of children(target)) {
        const frame = isVisible(el) && getProps(el);
        before.set(el, { frame, display: frame && css(el, 'display') });
    }
    const targetFrom = css(target, targetProps);

    const group = begin(target);

    // Adding, sorting, removing nodes
    await action();

    // Update e.g. Grid before measuring
    await updateComponents(target);

    if (!group.current()) {
        return;
    }

    // Get the new state, before any node is animated
    const after = children(target).map((el) => [el, isVisible(el) && getProps(el)]);
    const targetTo = css(target, targetProps);

    const options = { duration, easing: 'ease' };

    for (const [el, to] of after) {
        const previous = before.get(el);
        const from = previous?.frame;

        if (!to) {
            if (from) {
                // Keep a hidden node shown while it fades out at its previous position
                const { display } = el.style;
                css(el, 'display', previous.display);
                group.restore.push(() => css(el, 'display', display));
                group.play(el, [from, { ...from, opacity: 0 }], options);
            }
        } else if (from) {
            group.play(el, [from, { ...to, zIndex: from.zIndex }], options);
        } else {
            // Previously hidden nodes fade in, new nodes appear right away.
            group.play(el, [previous ? { ...to, opacity: 0 } : to, to], options);
        }
    }

    // All nodes are positioned absolutely, so the target height is animated too
    group.play(target, [targetFrom, targetTo], options);

    // Trigger update in e.g. parallax component
    trigger(target, 'scroll');

    // Canceling a slide releases its absolute positioning, so reset the whole layout.
    for (const run of group.finished) {
        run.then((completed) => !completed && group.end());
    }
    await Promise.all(group.finished);
    group.end();
}

// Keyframe of a node, positioned absolutely at its current place
function getProps(el) {
    const { height, width } = dimensions(el);
    const { top, left } = position(el);
    const zIndex = css(el, 'zIndex');

    return {
        opacity: css(el, 'opacity'),
        pointerEvents: 'none',
        position: 'absolute',
        zIndex: zIndex === 'auto' ? index(el) : zIndex,
        height: `${height}px`,
        width: `${width}px`,
        top: `${top}px`,
        left: `${left}px`,
        transform: 'none',
        translate: 'none',
        ...css(el, ['marginTop', 'marginLeft']),
    };
}
