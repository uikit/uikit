import {
    $,
    addClass,
    children,
    css,
    data,
    dimensions,
    findIndex,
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
import { getActives, getItems, getMax, getWidth } from './internal/slider-geometry';
import Transitioner from './internal/slider-transitioner';

export default {
    mixins: [Class, Slider, SliderReactive, SliderParallax, SliderPreload],

    props: {
        center: Boolean,
        sets: Boolean,
        active: String,
    },

    data: {
        center: false,
        sets: false,
        attrItem: 'uk-slider-item',
        selList: '.uk-slider-items',
        selNav: '.uk-slider-nav',
        clsContainer: 'uk-slider-container',
        active: 'all',
    },

    computed: {
        slideWidths() {
            return this.slides.map((el) => dimensions(el).width);
        },

        finite({ finite }) {
            return finite || isFinite(this.list, this.center);
        },

        maxIndex() {
            if (!this.finite || (this.center && !this.sets)) {
                return this.length - 1;
            }

            if (this.center) {
                return this.sets.at(-1);
            }

            let lft = 0;
            const max = getMax(this.list);
            const index = findIndex(this.slides, (el) => {
                // 0.005: FF reports different widths for (calc(100% / 3))
                if (lft >= max - 0.005) {
                    return true;
                }

                lft += dimensions(el).width;
            });

            return ~index ? index : this.length - 1;
        },

        sets({ sets: enabled }) {
            if (!enabled || this.parallax) {
                return;
            }

            let left = 0;
            const sets = [];
            const width = dimensions(this.list).width;
            for (let i = 0; i < this.length; i++) {
                const slideWidth = dimensions(this.slides[i]).width;

                if (left + slideWidth > width) {
                    left = 0;
                }

                if (this.center) {
                    if (
                        left < width / 2 &&
                        left +
                            slideWidth +
                            dimensions(this.slides[getIndex(i + 1, this.slides)]).width / 2 >
                            width / 2
                    ) {
                        sets.push(i);
                        left = (width - slideWidth) / 2;
                    }
                } else if (left === 0) {
                    sets.push(Math.min(i, this.maxIndex));
                }

                left += slideWidth;
            }

            if (sets.length) {
                return sets;
            }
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
            if (
                !this.dragging &&
                this.sets &&
                this.stack.length < 2 &&
                !includes(this.sets, this.index)
            ) {
                this.index = this.getValidIndex();
            }

            const diff = Math.abs(
                this.index -
                    this.prevIndex +
                    ((this.dir > 0 && this.index < this.prevIndex) ||
                    (this.dir < 0 && this.index > this.prevIndex)
                        ? (this.maxIndex + 1) * this.dir
                        : 0),
            );

            if (!this.dragging && diff > 1) {
                for (let i = 0; i < diff; i++) {
                    this.stack.splice(1, 0, this.dir > 0 ? 'next' : 'previous');
                }

                e.preventDefault();
                return;
            }

            const index =
                this.dir < 0 || !this.slides[this.prevIndex] ? this.index : this.prevIndex;
            const avgWidth = getWidth(this.list) / this.length;
            this.duration =
                speedUp(avgWidth / this.velocity) *
                (dimensions(this.slides[index]).width / avgWidth);

            this.reorder();
        },

        itemshow() {
            if (~this.prevIndex) {
                const { list, slides, center, prevIndex, index } = this;
                const { itemIn } = getItems(list, slides[prevIndex], slides[index], center);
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
            const { list, center } = this;
            return Transitioner(prev, next, dir, { ...options, list, center });
        },

        reorder() {
            if (this.finite) {
                css(this.slides, 'order', '');
                return;
            }

            const index = this.dir > 0 && this.slides[this.prevIndex] ? this.prevIndex : this.index;

            this.slides.forEach((slide, i) =>
                css(
                    slide,
                    'order',
                    this.dir > 0 && i < index ? 1 : this.dir < 0 && i >= this.index ? -1 : '',
                ),
            );

            if (!this.center || !this.length) {
                return;
            }

            const next = this.slides[index];
            let width = (dimensions(this.list).width - dimensions(next).width) / 2;
            const orders = [];
            let j = 0;

            while (width > 0) {
                const slideIndex = this.getIndex(--j + index, index);
                const slide = this.slides[slideIndex];

                orders.push([slide, slideIndex > index ? -2 : -1]);
                width -= dimensions(slide).width;
            }

            for (const [slide, order] of orders) {
                css(slide, 'order', order);
            }
        },

        updateActiveClasses(currentIndex = this.index) {
            const { list, slides, center } = this;
            const actives =
                this.active === 'all'
                    ? getActives(list, slides[currentIndex] || slides[this.index], center)
                    : [slides[this.getValidIndex(currentIndex)]];

            const activeClasses = [
                this.clsActive,
                !this.sets || includes(this.sets, toFloat(this.index)) ? this.clsActivated : '',
            ];
            for (const slide of this.slides) {
                toggleClass(slide, activeClasses, includes(actives, slide));
            }
        },

        getValidIndex(index = this.index, prevIndex = this.prevIndex) {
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
                index = this.getIndex(index + this.dir, prevIndex);
            } while (index !== prev);

            return index;
        },

        getAdjacentSlides() {
            const { width } = dimensions(this.list);
            const left = -width;
            const right = width * 2;
            const slideWidth = dimensions(this.slides[this.index]).width;
            const slideLeft = this.center ? (width - slideWidth) / 2 : 0;
            const slides = new Set();
            for (const i of [-1, 1]) {
                let currentLeft = slideLeft + (i > 0 ? slideWidth : 0);
                let j = 0;
                do {
                    const slide = this.slides[this.getIndex(this.index + i + j++ * i)];
                    currentLeft += dimensions(slide).width * i;
                    slides.add(slide);
                } while (this.length > j && currentLeft > left && currentLeft < right);
            }
            return [...slides];
        },

        getIndexAt(percent) {
            const widths = this.slideWidths;
            const width = (i) => widths.at(i) ?? 0;
            let index = -1;
            const scrollDist = this.center
                ? sum(widths) - (width(0) + width(-1)) / 2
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

function isFinite(list, center) {
    const slides = list ? children(list) : [];
    if (slides.length < 2) {
        return true;
    }

    const { width: listWidth } = dimensions(list);
    const widths = slides.map((slide) => dimensions(slide).width);
    if (!center) {
        return Math.ceil(sum(widths)) < Math.trunc(listWidth + Math.max(0, ...widths));
    }

    const listHalf = Math.trunc(listWidth / 2);
    for (const [index, slideWidth] of widths.entries()) {
        const slidesInView = new Set([index]);

        let diff = 0;
        for (const i of [-1, 1]) {
            let left = slideWidth / 2;

            let j = 0;

            while (left < listHalf) {
                const nextIndex = getIndex(index + i + j++ * i, slides);

                if (slidesInView.has(nextIndex)) {
                    return true;
                }

                left += widths[nextIndex];
                slidesInView.add(nextIndex);
            }
            diff = Math.max(
                diff,
                (slideWidth + widths[getIndex(index + i, slides)]) / 2 - (left - listHalf),
            );
        }

        if (Math.trunc(diff) > sum(widths.filter((_, i) => !slidesInView.has(i)))) {
            return true;
        }
    }

    return false;
}

function sum(values) {
    return values.reduce((total, value) => total + value, 0);
}
