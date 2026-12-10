import { children, createAnimation, css, isInView, offset, toFloat } from 'uikit-util';
import { getRows } from '../../core/margin';
import { begin, updateComponents } from './animate-utils';

const animation = createAnimation();
const hidden = { opacity: 0 };

export default async function fade(action, target, duration, stagger, placeholder) {
    const items = () => children(target).filter((el) => el !== placeholder);
    const timing = (i, opacity = 1) => ({
        duration: duration * opacity,
        delay: (i + 1) * stagger,
        easing: 'ease',
    });

    const leaving = placeholder ? [] : getRows(items()).flat();
    const opacities = leaving.map((el) => (isInView(el) ? toFloat(css(el, 'opacity')) : 0));
    const group = begin(target);
    let positions;
    if (placeholder) {
        // Sortable must move the placeholder synchronously. Only its neighbors fade.
        animation.cancel(placeholder);
        positions = new Map(items().map((el) => [el, offset(el)]));
    } else {
        animation.cancel(leaving);
        // Keep even skipped or canceled items hidden until the layout changes.
        const inline = leaving.map((el) => el.style.opacity);
        const setOpacity = (restore) => {
            leaving.forEach((el, i) => (el.style.opacity = restore ? inline[i] : '0'));
            for (const transition of leaving.flatMap((el) => el.getAnimations())) {
                if (transition.transitionProperty === 'opacity') {
                    transition.cancel();
                }
            }
        };
        setOpacity(false);
        group.restore.push(() => setOpacity(true));

        leaving.forEach((el, i) => {
            const opacity = opacities[i];
            if (opacity) {
                group.play(el, [{ opacity }, hidden], timing(group.finished.length, opacity));
            }
        });
        await Promise.all(group.finished);
        if (!group.current()) {
            return;
        }
        group.reset();
    }

    const oldHeight = css(target, 'height');
    animation.cancel(target);
    action();

    // Let Grid update its margins and height before measuring the new layout.
    await updateComponents(target);
    if (!group.current()) {
        return;
    }

    const newHeight = css(target, 'height');

    const fading = items().filter((el) => !positions || moved(el, positions.get(el)));
    const nodes = getRows(fading).flat();

    // Keep an interrupted fade-in at its current opacity during the delay.
    const visible = nodes.filter((el) => isInView(el));
    const transitions = visible.map((el, i) => {
        const from = animation.running(el) ? css(el, ['opacity']) : hidden;
        return animation.from(el, from, timing(i));
    });

    if (oldHeight !== newHeight) {
        const options = { duration: duration + nodes.length * stagger, easing: 'ease' };
        // Keep Grid cells from stretching while the container changes height.
        const frames = [oldHeight, newHeight].map((height) => ({
            height,
            alignContent: 'flex-start',
        }));
        transitions.push(animation.play(target, frames, options));
    }

    await Promise.all(transitions);
    group.end();
}

function moved(el, prev) {
    const { top, left } = offset(el);
    return !prev || prev.top !== top || prev.left !== left;
}
