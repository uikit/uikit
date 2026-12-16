import {
    hasAttr,
    isBoolean,
    isTag,
    isTouch,
    matches,
    parent,
    pointerEnter,
    pointerLeave,
    query,
    removeAttr,
    selFocusable,
} from 'uikit-util';
import { intersection } from '../api/observables';
import Media from '../mixin/media';
import ScrollProgress from '../mixin/scroll-progress';
import { isPlaying, mute, pause } from './internal/player';
import { cancelPreview, playVideo, preview } from './internal/video-preview';
import { dequeue, enqueue, playNextQueued } from './internal/video-queue';
import { playReverse } from './internal/video-rewind';

const hoverEvent = {
    el: ({ hoverTarget }) => hoverTarget,
    filter: ({ autoplay }) => autoplay === 'hover',
};

export default {
    mixins: [Media, ScrollProgress],

    args: 'autoplay',

    props: {
        automute: Boolean,
        autoplay: Boolean,
        restart: Boolean,
        inviewMargin: String,
        inviewQueued: Number,
        hoverTarget: Boolean,
        hoverRewind: Number,
        reducedMotionTime: Number,
    },

    data: {
        automute: false,
        autoplay: true,
        restart: false,
        inviewMargin: '0px',
        inviewQueued: 0,
        hoverTarget: false,
        hoverRewind: 0,
        reducedMotionTime: 0,
        media: '(prefers-reduced-motion: reduce)',
    },

    beforeConnect() {
        if (!isTag(this.$el, 'video')) {
            // Iframes can only be played, paused and muted. The `hover` and `parallax` modes,
            // `inview-queued`, `restart` and `reduced-motion-time` need a native video.
            if (isInteractionDriven(this)) {
                this.autoplay = false;
            }

            this.inviewQueued = 0;

            if (!hasAttr(this.$el, 'allow')) {
                this.$el.allow = 'autoplay';
            }
        } else if (['hover', 'inview'].includes(this.autoplay) && !hasAttr(this.$el, 'preload')) {
            this.$el.preload = 'none';
        }

        this.parallax = this.autoplay === 'parallax';
        this.inviewQueued = this.autoplay === 'inview' && this.inviewQueued;

        // Queued videos take turns once they end, a native loop would never end
        if (this.inviewQueued) {
            this.$el.loop = false;
        }

        if (this.autoplay === 'hover') {
            this.hoverTarget = query(this.hoverTarget, this.$el) || this.$el;
        }

        // Only make the hover target focusable if neither it nor anything inside it is
        // reachable by keyboard
        const selTabbable = `:is(${selFocusable}):not([tabindex^="-"])`;
        this._tabIndex =
            this.autoplay === 'hover' &&
            !matches(this.hoverTarget, `${selTabbable}, :has(${selTabbable})`);

        if (this._tabIndex) {
            this.hoverTarget.tabIndex = 0;
        }

        // If the video is added to the DOM through JS, the muted attribute is ignored
        if (this.automute || hasAttr(this.$el, 'muted')) {
            mute(this.$el);
        }
    },

    connected() {
        this._preview =
            !this.$el.controls &&
            !this.$el.poster &&
            (isInteractionDriven(this) || this.inviewQueued);
    },

    disconnected() {
        this._reverseAbort?.abort();

        cancelPreview(this.$el);

        if (this._tabIndex) {
            removeAttr(this.hoverTarget, 'tabindex');
        }

        dequeue(this.$el);
    },

    events: [
        {
            name: `${pointerEnter} focusin`,
            ...hoverEvent,

            handler(e) {
                if (e.type === 'focusin' && !matches(e.target, ':focus-visible')) {
                    return;
                }

                this._reverseAbort?.abort();

                if (!isTouch(e) || !isPlaying(this.$el)) {
                    this.play();
                } else {
                    this.pause();
                }
            },
        },

        {
            name: `${pointerLeave} focusout`,
            ...hoverEvent,

            handler(e) {
                // Keep playing while the pointer is over the target or it has keyboard focus
                if (
                    e.type === 'focusout'
                        ? this.hoverTarget.contains(e.relatedTarget) ||
                          matches(this.hoverTarget, ':hover')
                        : matches(this.hoverTarget, ':focus-visible, :has(:focus-visible)')
                ) {
                    return;
                }

                if (!isTouch(e) && !this.matchMedia) {
                    this._reverseAbort?.abort();
                    // Rewinding takes precedence over restarting
                    this.pause(this.restart && !this.hoverRewind);
                    this._reverseAbort = playReverse(this.$el, this.hoverRewind);
                }
            },
        },
        {
            name: 'loadedmetadata durationchange',
            filter: ({ parallax }) => parallax,
            handler() {
                this._parallaxTime = null;
                this.$emit('resize');
            },
        },
        {
            // Apply the scroll position that was skipped while seeking
            name: 'seeked',
            filter: ({ parallax }) => parallax,
            handler() {
                this.$emit('scroll');
            },
        },
        {
            name: 'error pause ended',
            // `<source>` errors don't bubble, `playNextQueued()` drops a video once all failed
            capture: true,
            filter: ({ inviewQueued }) => inviewQueued,
            handler({ type, target }) {
                // An ended video stays queued for its next turn, as does a video paused by its
                // preview. Any other pause comes from the user or a script and must not be undone.
                if (
                    (type === 'error' && target === this.$el) ||
                    (type === 'pause' && !this.$el.ended && !this._previewPaused)
                ) {
                    dequeue(this.$el);
                }

                this._previewPaused = false;
                playNextQueued();
            },
        },
    ],

    observe: [
        intersection({
            handler([{ isIntersecting }]) {
                const { $el } = this;

                if (isIntersecting) {
                    // Lift lazy loading only for modes that start playback themselves, otherwise
                    // keep an author's `preload="none"`. Hover videos only need their first frame.
                    const lazy = !isBoolean(this.autoplay) && $el.preload === 'none';
                    if (lazy) {
                        $el.preload = this.autoplay === 'hover' ? 'metadata' : '';
                    }

                    if (this._preview) {
                        this._preview = false;
                        // A lazy video fires its loading events once it resumes loading
                        preview($el, () => (this._previewPaused = true), !lazy);
                    }
                }

                if (isInteractionDriven(this) || document.fullscreenElement) {
                    return;
                }

                if (!isIntersecting) {
                    this.pause();
                } else if (this.autoplay) {
                    this.play();
                }
            },
            args: { intersecting: false },
            options: ({ $el, autoplay, inviewMargin }) => ({
                root: isBoolean(autoplay) ? parent($el).closest(':not(a)') : null,
                rootMargin: autoplay === 'inview' ? inviewMargin : '0px',
            }),
        }),
    ],

    update: {
        write({ percent }) {
            if (!this.parallax) {
                return;
            }

            const { duration, seeking } = this.$el;
            // Live streams have an infinite duration and can't be mapped to the scroll position
            if (Number.isFinite(duration) && !seeking) {
                const value = this.matchMedia ? this.reducedMotionTime : percent * duration;

                // Compare with the last requested time, as browsers may report a slightly
                // different `currentTime` after seeking, which would cause an endless seek loop
                if (value !== this._parallaxTime) {
                    this._parallaxTime = value;
                    this.$el.currentTime = value;
                }
            }
        },

        events: ['scroll', 'resize', 'scrollRange'],
    },

    methods: {
        play() {
            if (this.matchMedia) {
                // Don't restart first, that would seek twice
                this.pause(false);
                setCurrentTime(this.$el, this.reducedMotionTime);
            } else if (this.inviewQueued) {
                enqueue(this.$el, this.inviewQueued);
            } else {
                playVideo(this.$el);
            }
        },

        pause(restart = this.restart) {
            pause(this.$el);
            dequeue(this.$el);

            if (restart) {
                setCurrentTime(this.$el, 0);
            }
        },
    },
};

function isInteractionDriven({ autoplay }) {
    return autoplay === 'hover' || autoplay === 'parallax';
}

// Seeking is not supported for iframes, so `restart` and `reduced-motion-time` ignore them
function setCurrentTime(videoEl, time) {
    if (isTag(videoEl, 'video') && videoEl.currentTime !== time) {
        videoEl.currentTime = time;
    }
}
