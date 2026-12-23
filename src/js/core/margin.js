import { children, isRtl, toggleClass } from 'uikit-util';
import { mutation, resize } from '../api/observables';
import { getRows } from '../util/rows';

export default {
    props: {
        margin: [String, 'uk-margin-small-top'],
        firstRow: [Boolean, false],
        firstColumn: [Boolean, 'uk-first-column'],
    },

    observe: [
        mutation({
            options: {
                childList: true,
            },
        }),
        mutation({
            options: {
                attributes: true,
                attributeFilter: ['style'],
            },
        }),
        resize({
            handler(mutations) {
                for (const {
                    target,
                    borderBoxSize: [{ inlineSize, blockSize }],
                } of mutations) {
                    if (target === this.$el && !inlineSize && !blockSize) {
                        return;
                    }
                }
                this.$emit('resize');
            },
            target: ({ $el }) => [$el, ...children($el)],
        }),
    ],

    update: {
        read() {
            return {
                rows: getRows(children(this.$el)),
            };
        },

        write({ rows }) {
            for (const row of rows) {
                for (const el of row) {
                    toggleClass(el, this.margin, rows[0] !== row);
                    toggleClass(el, this.firstRow, rows[0] === row);
                    toggleClass(el, this.firstColumn, row.at(isRtl ? -1 : 0) === el);
                }
            }
        },

        events: ['resize'],
    },
};
