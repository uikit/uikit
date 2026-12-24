import { off, on } from './event';
import { isVisible } from './filter';
import { keyMap } from './keys';

// Open layers, the one opened last is on top
const layers = [];

export function addLayer(el, hide) {
    const layer = { el, hide };
    layers.push(layer);

    // Listen anew, so a key press which opens a layer doesn't close it
    off(document, 'keydown', closeLayer);
    on(document, 'keydown', closeLayer);

    return () => layers.splice(layers.indexOf(layer), 1);
}

function closeLayer(e) {
    // Holding the key counts as one press, while composing it belongs to the input method
    if (e.keyCode === keyMap.ESC && !e.repeat && !e.isComposing && !e.defaultPrevented) {
        // Skip layers inside a hidden or removed parent
        layers.findLast(({ el }) => isVisible(el))?.hide(e);
    }
}
