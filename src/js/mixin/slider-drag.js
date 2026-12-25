import { css, isRtl, pointerDown } from 'uikit-util';
import { drag, preventClick, touchAction, touchMoveEvent } from './internal/drag';

export default {
    props: {
        draggable: [Boolean, true],
    },

    data: {
        threshold: 10,
    },

    events: [
        {
            name: pointerDown,

            delegate: ({ selList }) => `${selList} > *`,

            handler(e) {
                if (!this.draggable || this.parallax || this.length < 2) {
                    return;
                }

                start(this, e);
            },
        },

        {
            name: 'dragstart',

            handler(e) {
                e.preventDefault();
            },
        },

        touchMoveEvent(({ draggable, parallax }) => draggable && !parallax),
    ],

    update: {
        write() {
            css(this.list, 'touchAction', this.draggable && !this.parallax ? touchAction() : '');
        },

        events: ['resize'],
    },
};

function start(cmp, e) {
    // Relative to the position of the current slides
    const state = { distance: 0, lastDelta: 0 };
    const abort = drag(e, cmp.list, {
        // Take over a running transition right away
        threshold: cmp._transitioner ? 0 : cmp.threshold,
        inertia: 0,
        scope: cmp.$scope,
        move: (delta) => move(cmp, state, isRtl ? -delta : delta),
        end: (started) => {
            // Tap interrupted a transition, `drag` only prevents clicks after a drag
            if (!started && cmp.dragging) {
                preventClick(cmp.list);
            }
            end(cmp, state);
        },
    });

    if (!abort) {
        return;
    }

    cmp._abortDrag = abort;

    if (cmp._transitioner) {
        cmp.percent = cmp._transitioner.percent();
        cmp._transitioner.cancel();
        cmp._transitioner.translate(cmp.percent);

        // Bouncing back from an edge, turn it into the drag past that edge
        if (cmp.index === cmp.prevIndex) {
            reverse(cmp);
        }

        state.distance -= cmp._transitioner.getDistance() * cmp.percent * cmp.dir;

        cmp.dragging = true;

        cmp.stack = [];
    } else {
        cmp.prevIndex = cmp.index;
    }
}

function move(cmp, state, delta) {
    if (!delta) {
        return;
    }

    state.lastDelta = delta;
    state.distance += delta;

    const { distance } = state;
    if (distance === 0) {
        return;
    }

    cmp.dragging = true;
    cmp.dir = distance < 0 ? 1 : -1;

    let { prevIndex } = cmp;
    let dis = Math.abs(distance);
    let nextIndex = cmp.getIndex(prevIndex + cmp.dir);
    let width = getDistance(cmp, prevIndex, nextIndex);

    while (nextIndex !== prevIndex && dis > width) {
        state.distance += width * cmp.dir;

        prevIndex = nextIndex;
        dis -= width;
        nextIndex = cmp.getIndex(prevIndex + cmp.dir);
        width = getDistance(cmp, prevIndex, nextIndex);
    }

    cmp.percent = dis / width;

    cmp._seek(prevIndex, nextIndex);
    cmp._transitioner = cmp._translate(
        cmp.percent,
        prevIndex,
        prevIndex !== nextIndex && nextIndex,
    );
}

function end(cmp, state) {
    if (cmp.dragging) {
        const edge = cmp.index === cmp.prevIndex;
        // Return to the previous slide if the direction was reversed
        const reversed = !edge && state.lastDelta * cmp.dir > 0;

        if (edge || reversed) {
            reverse(cmp);
        }

        if (reversed) {
            // Swap while still dragging, so it's not treated as a new transition
            cmp._seek(cmp.index, cmp.prevIndex);
        }

        cmp.index = cmp.prevIndex;
        cmp.dragging = false;

        if (edge) {
            cmp._show(false, cmp.index, true);
        } else {
            cmp.show(cmp.dir > 0 ? 'next' : 'previous', true);
        }
    }

    cmp.percent = null;
}

function reverse(cmp) {
    cmp.percent = 1 - cmp.percent;
    cmp.dir *= -1;
}

function getDistance(cmp, prev, next) {
    return (
        cmp._getTransitioner(prev, prev !== next && next).getDistance() ||
        cmp.slides[prev].offsetWidth
    );
}
