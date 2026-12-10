import {
    $,
    append,
    apply,
    createAnimation,
    css,
    parent,
    pointerEnter,
    pointerLeave,
    remove,
    trigger,
} from 'uikit-util';
import Container from '../mixin/container';
import { maybeDefaultPreventClick } from '../mixin/event';

const messageTransition = createAnimation();

export default {
    mixins: [Container],

    functional: true,

    args: ['message', 'status'],

    data: {
        message: '',
        status: '',
        timeout: 5000,
        duration: 400,
        group: '',
        pos: 'top-center',
        clsContainer: 'uk-notification',
        clsClose: 'uk-notification-close',
        clsMsg: 'uk-notification-message',
    },

    install,

    created() {
        const posClass = `${this.clsContainer}-${this.pos}`;
        const containerAttr = `data-${this.clsContainer}-container`;
        const container =
            $(`.${posClass}[${containerAttr}]`, this.container) ||
            append(
                this.container,
                `<div class="${this.clsContainer} ${posClass}" ${containerAttr}></div>`,
            );

        this.$mount(
            append(
                container,
                `<div class="${this.clsMsg}${
                    this.status ? ` ${this.clsMsg}-${this.status}` : ''
                }" role="alert">
                    <a href class="${this.clsClose}" data-uk-close></a>
                    <div>${this.message}</div>
                </div>`,
            ),
        );
    },

    async connected() {
        await transition(this, true);

        if (this.timeout && !this.closing) {
            this.timer = setTimeout(this.close, this.timeout);
        }
    },

    events: {
        click(e) {
            maybeDefaultPreventClick(e);
            this.close();
        },

        [pointerEnter]() {
            clearTimeout(this.timer);
        },

        [pointerLeave]() {
            if (this.timeout && !this.closing) {
                this.timer = setTimeout(this.close, this.timeout);
            }
        },
    },

    methods: {
        async close(immediate) {
            clearTimeout(this.timer);

            // Already closing, unless it needs to be removed immediately
            if (this.closing && !immediate) {
                return;
            }

            this.closing = true;

            if (!immediate) {
                await transition(this, false);
            } else {
                messageTransition.cancel(this.$el);
            }

            // Already closed immediately in the meantime
            if (this.closed) {
                return;
            }

            this.closed = true;

            const container = parent(this.$el);

            trigger(this.$el, 'close', [this]);
            remove(this.$el);

            if (!container?.hasChildNodes()) {
                remove(container);
            }
        },
    },
};

function transition({ $el, pos, duration }, show) {
    const margin = pos.startsWith('top') ? 'marginTop' : 'marginBottom';
    const hidden = { opacity: 0, [margin]: -$el.offsetHeight };
    if (show) {
        return messageTransition.from($el, hidden, { duration });
    }
    // With linear easing, opacity tells us how far the opening animation progressed.
    const from = css($el, ['opacity', margin]);
    return messageTransition.play($el, [from, hidden], { duration: duration * from.opacity });
}

function install(UIkit) {
    UIkit.notification.closeAll = function (group, immediate) {
        apply(document.body, (el) => {
            const notification = UIkit.getComponent(el, 'notification');
            if (notification && (!group || group === notification.group)) {
                notification.close(immediate);
            }
        });
    };
}
