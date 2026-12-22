import { $$, addClass, css, hasClass, offset, removeClass } from 'uikit-util';
import { awaitTimeout } from '../util/await';
import Dropnav from './dropnav';

const clsNavbarTransparent = 'uk-navbar-transparent';

export default {
    extends: Dropnav,

    props: {
        dropbarTransparentMode: [Boolean, false],
    },

    data: {
        flip: false,
        autoUpdate: false,
        delayShow: 200,
        clsDrop: 'uk-navbar-dropdown',
        selNavItem:
            '.uk-navbar-nav > li > a,:where(a,button).uk-navbar-item,.uk-navbar-item :where(a,button),.uk-navbar-toggle',
    },

    computed: {
        navbarContainer: (_, $el) => $el.closest('.uk-navbar-container'),
    },

    watch: {
        items() {
            const justify = hasClass(this.$el, 'uk-navbar-justify');
            const containers = $$('.uk-navbar-nav, .uk-navbar-left, .uk-navbar-right', this.$el);
            for (const container of containers) {
                const items = justify
                    ? $$('.uk-navbar-nav > li > a, .uk-navbar-item, .uk-navbar-toggle', container)
                          .length
                    : '';
                css(container, 'flexGrow', items);
            }
        },
    },

    events: [
        {
            name: 'show',

            el: ({ dropContainer }) => dropContainer,

            handler({ target }) {
                if (
                    this.getTransparentMode(target) === 'remove' &&
                    hasClass(this.navbarContainer, clsNavbarTransparent)
                ) {
                    removeClass(this.navbarContainer, clsNavbarTransparent);
                    this._transparent = true;
                }
            },
        },
        {
            name: 'hide',

            el: ({ dropContainer }) => dropContainer,

            async handler() {
                await awaitTimeout();

                if (!this._transparent) {
                    return;
                }

                const isOpen = $$('.uk-drop', this.dropContainer).some(
                    (el) =>
                        this.getTransparentMode(el) === 'remove' &&
                        this.getDropdown(el)?.isToggled(),
                );
                if (!isOpen) {
                    addClass(this.navbarContainer, clsNavbarTransparent);
                    this._transparent = null;
                }
            },
        },
    ],

    methods: {
        getTransparentMode(el) {
            if (!this.navbarContainer) {
                return;
            }

            if (this.dropbar && this.isDropbarDrop(el)) {
                return this.dropbarTransparentMode;
            }

            const drop = this.getDropdown(el);

            if (drop && hasClass(el, 'uk-dropbar')) {
                return drop.inset ? 'behind' : 'remove';
            }
        },

        getDropbarOffset(offsetTop) {
            const { top, height } = offset(this.navbarContainer);
            return top + (this.dropbarTransparentMode === 'behind' ? 0 : height + offsetTop);
        },
    },
};
