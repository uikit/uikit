export default {
    props: {
        i18n: [Object, null],
    },

    methods: {
        t(key, ...params) {
            let i = 0;
            return (
                (this.i18n?.[key] || this.$options.i18n?.[key])?.replace(
                    /%s/g,
                    () => params[i++] || '',
                ) || ''
            );
        },
    },
};
