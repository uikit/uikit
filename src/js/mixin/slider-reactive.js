export default {
    update: {
        write() {
            if (!this.length || this.stack.length || this.dragging || this.parallax) {
                return;
            }

            const index = this.getValidIndex();

            if (!~this.prevIndex || this.index !== index) {
                this._reset();
                this.index = index;
                this.show(index);
            } else {
                this._restorePosition?.();
            }
        },

        events: ['resize'],
    },
};
