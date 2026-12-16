import { isPlaying } from './player';
import { playVideo } from './video-preview';

const queue = new Map();
const played = new WeakMap();

export function enqueue(el, maxQueued) {
    queue.set(el, { maxQueued });
    playNextQueued();
}

// Removing a video frees its slot. Its `pause` event can't be relied on to play the next
// video, as it fires after the listeners of a removed video are gone.
export function dequeue(el) {
    if (queue.delete(el)) {
        playNextQueued();
    }
}

let frame;
export function playNextQueued() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
        // A video whose sources all failed waits for a new one, possibly without pausing
        for (const el of queue.keys()) {
            if (el.networkState === el.NETWORK_NO_SOURCE) {
                queue.delete(el);
            }
        }

        const getPlayed = (el) => played.get(el) ?? 0;
        const videos = shuffle(queue.keys()).sort((a, b) => getPlayed(a) - getPlayed(b));
        let active = videos.filter(isPlaying).length;

        for (const el of videos) {
            const entry = queue.get(el);

            if (isPlaying(el) || active / queue.size >= entry.maxQueued) {
                continue;
            }

            played.set(el, getPlayed(el) + 1);
            playVideo(el, () => {
                // Blocked autoplay may fire no event. Only remove the original queue entry
                // in case the video has left and re-entered the viewport since play().
                if (queue.get(el) === entry) {
                    dequeue(el);
                }
            });
            active++;
        }
    });
}

function shuffle(array) {
    array = [...array];
    for (let i = array.length - 1; i > 0; i--) {
        let j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}
