// Positive values ease in, negative ones ease out:
// 0: linear, 0.5: sine, 1: quad, 2: cubic, 3: quart, 4: quint
// https://gist.github.com/gre/1650294?permalink_comment_id=3477425#gistcomment-3477425
export function ease(percent, easing) {
    return easing >= 0 ? Math.pow(percent, easing + 1) : 1 - Math.pow(1 - percent, 1 - easing);
}
