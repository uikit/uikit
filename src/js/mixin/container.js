import { $ } from 'uikit-util';

export default {
    props: {
        container: [Boolean, true],
    },

    computed: {
        container({ container }) {
            return (container === true && this.$container) || (container && $(container));
        },
    },
};
