import {
    $,
    $$,
    append,
    css,
    data,
    children as getChildren,
    hasClass,
    includes,
    isEmpty,
    isEqual,
    isNumeric,
    isTag,
    isUndefined,
    matches,
    toggleClass,
    trigger,
} from 'uikit-util';
import { parseOptions } from '../api/options';
import Animate, { animate } from '../mixin/animate';
import { isClickOrSpace, maybeDefaultPreventClick } from '../mixin/event';

export default {
    mixins: [Animate],

    args: 'target',

    props: {
        target: [String, ''],
        selActive: [Boolean, false],
    },

    data: {
        attrItem: 'uk-filter-control',
        cls: 'uk-active',
        duration: 250,
    },

    computed: {
        children: ({ target }, $el) => $$(`${target} > *`, $el),

        toggles: ({ attrItem }, $el) => $$(`[${attrItem}],[data-${attrItem}]`, $el),
    },

    watch: {
        toggles(toggles) {
            const actives = this.selActive !== false && $$(this.selActive, this.$el);
            for (const toggle of toggles) {
                if (actives) {
                    toggleClass(toggle, this.cls, includes(actives, toggle));
                }
                const button = $('a,button', toggle) || toggle;
                if (isTag(button, 'a')) {
                    button.role = 'button';
                }
            }

            updateState(this);
        },

        children(list, prev) {
            if (prev) {
                updateState(this);
            }
        },
    },

    events: {
        name: 'click keydown',

        delegate: ({ attrItem }) => `[${attrItem}],[data-${attrItem}]`,

        handler(e) {
            if (!isClickOrSpace(e)) {
                return;
            }

            if (e.target.closest('a,button')) {
                maybeDefaultPreventClick(e);
                apply(this, e.current);
            }
        },
    },
};

function apply(cmp, el) {
    const prevState = getState(cmp);
    // mergeState mutates the passed state
    const newState = mergeState(el, cmp.attrItem, getState(cmp));

    if (!isEqualState(prevState, newState)) {
        setState(cmp, newState);
    }
}

function getState(cmp) {
    return cmp.toggles
        .filter((item) => hasClass(item, cmp.cls))
        .reduce((state, el) => mergeState(el, cmp.attrItem, state), {
            filter: {},
            sort: [],
        });
}

async function setState(cmp, state, animated = true) {
    state = { filter: {}, sort: [], ...state };

    trigger(cmp.$el, 'beforeFilter', [cmp, state]);

    for (const toggle of cmp.toggles) {
        toggleClass(toggle, cmp.cls, matchFilter(toggle, cmp.attrItem, state));
    }

    await Promise.all(
        $$(cmp.target, cmp.$el).map((target) => {
            const filterFn = () => applyState(state, target, getChildren(target));
            return animated ? animate(cmp, filterFn, target) : filterFn();
        }),
    );

    trigger(cmp.$el, 'afterFilter', [cmp]);
}

function updateState(cmp) {
    queueMicrotask(() => cmp._connected && setState(cmp, getState(cmp), false));
}

function getFilter(el, attr) {
    return parseOptions(data(el, attr), ['filter']);
}

function isEqualState(stateA, stateB) {
    return ['filter', 'sort'].every((prop) => isEqual(stateA[prop], stateB[prop]));
}

function applyState(state, target, children) {
    const selectors = Object.values(state.filter).filter(Boolean);
    for (const el of children) {
        css(el, 'display', selectors.every((selector) => matches(el, selector)) ? '' : 'none');
    }

    const [sort, order] = state.sort;

    if (sort) {
        const sorted = sortItems(children, sort, order);
        if (!isEqual(sorted, children)) {
            append(target, sorted);
        }
    }
}

function mergeState(el, attr, state) {
    const { filter, group, sort, order = 'asc' } = getFilter(el, attr);

    if (filter || isUndefined(sort)) {
        if (!group) {
            state.filter = filter ? { '': filter } : {};
        } else if (filter) {
            delete state.filter[''];
            state.filter[group] = filter;
        } else {
            delete state.filter[group];
            delete state.filter[''];
        }
    }

    if (!isUndefined(sort)) {
        state.sort = [sort, order];
    }

    return state;
}

function matchFilter(el, attr, { filter: stateFilter, sort: [stateSort, stateOrder] }) {
    const { filter = '', group = '', sort, order = 'asc' } = getFilter(el, attr);
    const defaultFilterMatches =
        !group && (filter ? filter === stateFilter[''] : isEmpty(stateFilter));
    const groupFilterMatches = group in stateFilter && filter === stateFilter[group];
    const groupResetMatches = !filter && group && !(group in stateFilter) && !stateFilter[''];
    const filterMatches = defaultFilterMatches || groupFilterMatches || groupResetMatches;

    if (isUndefined(sort)) {
        return filterMatches;
    }

    const sortMatches = stateSort === sort && stateOrder === order;
    const hasFilter = filter || group;

    return sortMatches && (!hasFilter || filterMatches);
}

function sortItems(nodes, sort, order) {
    return [...nodes].sort((a, b) => {
        const valA = data(a, sort) || '';
        const valB = data(b, sort) || '';
        const cmp =
            isNumeric(valA) && isNumeric(valB)
                ? valA - valB
                : valA.localeCompare(valB, undefined, { numeric: true });
        return order === 'asc' ? cmp : -cmp;
    });
}
