import fs from 'node:fs/promises';
import path from 'node:path';
import { glob, read, write } from './util.js';

const coreMixins = {};
const themeMixins = {};
const coreVariables = {};
const themeVariables = {};
const inverseComponentMixins = new Set();

/*
 * LESS merges all `hook-inverse()` definitions in import order: core components first, then theme.
 * Keep that order for the separate mixins the `hook-inverse()` mixin includes in SCSS.
 */
const componentOrder = [];
for (const dir of ['components', 'theme']) {
    for (const [, name] of (await read(`src/less/${dir}/_import.less`)).matchAll(
        /@import "([\w-]+)\.less";/g,
    )) {
        componentOrder.push(inverseMixinName(dir, name));
    }
}

await emptyDir('src/scss');

for (const file of (await glob('src/less/**/*.less'))
    .sort()
    .sort((a, b) => a.endsWith('/inverse.less') - b.endsWith('/inverse.less'))) {
    let source = convertLessToSass(await read(file));

    /* File name of the current file */
    const filename = path.basename(file, '.less');

    if (filename === 'inverse') {
        source = source.replace(
            /\*\//,
            `*/\n@mixin hook-inverse() {\n${componentOrder
                .filter((mixin) => inverseComponentMixins.has(mixin))
                .map((mixin) => `    @include ${mixin}();\n`)
                .join('')}}`,
        );
    } else if (/hook-inverse(?!-)/.test(source)) {
        /* theme files get their own mixin, so they don't overwrite the core one */
        const mixin = inverseMixinName(file.includes('theme/') ? 'theme' : 'components', filename);
        source = source.replace(/hook-inverse(?!-)/, mixin);
        inverseComponentMixins.add(mixin);
    }

    /* get all the mixins and remove them from the file */
    source = getMixinsFromFile(file, source);

    /* get all Variables and remove them */
    source = await getVariablesFromFile(file, source);

    if (filename === 'uikit.theme') {
        /* remove the theme import first place */
        source = source.replace(/\/\/\n\/\/ Theme\n\/\/\n\n@import "theme\/_import.scss";/, '');
        source = source.replace(/\/\/ Core\n\/\//g, '// Theme\n//\n');
    }

    /* mixin.less needs to be fully replaced by the new mixin file*/
    if (filename === 'mixin') {
        source = await read('build/scss/mixin.scss');
    }

    if (!file.includes('theme/')) {
        await write(
            file.replace(/less/g, 'scss').replace('.theme.', '-theme.'),
            useSassModules(source),
        );
    }
}
function convertLessToSass(source) {
    source = rewriteImportsAndVariables(source);
    source = rewriteMathAndEscapes(source);
    source = rewriteMixinsAndHooks(source);
    source = rewriteSassFunctions(source);
    source = rewriteConditionals(source);
    return rewriteStringLiterals(source);
}

function rewriteImportsAndVariables(source) {
    return source
        .replace(/\/less\//g, '/scss/')
        .replace(/\.less/g, '.scss')
        .replace(/@(?!property)/g, '$');
}

function rewriteMathAndEscapes(source) {
    return source
        .replace(
            /(:[^'"]*?\([^'"]+?)\s*\/\s*([0-9.-]+)\)/g,
            (exp, m1, m2) => `${m1} * ${round(1 / parseFloat(m2), 5)})`,
        )
        .replace(/--uk-\S+: (\$\S+);/g, (exp, name) => exp.replace(name, `#{${name}}`))
        .replace(/\\\$/g, '\\@')
        .replace(/ e\(/g, ' unquote(');
}

function rewriteMixinsAndHooks(source) {
    return source
        .replace(/\.([\w-]*)\s*\((.*)\)\s*{/g, '@mixin $1($2){')
        .replace(/(\$[\w-]*)\s*:(.*);/g, '$1: $2 !default;')
        .replace(/@mixin ([\w-]*)\s*\((.*)\)\s*{\s*}/g, '// @mixin $1($2){}')
        .replace(/\.(hook[a-zA-Z\-\d]+)(\(\))?;/g, '@if(mixin-exists($1)) {@include $1();}')
        .replace(
            /\$(import|supports|media|font-face|page|keyframes|-moz-document|starting-style|scope)(?![\w-])/g,
            '@$1',
        )
        .replace(/\.svg-fill/g, '@include svg-fill');
}

function rewriteSassFunctions(source) {
    return source
        .replace(/tint\((\$[\w-]+),\s([^)]*)\)/g, 'mix(white, $1, $2)')
        .replace(/fade\((\$[\w-]*), ([0-9]+)%\)/g, (match, p1, p2) => {
            return `rgba(${p1}, ${p2 / 100})`;
        })
        .replace(/spin\((\$[\w-]*), ([0-9]+)\)/g, (match, p1, p2) => {
            return `adjust-hue(${p1}, ${p2})`;
        })
        .replace(/fade(in|out)\((\$[\w-]*), ([0-9]+)%\)/g, (match, p1, p2, p3) => {
            return `fade-${p1}(${p2}, ${p3 / 100})`;
        });
}

function rewriteConditionals(source) {
    return source
        .replace(
            /(.*):extend\((\.[\w\\@-]*) all\) when \((\$[\w-]*) = (\w+)\) {}/g,
            '@if ( $3 == $4 ) { $1 { @extend $2 !optional;} }',
        )
        .replace(
            /(\.[\w\\@-]+)\s*when\s*\((\$[\w-]*)\s*=\s*(\w+)\)\s*{\s*@if\(mixin-exists\(([\w-]*)\)\) {@include\s([\w-]*)\(\);\s*}\s*}/g,
            '@if ($2 == $3) { $1 { @if (mixin-exists($4)) {@include $4();}}}',
        )
        .replace(
            /([.:][\w\\@-]+(?: ?[.:][\w\\@-]+)*)\s*when\s*\(([$@][\w-]*)\s*=\s*([$@]?[\w-]+)\)\s*({\s*.*?\s*})/gms,
            '@if ($2 == $3) {\n$1 $4\n}',
        )
        .replace(
            /([.:][\w\\@-]+(?: ?[.:][\w\\@-]+)*)\s*when\s+not\s*\(([$@][\w-]*)\s*=\s*([$@]?[\w-]+)\)\s*({\s*.*?\s*})/gs,
            '@if ($2 != $3) {\n$1 $4\n}',
        );
}

function rewriteStringLiterals(source) {
    return source
        .replace(/\${/g, '#{$')
        .replace(/[^(](-\$[\w-]*)/g, ' ($1)')
        .replace(/(--[\w-]+:\s*)~'([^']+)'/g, '$1$2')
        .replace(/~('[^']+')/g, 'unquote($1)')
        .replace(/(\w+)&/g, '&:is($1)');
}

/* write mixins files */
for (const [vars, file] of [
    [coreMixins, 'mixins'],
    [themeMixins, 'mixins-theme'],
]) {
    delete vars['svg-fill'];

    await write(`src/scss/${file}.scss`, useSassModules(Object.values(vars).join('\n')));
}

/* write variables files */
for (const [vars, file] of [
    [coreVariables, 'variables'],
    [themeVariables, 'variables-theme'],
]) {
    const variables = Object.keys(vars).reduce(
        (dependencies, key) => resolveDependencies(vars, key, dependencies),
        new Set(),
    );
    await write(`src/scss/${file}.scss`, useSassModules([...variables].join('\n')));
}

/*
 * add prefix of origin to methods
 */
function useSassModules(source) {
    const modules = new Set();

    for (const [module, search, replacement] of [
        ['meta', /(?<=\W)mixin-exists\(/g, 'meta.$&'],
        ['string', /(?<=\W)(un)?quote\(/g, 'string.$&'],
        ['string', /(?<=\W)str-(index|slice|length)\(/g, 'string.$1('],
        ['math', /(?<=\W)(floor|round)\(/g, 'math.$&'],
        ['color', /(?<=\W)mix\(/g, 'color.$&'],
        ['color', /(?<=\W)lighten\((.*),\s*(.*)\)/g, 'color.adjust($1, $lightness: $2)'],
        ['color', /(?<=\W)darken\((.*),\s*(.*)\)/g, 'color.adjust($1, $lightness: -$2)'],
        ['color', /(?<=\W)fade-in\(([^,]*),\s*(.*)\)/g, 'color.adjust($1, $alpha: $2)'],
        ['color', /(?<=\W)fade-out\(([^,]*),\s*(.*)\)/g, 'color.adjust($1, $alpha: -$2)'],
        ['color', /(?<=\W)adjust-hue\(([^,]*),\s*(.*)\)/g, 'color.adjust($1, $hue: $2)'],
    ]) {
        const prev = source;
        source = source.replaceAll(search, replacement);

        if (source !== prev) {
            modules.add(module);
        }
    }

    return modules.size
        ? `${[...modules].map((module) => `@use "sass:${module}";`).join('\n')}\n\n${source}`
        : source;
}

/*
 * recursive function to get a dependencies Set which is ordered so that no dependencies exist to a later on entry
 * @return Set with all the dependencies.
 */
function resolveDependencies(allVariables, currentKey, dependencies = new Set()) {
    for (const dependency of allVariables[currentKey].dependencies) {
        for (const newDependency of resolveDependencies(allVariables, dependency, dependencies)) {
            dependencies.add(newDependency);
        }
    }

    dependencies.add(`${currentKey}: ${allVariables[currentKey].value}`);
    return dependencies;
}

/*
 * Extract all the mixins from a given file with its data.
 * @return an updated data where the mixins have been removed.
 */
function getMixinsFromFile(file, source) {
    /* Step 1: get all includes and insert them, so that at least empty mixins exist. */
    for (const [, include] of source.matchAll(/@include ([a-z0-9-]+)/g)) {
        if (!(include in themeMixins)) {
            themeMixins[include] = `@mixin ${include}(){}`;
        }
        if (!(include in coreMixins)) {
            coreMixins[include] = `@mixin ${include}(){}`;
        }
    }

    /* Step 2: get all mixins */
    for (const [match, mixin] of source.matchAll(
        /@mixin ([\w-]*)\s*\(.*\)\s*{(\n\s+[\w\W]+?(?=\n})\n| [^\n]+)}/g,
    )) {
        themeMixins[mixin] = match;
        if (!file.includes('theme/')) {
            coreMixins[mixin] = match;
        }
    }

    /* Step 3: remove the mixins from the file, so that users can overwrite them in their custom code. */
    return source.replace(/@mixin ([\w-]*)\s*\((.*)\)\s*{(\n(\s+[\w\W]+?)(?=\n})\n| [^\n]+)}/g, '');
}

/*
 * Extract all variables from a given file with its data.
 * @return an updated data where the icons have been replaced by the actual SVG data.
 */
async function getVariablesFromFile(file, source) {
    for (let [, name, value] of source.matchAll(/(\$[\w-]*)\s*:\s*(.*);/g)) {
        let dependencies = [];

        /* check if variable is a background icon, if so replace it directly by the SVG */
        if (value.includes('../../images/backgrounds')) {
            const svg = (await read(`src/${value.match(/images\/backgrounds\/[\w./-]+/)}`))
                .replace(/\r?\n|\r/g, '%0A')
                .replace(/"/g, "'")
                .replace(/\s/g, '%20')
                .replace(/</g, '%3C')
                .replace(/=/g, '%3D')
                .replace(/'/g, '%22')
                .replace(/:/g, '%3A')
                .replace(/\//g, '%2F')
                .replace(/>/g, '%3E')
                .replace(/%3Csvg/, 'data:image/svg+xml;charset=UTF-8,%3Csvg');

            value = `"${svg}" !default`;

            /* if it's not an SVG add the variable and search for its dependencies */
        } else {
            dependencies = Array.from(value.matchAll(/\$[\w-]+/g), ([value]) => value);
        }

        themeVariables[name] = { value: `${value};`, dependencies };

        /* add variables only to the core Variables if it is not a theme file */
        if (!file.includes('theme/')) {
            coreVariables[name] = themeVariables[name];
        }
    }

    // Remove variables from source
    return source.replace(/(\$[\w-]*)\s*:(.*);\r?\n/g, '');
}

function inverseMixinName(dir, name) {
    return `hook-inverse-component-${dir === 'theme' ? 'theme-' : ''}${name}`;
}

async function emptyDir(dir) {
    await fs.rm(dir, { recursive: true, force: true });
    await fs.mkdir(dir, { recursive: true });
}

function round(num, precision) {
    return Math.round(num * 10 ** precision) / 10 ** precision;
}
