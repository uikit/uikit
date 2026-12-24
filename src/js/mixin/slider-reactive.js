import { hasClass } from 'uikit-util';

export default {
    update: {
        write() {
            if (this.stack.length || this.dragging || this.parallax) {
                return;
            }

            const index = this.getValidIndex();

            // No slide is active after the active one was removed
            if (
                !~this.prevIndex ||
                this.index !== index ||
                !hasClass(this.slides, this.clsActive)
            ) {
                this.show(index);
            } else {
                this._restorePosition?.();
            }
        },

        events: ['resize'],
    },
};
