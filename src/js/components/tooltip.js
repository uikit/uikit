import {
    append,
    attr,
    flipPosition,
    data as getData,
    includes,
    isFocusable,
    isTouch,
    matches,
    offset,
    on,
    once,
    pointerDown,
    pointerEnter,
    pointerLeave,
    remove,
} from 'uikit-util';
import { generateId } from '../api/instance';
import { parseOptions } from '../api/options';
import Container from '../mixin/container';
import { onParentScroll } from '../mixin/event';
import Position from '../mixin/position';
import Togglable from '../mixin/togglable';
import { addLayer } from '../util/layer';
import { createScope } from '../util/scope';

export default {
    mixins: [Container, Togglable, Position],

    data: {
        pos: 'top',
        animation: ['uk-animation-scale-up'],
        duration: 100,
        cls: 'uk-active',
    },

    connected() {
        makeFocusable(this.$el);
    },

    disconnected() {
        this.hide();
    },

    methods: {
        show() {
            if (this.showScope) {
                return;
            }

            const { delay = 0, title } = parseProps(this.$options);

            if (!title) {
                return;
            }

            const titleAttr = attr(this.$el, 'title');
            const id = generateId(this);
            attr(this.$el, { title: null, 'aria-describedby': id });

            const timer = setTimeout(() => this._show(title, id), delay);

            this.showScope = createScope().add(
                () => clearTimeout(timer),
                () => attr(this.$el, { title: titleAttr, 'aria-describedby': null }),
                on(this.$el, ['blur', pointerLeave], (e) => {
                    if (
                        !isTouch(e) &&
                        !(e.type === pointerLeave && matches(this.$el, 'input:focus'))
                    ) {
                        this.hide();
                    }
                }),
            );
        },

        hide() {
            const { tooltip, showScope } = this;
            this.tooltip = this.showScope = null;
            showScope?.dispose();

            if (this.isToggled(tooltip || null)) {
                this.toggleElement(tooltip, false, false);
            }

            remove(tooltip);
        },

        async _show(title, id) {
            const tooltip = append(
                this.container,
                `<div id="${id}" class="uk-${this.$options.name}" role="tooltip">
                    <div class="uk-${this.$options.name}-inner">${title}</div>
                 </div>`,
            );
            this.tooltip = tooltip;

            once(tooltip, 'toggled', () => {
                // Hidden during `beforeshow`
                if (this.tooltip !== tooltip) {
                    return;
                }

                const update = () => this.positionAt(tooltip, this.$el);
                update();

                const [dir, align] = getAlignment(tooltip, this.$el, this.pos);

                this.origin =
                    this.axis === 'y'
                        ? `${flipPosition(dir)}-${align}`
                        : `${align}-${flipPosition(dir)}`;

                this.showScope.add(
                    addLayer(tooltip, this.hide),
                    on(document, pointerDown, ({ target }) => {
                        if (!this.$el.contains(target)) {
                            this.hide();
                        }
                    }),
                    onParentScroll(this.$el, update),
                );
            });

            // A canceled show must not hide a newer one
            if (!(await this.toggleElement(tooltip, true)) && this.tooltip === tooltip) {
                this.hide();
            }
        },
    },

    events: {
        // Clicking a button doesn't focus it in all browsers
        // https://developer.mozilla.org/en-US/docs/Web/HTML/Element/button#clicking_and_focus
        [`focus ${pointerEnter} ${pointerDown}`](e) {
            if ((!isTouch(e) || e.type === pointerDown) && document.readyState !== 'loading') {
                this.show();
            }
        },
    },
};

function makeFocusable(el) {
    if (!isFocusable(el)) {
        el.tabIndex = 0;
    }
}

function getAlignment(el, target, [dir, align]) {
    const elOffset = offset(el);
    const targetOffset = offset(target);
    const properties = [
        ['left', 'right'],
        ['top', 'bottom'],
    ];

    for (const props of properties) {
        if (elOffset[props[0]] >= targetOffset[props[1]]) {
            dir = props[1];
            break;
        }
        if (elOffset[props[1]] <= targetOffset[props[0]]) {
            dir = props[0];
            break;
        }
    }

    const props = includes(properties[0], dir) ? properties[1] : properties[0];
    align = props.find((prop) => elOffset[prop] === targetOffset[prop]) || 'center';

    return [dir, align];
}

function parseProps(options) {
    const { el, id, data } = options;
    return {
        title: getData(el, 'title'),
        delay: getData(el, 'delay'),
        ...parseOptions(getData(el, id), ['title']),
        ...data,
    };
}
