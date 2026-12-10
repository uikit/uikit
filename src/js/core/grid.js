import {
    addClass,
    css,
    isRtl,
    isVisible,
    scrollRange,
    sumBy,
    toFloat,
    toggleClass,
    toPx,
} from 'uikit-util';
import { scrollRangeResize } from '../api/observables';
import Class from '../mixin/class';
import ScrollTimeline, { hasScrollTimeline } from '../mixin/scroll-timeline';
import Margin from './margin';

export default {
    extends: Margin,

    mixins: [Class, ScrollTimeline],

    name: 'grid',

    props: {
        masonry: Boolean,
        parallax: String,
        parallaxStart: String,
        parallaxEnd: String,
        parallaxJustify: Boolean,
    },

    data: {
        margin: '',
        firstRow: 'uk-first-row',
        clsStack: 'uk-grid-stack',
        masonry: false,
        parallax: 0,
        parallaxStart: 0,
        parallaxEnd: 0,
        parallaxJustify: false,
    },

    connected() {
        this.masonry && addClass(this.$el, 'uk-flex-top', 'uk-flex-wrap-top');
    },

    observe: scrollRangeResize({
        filter: ({ parallax, parallaxJustify }) =>
            hasScrollTimeline && (parallax || parallaxJustify),
    }),

    update: [
        {
            write({ rows }) {
                toggleClass(this.$el, this.clsStack, !rows.some((row) => row.length > 1));
            },

            events: ['resize'],
        },

        {
            read(data) {
                const { rows } = data;
                let { masonry, parallax, parallaxJustify } = this;

                // Without scroll timelines, the grid is shown without parallax effect
                parallax = hasScrollTimeline ? Math.max(0, toPx(parallax)) : 0;
                parallaxJustify &&= hasScrollTimeline;

                // Filter component makes elements positioned absolute
                if (
                    !(masonry || parallax || parallaxJustify) ||
                    positionedAbsolute(rows) ||
                    rows[0].some((el, i) =>
                        rows.some((row) => row[i] && row[i].offsetWidth !== el.offsetWidth),
                    )
                ) {
                    return (data.translates = data.scrollColumns = data.items = false);
                }

                let gutter = toFloat(css(this.$el, 'row-gap'));

                let columns;
                let translates;
                if (masonry) {
                    [columns, translates] = applyMasonry(rows, gutter, masonry === 'next');
                } else {
                    columns = transpose(rows);
                }

                const columnHeights = columns.map(
                    (column) => sumBy(column, 'offsetHeight') + gutter * (column.length - 1),
                );
                const height = Math.max(0, ...columnHeights);

                let scrollColumns;
                if (parallax || parallaxJustify) {
                    scrollColumns = columnHeights.map((hgt, i) =>
                        parallaxJustify ? height - hgt + parallax : parallax / (i % 2 || 8),
                    );
                    if (!parallaxJustify) {
                        parallax = Math.max(
                            ...columnHeights.map((hgt, i) => hgt + scrollColumns[i] - height),
                        );
                    }
                }

                // Keyframes are kept while only the scroll range changes
                const items = columns.flatMap((column, i) =>
                    column.map((el, j) => {
                        const [x, y] = translates?.[i][j] ?? [0, 0];
                        const scroll = scrollColumns?.[i] ?? 0;
                        const translate = (percent) => ({
                            translate: `${x}px ${y + percent * scroll}px`,
                        });

                        return { el, translate, keyframes: [translate(0), translate(1)] };
                    }),
                );

                return {
                    items,
                    translates,
                    scrollColumns,
                    // Reserve space for translated items
                    height: translates ? height + parallax : '',
                    padding: translates ? '' : parallax || '',
                };
            },

            write({ height, padding }) {
                css(this.$el, { height, paddingBottom: padding });
            },

            events: ['resize'],
        },

        {
            read({ rows, scrollColumns }) {
                // Hidden grids are updated once shown, on the resize of the grid
                if (!isVisible(this.$el)) {
                    return false;
                }

                return {
                    range:
                        scrollColumns && !positionedAbsolute(rows)
                            ? scrollRange(this.$el, this.parallaxStart, this.parallaxEnd)
                            : false,
                };
            },

            write({ items, range, translates }) {
                this.animateOnScroll(
                    range || translates
                        ? items.map(({ el, translate, keyframes }) => [
                              el,
                              {
                                  range,
                                  keyframes: range && keyframes,
                                  style: translate(range ? range.percent : 0),
                              },
                          ])
                        : [],
                );
            },

            events: ['resize', 'scrollRange'],
        },
    ],
};

function positionedAbsolute(rows) {
    return rows.flat().some((el) => css(el, 'position') === 'absolute');
}

function applyMasonry(rows, gutter, next) {
    const columns = [];
    const translates = [];
    const columnHeights = Array(rows[0].length).fill(0);
    let rowHeights = 0;
    for (let row of rows) {
        const cells = isRtl ? row.slice().reverse() : row;

        let height = 0;
        for (const j in cells) {
            const { offsetWidth, offsetHeight } = cells[j];
            const index = next ? j : columnHeights.indexOf(Math.min(...columnHeights));
            push(columns, index, cells[j]);
            push(translates, index, [
                (index - j) * offsetWidth * (isRtl ? -1 : 1),
                columnHeights[index] - rowHeights,
            ]);
            columnHeights[index] += offsetHeight + gutter;
            height = Math.max(height, offsetHeight);
        }

        rowHeights += height + gutter;
    }

    return [columns, translates];
}

function transpose(rows) {
    const columns = [];
    for (const row of rows) {
        for (const i in row) {
            push(columns, i, row[i]);
        }
    }
    return columns;
}

function push(array, index, value) {
    array[index] ||= [];
    array[index].push(value);
}
