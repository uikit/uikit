import { css } from 'uikit-util';
import Class from '../mixin/class';
import SliderParallax from '../mixin/slider-parallax';
import SliderReactive from '../mixin/slider-reactive';
import Slideshow from '../mixin/slideshow';
import SliderPreload from './internal/slider-preload';
import Animations from './internal/slideshow-animations';

export default {
    mixins: [Class, Slideshow, SliderReactive, SliderParallax, SliderPreload],

    props: {
        ratio: [String, '16:9'],
        minHeight: [String, undefined],
        maxHeight: [String, undefined],
    },

    data: {
        selList: '.uk-slideshow-items',
        attrItem: 'uk-slideshow-item',
        selNav: '.uk-slideshow-nav',
        Animations,
    },

    watch: {
        list(list) {
            css(list, {
                aspectRatio:
                    this.ratio && this.ratio !== 'false' ? this.ratio.replace(':', '/') : '',
                minHeight: this.minHeight,
                maxHeight: this.maxHeight,
                width: '100%',
            });
        },
    },

    methods: {
        // Updates slide parallax elements on resize
        _restorePosition() {
            this._translate(1).reset();
        },
    },
};
