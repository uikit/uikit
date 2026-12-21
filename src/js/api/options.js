import {
    hasOwn,
    includes,
    isArray,
    isEmpty,
    isFunction,
    isNumeric,
    isString,
    isUndefined,
    startsWith,
    toBoolean,
    toNumber,
} from 'uikit-util';

const strats = {};

strats.events =
    strats.watch =
    strats.observe =
    strats.created =
    strats.beforeConnect =
    strats.connected =
    strats.beforeDisconnect =
    strats.disconnected =
    strats.destroy =
        concatStrat;

// args strategy
strats.args = function (parentVal, childVal) {
    return childVal !== false && concatStrat(childVal || parentVal);
};

// update strategy
strats.update = function (parentVal, childVal) {
    return concatStrat(parentVal, isFunction(childVal) ? { read: childVal } : childVal);
};

// extend strategy
strats.computed =
    strats.methods =
    strats.props =
        function (parentVal, childVal) {
            return childVal ? (parentVal ? { ...parentVal, ...childVal } : childVal) : parentVal;
        };

// data strategy
strats.i18n = strats.data = function (parentVal, childVal, vm) {
    if (!vm) {
        if (!childVal) {
            return parentVal;
        }

        if (!parentVal) {
            return childVal;
        }

        return function (vm) {
            return mergeFnData(parentVal, childVal, vm);
        };
    }

    return mergeFnData(parentVal, childVal, vm);
};

function mergeFnData(parentVal, childVal, vm) {
    return strats.computed(
        isFunction(parentVal) ? parentVal.call(vm, vm) : parentVal,
        isFunction(childVal) ? childVal.call(vm, vm) : childVal,
    );
}

// concat strategy
function concatStrat(parentVal, childVal) {
    parentVal = parentVal && !isArray(parentVal) ? [parentVal] : parentVal;

    return childVal
        ? parentVal
            ? parentVal.concat(childVal)
            : isArray(childVal)
              ? childVal
              : [childVal]
        : parentVal;
}

// default strategy
function defaultStrat(parentVal, childVal) {
    return isUndefined(childVal) ? parentVal : childVal;
}

export function mergeOptions(parent, child, vm) {
    const options = {};

    child = isFunction(child) ? child.options : normalizeProps(child);

    if (child.extends) {
        parent = mergeOptions(parent, child.extends, vm);
    }

    if (child.mixins) {
        for (const mixin of child.mixins) {
            parent = mergeOptions(parent, mixin, vm);
        }
    }

    for (const key in parent) {
        mergeKey(key);
    }

    for (const key in child) {
        if (!hasOwn(parent, key)) {
            mergeKey(key);
        }
    }

    function mergeKey(key) {
        options[key] = (strats[key] || defaultStrat)(parent[key], child[key], vm);
    }

    return options;
}

/**
 * Normalizes `props` to types: `['width']` declares `String` props, a `[type, default]` pair
 * declares a default, which is shared by all instances. The definition's own `data` takes precedence.
 */
function normalizeProps(definition) {
    const { props, data } = definition;

    if (!props) {
        return definition;
    }

    const types = {};
    const defaults = {};
    const entries = isArray(props) ? props.map((key) => [key, String]) : Object.entries(props);
    for (const [key, prop] of entries) {
        const [type, ...value] = isArray(prop) ? prop : [prop];
        types[key] = type;
        if (value.length) {
            defaults[key] = value[0];
        }
    }

    return {
        ...definition,
        props: types,
        data: isEmpty(defaults) ? data : strats.data(defaults, data),
    };
}

export function parseOptions(options, args = []) {
    try {
        return options
            ? startsWith(options, '{')
                ? JSON.parse(options)
                : args.length && !includes(options, ':')
                  ? { [args[0]]: options }
                  : options.split(';').reduce((options, option) => {
                        const [key, value] = option.split(/:(.*)/);
                        if (key && !isUndefined(value)) {
                            options[key.trim()] = value.trim();
                        }
                        return options;
                    }, {})
            : {};
    } catch {
        return {};
    }
}

export function coerce(type, value) {
    if (type === Boolean) {
        return toBoolean(value);
    }
    if (type === Number) {
        return toNumber(value);
    }
    if (type === 'list') {
        return toList(value);
    }
    if (type === Object && isString(value)) {
        return parseOptions(value);
    }

    return type ? type(value) : value;
}

const listRe = /,(?![^(]*\))/;
function toList(value) {
    return isArray(value)
        ? value
        : isString(value)
          ? value
                .split(listRe)
                .map((value) => (isNumeric(value) ? toNumber(value) : toBoolean(value.trim())))
          : [value];
}
