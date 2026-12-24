import { css, dimensions, flipPosition, includes, isRtl, scrollParent, toPx } from 'uikit-util';
import { getViewport, positionAt } from './internal/position';

export { commonScrollParents, dirs } from './internal/position';

export default {
    props: {
        pos: [String, `bottom-${isRtl ? 'right' : 'left'}`],
        offset: [Boolean, false],
        flip: [Boolean, true],
        shift: [Boolean, true],
        inset: [Boolean, false],
    },

    connected() {
        this.pos = [...this.$props.pos.split('-'), 'center'].slice(0, 2);
        [this.dir, this.align] = this.pos;
        this.axis = includes(['top', 'bottom'], this.dir) ? 'y' : 'x';
    },

    methods: {
        positionAt(element, target, boundary) {
            const offset = [this.getPositionOffset(element), this.getShiftOffset(element)];
            const attach = {
                element: [this.inset ? this.dir : flipPosition(this.dir), this.align],
                target: [this.dir, this.align],
            };

            // Steps expect `[x, y]`
            const main = this.axis === 'x' ? 0 : 1;
            if (main) {
                [offset, attach.element, attach.target].forEach((values) => values.reverse());
            }

            const restoreScrollPosition = storeScrollPosition(element);

            // Prevent the unpositioned element from causing scrollbars
            const elDim = dimensions(element);
            css(element, { top: -elDim.height, left: -elDim.width });

            const placement = positionAt(element, target, {
                main,
                attach,
                offset,
                boundary,
                flip: this.flip,
                shift: this.shift,
                viewportOffset: this.getViewportOffset(element),
            });

            restoreScrollPosition();

            return placement;
        },

        getPositionOffset(element = this.$el) {
            return (
                toPx(
                    this.offset === false ? css(element, '--uk-position-offset') : this.offset,
                    this.axis === 'x' ? 'width' : 'height',
                    element,
                ) *
                (includes(['left', 'top'], this.dir) ? -1 : 1) *
                (this.inset ? -1 : 1)
            );
        },

        getShiftOffset(element = this.$el) {
            return this.align === 'center'
                ? 0
                : toPx(
                      css(element, '--uk-position-shift-offset'),
                      this.axis === 'y' ? 'width' : 'height',
                      element,
                  ) * (includes(['left', 'top'], this.align) ? 1 : -1);
        },

        getViewportOffset(element) {
            return toPx(css(element, '--uk-position-viewport-offset'));
        },
    },
};

// Area available to positionAt along axis `i` (0 = x, 1 = y)
export function getPositionArea(cmp, element, target, boundary, i) {
    return getViewport(element, target[i], cmp.getViewportOffset(element), boundary, i);
}

export function storeScrollPosition(element) {
    const scrollElement = scrollParent(element);
    const { scrollTop } = scrollElement;

    return () => {
        if (scrollTop !== scrollElement.scrollTop) {
            scrollElement.scrollTop = scrollTop;
        }
    };
}
