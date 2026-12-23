import {
    $,
    addClass,
    children,
    css,
    data,
    getIndex,
    includes,
    isVisible,
    toFloat,
    toNumber,
    toggleClass,
} from 'uikit-util';
import { intersection, resize } from '../api/observables';
import Class from '../mixin/class';
import Slider, { speedUp } from '../mixin/slider';
import SliderParallax from '../mixin/slider-parallax';
import SliderReactive from '../mixin/slider-reactive';
import SliderPreload from './internal/slider-preload';
import {
    getActives,
    getItems,
    isFinite,
    measure,
    measureWidths,
    sum,
} from './internal/slider-geometry';
import Transitioner from './internal/slider-transitioner';

export default {
    mixins: [Class, Slider, SliderReactive, SliderParallax, SliderPreload],

    props: {
        center: [Boolean, false],
        sets: [Boolean, false],
        active: [String, 'all'],
    },

    data: {
        attrItem: 'uk-slider-item',
        selList: '.uk-slider-items',
        selNav: '.uk-slider-nav',
        clsContainer: 'uk-slider-container',
    },

    computed: {
        finite({ finite }) {
            return finite || isFinite(measureWidths(this.list, this.slides), this.center);
        },

        minIndex() {
            return (this.finite && this.sets?.[0]) || 0;
        },

        maxIndex() {
            if (!this.finite || (this.center && !this.sets)) {
                return this.length - 1;
            }

            if (this.center) {
                return this.sets.at(-1);
            }

            let lft = 0;
            const { widths, max } = measureWidths(this.list, this.slides);
            const index = widths.findIndex((width) => {
                // 0.005: Firefox reports different widths for calc(100% / 3)
                if (lft >= max - 0.005) {
                    return true;
                }

                lft += width;
            });

            return ~index ? index : this.length - 1;
        },

        sets({ sets: enabled }) {
            if (!enabled || this.parallax) {
                return;
            }

            let left = 0;
            const sets = [];
            const { width, widths } = measureWidths(this.list, this.slides);
            for (let i = 0; i < this.length; i++) {
                const slideWidth = widths[i];

                if (left + slideWidth > width) {
                    left = 0;
                }

                if (this.center) {
                    if (
                        left < width / 2 &&
                        left + slideWidth + widths[getIndex(i + 1, this.slides)] / 2 > width / 2
                    ) {
                        sets.push(i);
                        left = (width - slideWidth) / 2;
                    }
                } else if (left === 0) {
                    sets.push(Math.min(i, this.maxIndex));
                }

                left += slideWidth;
            }

            if (!sets.length) {
                return;
            }

            // Slides after the last centered one that don't fit beside it
            const last = sets.at(-1);
            if (this.center && sum(widths.slice(last + 1)) > (width - widths[last]) / 2 + 1) {
                sets.push(this.length - 1);
            }

            return sets;
        },

        slides() {
            return children(this.list).filter(isVisible);
        },
    },

    connected() {
        toggleClass(this.$el, this.clsContainer, !$(`.${this.clsContainer}`, this.$el));
    },

    observe: [
        resize({
            target: ({ list, $el }) => [$el, ...children(list)],
        }),
        intersection({
            handler(entries) {
                for (const { target, isIntersecting } of entries) {
                    target.inert = !isIntersecting;
                }
            },
            target: ({ list }) => children(list),
            args: { intersecting: false },
            options: ({ $el }) => ({ root: $el, rootMargin: '0px -10px' }),
        }),
    ],

    update: {
        write() {
            for (const el of this.navItems) {
                const index = toNumber(data(el, this.attrItem));
                if (index !== false) {
                    el.hidden =
                        !this.maxIndex ||
                        index > this.maxIndex ||
                        (this.sets && !includes(this.sets, index));
                }
            }

            this.reorder();
            if (!this.parallax) {
                this._translate(1);
            }

            this.updateActiveClasses();
        },

        events: ['resize'],
    },

    events: {
        beforeitemshow(e) {
            const diff = Math.abs(
                this.index -
                    this.prevIndex +
                    ((this.dir > 0 && this.index < this.prevIndex) ||
                    (this.dir < 0 && this.index > this.prevIndex)
                        ? (this.maxIndex + 1) * this.dir
                        : 0),
            );

            if (!this.dragging && diff > 1) {
                this._enqueue(this.dir > 0 ? 'next' : 'previous', diff);
                e.preventDefault();
                return;
            }

            const index =
                this.dir < 0 || !this.slides[this.prevIndex] ? this.index : this.prevIndex;
            const { widths, totalWidth } = measureWidths(this.list, this.slides);
            const avgWidth = totalWidth / this.length;
            this.duration = speedUp(avgWidth / this.velocity) * (widths[index] / avgWidth);

            this.reorder();
        },

        itemshow() {
            if (~this.prevIndex) {
                const { list, slides, center, prevIndex, index } = this;
                const { itemIn } = getItems(
                    measure(list, slides),
                    slides[prevIndex],
                    slides[index],
                    center,
                );
                addClass(itemIn, this.clsActive);
            }
            this.updateActiveClasses(this.prevIndex);
        },

        itemshown() {
            this.updateActiveClasses();
        },
    },

    methods: {
        _createTransitioner(prev, next, dir, options) {
            const { list, slides, center } = this;
            const geometry = measure(list, slides);
            return Transitioner(prev, next, dir, { ...options, list, geometry, center });
        },

        reorder() {
            const { slides, dir } = this;
            const orders = slides.map(() => '');

            if (!this.finite) {
                const index = dir > 0 && slides[this.prevIndex] ? this.prevIndex : this.index;

                for (const i of slides.keys()) {
                    if (dir > 0 && i < index) {
                        orders[i] = 1;
                    } else if (dir < 0 && i >= this.index) {
                        orders[i] = -1;
                    }
                }

                if (this.center) {
                    const { width, widths } = measureWidths(this.list, this.slides);
                    let left = (width - widths[index]) / 2;
                    let j = 0;

                    while (left > 0) {
                        const slideIndex = this.getIndex(--j + index, index);

                        orders[slideIndex] = slideIndex > index ? -2 : -1;
                        left -= widths[slideIndex];
                    }
                }
            }

            slides.forEach((slide, i) => css(slide, 'order', orders[i]));
        },

        updateActiveClasses(currentIndex = this.index) {
            const { list, slides, center } = this;
            const actives =
                this.active === 'all'
                    ? getActives(
                          measure(list, slides),
                          slides[currentIndex] || slides[this.index],
                          center,
                      )
                    : [slides[this.getValidIndex(currentIndex)]];

            const activeClasses = [
                this.clsActive,
                !this.sets || includes(this.sets, toFloat(this.index)) ? this.clsActivated : '',
            ];
            for (const slide of this.slides) {
                toggleClass(slide, activeClasses, includes(actives, slide));
            }
        },

        getValidIndex(index = this.index, prevIndex = this.prevIndex, dir = this.dir) {
            index = this.getIndex(index, prevIndex);

            if (!this.sets) {
                return index;
            }

            let prev;

            do {
                if (includes(this.sets, index)) {
                    return index;
                }

                prev = index;
                index = this.getIndex(index + dir, prevIndex);
            } while (index !== prev);

            return index;
        },

        getAdjacentSlides() {
            const { width, widths } = measureWidths(this.list, this.slides);
            const left = -width;
            const right = width * 2;
            const slideWidth = widths[this.index];
            const slideLeft = this.center ? (width - slideWidth) / 2 : 0;
            const slides = new Set();
            for (const i of [-1, 1]) {
                let currentLeft = slideLeft + (i > 0 ? slideWidth : 0);
                let j = 0;
                do {
                    const index = this.getIndex(this.index + i + j++ * i);
                    currentLeft += widths[index] * i;
                    slides.add(this.slides[index]);
                } while (this.length > j && currentLeft > left && currentLeft < right);
            }
            return [...slides];
        },

        getIndexAt(percent) {
            const { widths, totalWidth } = measureWidths(this.list, this.slides);
            const width = (i) => widths.at(i) ?? 0;
            let index = -1;
            const scrollDist = this.center
                ? totalWidth - (width(0) + width(-1)) / 2
                : sum(widths.slice(0, this.maxIndex));

            let dist = percent * scrollDist;
            let slidePercent;

            do {
                const slideWidth = width(++index);
                const slideDist = this.center ? (slideWidth + width(index + 1)) / 2 : slideWidth;
                slidePercent = (dist / slideDist) % 1;
                dist -= slideDist;
            } while (dist >= 0 && index < this.maxIndex);

            return [index, slidePercent];
        },
    },
};
