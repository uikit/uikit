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

                this.start(e);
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

    methods: {
        start(e) {
            const tracked = drag(e, this.list, {
                // Take over a running transition right away
                threshold: this._transitioner ? 0 : this.threshold,
                inertia: 0,
                move: (delta) => this.move(isRtl ? -delta : delta),
                end: (started) => {
                    // Tap interrupted a transition, `drag` only prevents clicks after a drag
                    if (!started && this.dragging) {
                        preventClick(this.list);
                    }
                    this.end();
                },
            });

            if (!tracked) {
                return;
            }

            // Relative to the position of the current slides
            this.distance = this.lastDelta = 0;

            if (this._transitioner) {
                this.percent = this._transitioner.percent();
                this.distance -= this._transitioner.getDistance() * this.percent * this.dir;

                this._transitioner.cancel();
                this._transitioner.translate(this.percent);

                this.dragging = true;

                this.stack = [];
            } else {
                this.prevIndex = this.index;
            }
        },

        move(delta) {
            if (!delta) {
                return;
            }

            this.lastDelta = delta;
            this.distance += delta;

            const { distance } = this;
            if (distance === 0) {
                return;
            }

            this.dragging = true;
            this.dir = distance < 0 ? 1 : -1;

            let { prevIndex } = this;
            let dis = Math.abs(distance);
            let nextIndex = this.getIndex(prevIndex + this.dir);
            let width = getDistance.call(this, prevIndex, nextIndex);

            while (nextIndex !== prevIndex && dis > width) {
                this.distance += width * this.dir;

                prevIndex = nextIndex;
                dis -= width;
                nextIndex = this.getIndex(prevIndex + this.dir);
                width = getDistance.call(this, prevIndex, nextIndex);
            }

            this.percent = dis / width;

            this._seek(prevIndex, nextIndex);
            this._transitioner = this._translate(
                this.percent,
                prevIndex,
                prevIndex !== nextIndex && nextIndex,
            );
        },

        end() {
            if (this.dragging) {
                if (this.index === this.prevIndex) {
                    this.dragging = null;
                    this.percent = 1 - this.percent;
                    this.dir *= -1;
                    this._show(false, this.index, true);
                    this._transitioner = null;
                } else {
                    // Return to the previous slide if the direction was reversed
                    const dirChange = this.dir < 0 === this.lastDelta < 0;
                    const dir = dirChange ? -this.dir : this.dir;
                    const index = dirChange ? this.index : this.prevIndex;

                    if (dirChange) {
                        this.percent = 1 - this.percent;
                    }

                    // Swap while still dragging, so it's not treated as a new transition
                    this.dir = dir;
                    this._seek(index, this.getIndex(index + dir, index));
                    this.index = index;

                    this.dragging = null;
                    this.show(dir > 0 ? 'next' : 'previous', true);
                }
            }

            this.percent = null;
        },
    },
};

function getDistance(prev, next) {
    return (
        this._getTransitioner(prev, prev !== next && next).getDistance() ||
        this.slides[prev].offsetWidth
    );
}
