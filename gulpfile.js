const replace = require('gulp-replace');
const { src, dest } = require('gulp');

/**
 * Options that may be set via cli flags \
 * For example: \
 * `npx gulp migrate  --src "./src-dir" --overwrite --verbose` */
const DEFAULT_OPTIONS = {
  /** string that will be passed to the gulp {@link src} function */
  src: './src',
  /** string that will be passed to the gulp {@link dest} function */
  dest: `./`,
  /** overwrite the existing files in place. **Cannot be used with --dest flag** */
  overwrite: true,
  /** print the path of each generated / modified file to the console */
  verbose: true,
  /** Default glob for files to search in. Default: Search all folder and files recursively */
  defaultFileGlob: '**/*.{asp,aspx,cshtml,gohtml,gotmpl,ejs,erb,hbs,html,htm,js,jsp,php,ts,twig,vue}',
};

/** SRI hashes for the Bootstrap 5.3.8 files that CDN links are rewritten to */
const BOOTSTRAP_SRI = {
  'css/bootstrap.min.css': 'sha384-sRIl4kxILFvY47J16cr9ZwB07vP4J8+LH7qKQnuqkuIAvNWLzeN8tE5YBujZqJLB',
  'js/bootstrap.min.js': 'sha384-G/EV+4j2dNv+tEPo3++6LCgdCROaejBqfUeNjuKAiuXbjrxilcCdDz6ZAVfHWe1Y',
  'js/bootstrap.bundle.min.js': 'sha384-FKyoEForCGlyvwx9Hj09JcYn3nv7wiPVlz7YYwJrWVcXK/BmnVDxM+D2scQbITxI',
};

/** Bootstrap 4 class names and their Bootstrap 5 replacements. An empty string removes the class. */
const CLASS_NAMES = {
  'badge-danger': 'text-bg-danger',
  'badge-dark': 'text-bg-dark',
  'badge-info': 'text-bg-info',
  'badge-light': 'text-bg-light',
  'badge-pill': 'rounded-pill',
  'badge-primary': 'text-bg-primary',
  'badge-secondary': 'text-bg-secondary',
  'badge-success': 'text-bg-success',
  'badge-warning': 'text-bg-warning',
  'border-left': 'border-start',
  'border-left-0': 'border-start-0',
  'border-right': 'border-end',
  'border-right-0': 'border-end-0',
  close: 'btn-close',
  'custom-checkbox': '',
  'custom-control': 'form-check',
  'custom-control-inline': 'form-check-inline',
  'custom-control-input': 'form-check-input',
  'custom-control-label': 'form-check-label',
  'custom-file-input': 'form-control',
  'custom-file-label': 'form-label',
  'custom-radio': '',
  'custom-range': 'form-range',
  'custom-select': 'form-select',
  'custom-select-lg': 'form-select-lg',
  'custom-select-sm': 'form-select-sm',
  'custom-switch': 'form-switch',
  dropleft: 'dropstart',
  dropright: 'dropend',
  'embed-responsive': 'ratio',
  'embed-responsive-16by9': 'ratio-16x9',
  'embed-responsive-1by1': 'ratio-1x1',
  'embed-responsive-21by9': 'ratio-21x9',
  'embed-responsive-4by3': 'ratio-4x3',
  'embed-responsive-item': '',
  'font-italic': 'fst-italic',
  'font-weight-bold': 'fw-bold',
  'font-weight-bolder': 'fw-bolder',
  'font-weight-light': 'fw-light',
  'font-weight-lighter': 'fw-lighter',
  'font-weight-normal': 'fw-normal',
  'form-control-file': 'form-control',
  'form-control-range': 'form-range',
  'form-group': 'mb-3',
  'form-inline': 'd-flex align-items-center',
  'form-row': 'row',
  jumbotron: 'bg-light mb-4 rounded-2 py-5 px-3',
  'jumbotron-fluid': 'rounded-0 px-0',
  media: 'd-flex',
  'media-body': 'flex-grow-1',
  'no-gutters': 'g-0',
  'pre-scrollable': 'overflow-y-scroll',
  'rounded-left': 'rounded-start',
  'rounded-lg': 'rounded-3',
  'rounded-right': 'rounded-end',
  'rounded-sm': 'rounded-1',
  'sr-only': 'visually-hidden',
  'sr-only-focusable': 'visually-hidden-focusable',
  'text-hide': 'd-none',
  'text-monospace': 'font-monospace',
};

/** Classes that are renamed only on a <select> */
const SELECT_CLASS_NAMES = {
  'form-control': 'form-select',
  'form-control-lg': 'form-select-lg',
  'form-control-sm': 'form-select-sm',
};

const DATA_NAMES =
  '(?:animation|autohide|backdrop|boundary|container|content|custom-class|delay|dismiss|display|html|interval|keyboard|offset|parent|pause|placement|popper-config|reference|ride|selector|slide(?:-to)?|spy|target|template|title|toggle|touch|trigger|wrap)';
const DATA_ATTRIBUTE = new RegExp(`(?<=\\s)data-(?=${DATA_NAMES}=)`, 'g');
const DATA_ATTRIBUTE_SELECTOR = new RegExp(`\\[data-(?=${DATA_NAMES}(?:\\]|[~|^$*]?=))`, 'g');

/** Template code such as <?php ?>, <%= %>, {{ }}, {% %} and ${ }. It may contain quotes and ">" and is never changed. */
const TEMPLATE_CODE = '<\\?(?:(?!\\?>)[^])*\\?>|<%(?:(?!%>)[^])*%>|\\{\\{(?:(?!\\}\\})[^])*\\}\\}|\\{%(?:(?!%\\})[^])*%\\}|\\$\\{[^}]*\\}';
const TEMPLATE_START = '<[?%]|\\{[{%]|\\$\\{';
/** Inside of a tag. A ">" that follows a space, "=" or "-" is an operator or arrow, not the end of the tag. */
const TAG_CONTENT = `(?:${TEMPLATE_CODE}|(?!${TEMPLATE_START}|<[a-z])[^>]|(?<=[\\s=-])>)*?`;

/** The class attribute of a tag, but not a binding or lookalike such as :class, ng-class or data-class */
const CLASS_ATTRIBUTE = new RegExp(`(<([a-z][\\w:-]*)(?=\\s)${TAG_CONTENT})((?:\\s|(?<=[}>]))class\\s*=\\s*)(["'])((?:${TEMPLATE_CODE}|(?!\\4|${TEMPLATE_START})[^])*)\\4`, 'gi');
/** Template code, or a class name that is not a variable, function call, property or quoted string of its own */
const CLASS_TOKEN = new RegExp(`${TEMPLATE_CODE}|(\\s*)(?<![\\w.@$[-])(?!(?<=["'])[\\w-]+["'])([a-z][\\w-]*)(?![\\w(-]|\\.\\w)`, 'g');

/** Bytes of the multiplication sign, in UTF-8 and in latin1 */
const TIMES = '(?:&times;|&#215;|&#x0*d7;|\\xc3\\x97|\\xd7)';
const CLOSE_BUTTON = new RegExp(
  `(<([a-z][\\w:-]*)(?=\\s)${TAG_CONTENT}\\sclass\\s*=\\s*["'](?:[^"'>]*\\s)?btn-close(?=[\\s"'])${TAG_CONTENT}>\\s*)(?:<span(?:\\s[^>]*)?>\\s*${TIMES}\\s*</span>|${TIMES})(?=\\s*</\\2>)`,
  'gi',
);

/** Returns the Bootstrap 5 replacement for one class name, or undefined when it does not change */
function migrateClass(name, tagName, allNames) {
  if (tagName === 'select' && Object.hasOwn(SELECT_CLASS_NAMES, name)) {
    return SELECT_CLASS_NAMES[name];
  }
  if (name === 'sr-only' && allNames.includes('sr-only-focusable')) {
    return '';
  }
  if (name === 'width') {
    return allNames.includes('collapse') || allNames.includes('collapsing') ? 'collapse-horizontal' : undefined;
  }
  if (Object.hasOwn(CLASS_NAMES, name)) {
    return CLASS_NAMES[name];
  }
  const directional = name.match(/^(dropdown-menu|float|text)(-(?:sm|md|lg|xl))?-(left|right)$/);
  if (directional) {
    return directional[1] + (directional[2] || '') + (directional[3] === 'left' ? '-start' : '-end');
  }
  const spacing = name.match(/^([mp])([lr])(-(?:(?:sm|md|lg|xl)-)?(?:[0-5]|auto|n[1-5]))$/);
  if (spacing) {
    return spacing[1] + (spacing[2] === 'l' ? 's' : 'e') + spacing[3];
  }
  return undefined;
}

/** Migrates the value of one class attribute */
function migrateClasses(classes, tagName) {
  const allNames = classes.split(/\s+/);
  let changed = 0;
  const migrated = classes.replace(CLASS_TOKEN, function (match, space, name) {
    const replacement = name && migrateClass(name, tagName, allNames);
    if (replacement === undefined) {
      return match;
    }
    changed++;
    return replacement && space + replacement;
  });
  // A removed first class leaves its separator behind
  return { classes: changed && !/^\s/.test(classes) ? migrated.trimStart() : migrated, changed };
}

function migrate() {
  const options = parseArgs();

  console.log(options);

  let dataAttrChanged = 0;
  let CDNLinksChanged = 0;
  let cssClassChanged = 0;

  return (
    /** when overwrite flag is true, set base option */
    /** latin1 maps every byte to one character and back, so files in any encoding (and any BOM) are written back unharmed */
    src([`${options.src}/${options.defaultFileGlob}`], { base: options.overwrite ? './' : undefined, encoding: 'latin1' })
      // CDNJS CSS
      .pipe(
        replace(
          /(href=["'])((?:https?:)?\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/(?:twitter-)?bootstrap\/4(?:\.\d+){0,2}(?:-[\w.]+)?\/(?:dist\/)?css\/bootstrap(\.min)?\.css)(["'])/g,
          function (match, p1, p2, p3, p4) {
            CDNLinksChanged++;
            return p1 + 'https://cdnjs.cloudflare.com/ajax/libs/bootstrap/5.3.8/css/bootstrap.min.css' + p4;
          },
        ),
      )
      // JSDelivr CSS
      .pipe(
        replace(
          /(href=["'])((?:https?:)?\/\/cdn\.jsdelivr\.net\/npm\/bootstrap@4(?:\.\d+){0,2}(?:-[\w.]+)?\/dist\/css\/bootstrap(\.min)?\.css)(["'])/g,
          function (match, p1, p2, p3, p4) {
            CDNLinksChanged++;
            return p1 + 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css' + p4;
          },
        ),
      )
      // StackPath / MaxCDN CSS
      .pipe(
        replace(
          /(href=["'])((?:https?:)?\/\/(?:stackpath|maxcdn)\.bootstrapcdn\.com\/bootstrap\/4(?:\.\d+){0,2}(?:-[\w.]+)?\/css\/bootstrap(\.min)?\.css)(["'])/g,
          function (match, p1, p2, p3, p4) {
            CDNLinksChanged++;
            return p1 + 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css' + p4;
          },
        ),
      )
      // UNPKG CSS
      .pipe(
        replace(/(href=["'])((?:https?:)?\/\/unpkg\.com\/bootstrap@4(?:\.\d+){0,2}(?:-[\w.]+)?\/dist\/css\/bootstrap(\.min)?\.css)(["'])/g, function (match, p1, p2, p3, p4) {
          CDNLinksChanged++;
          return p1 + 'https://unpkg.com/bootstrap@5.3.8/dist/css/bootstrap.min.css' + p4;
        }),
      )
      // CDNJS JS
      .pipe(
        replace(
          /(src=["'])((?:https?:)?\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/(?:twitter-)?bootstrap\/4(?:\.\d+){0,2}(?:-[\w.]+)?\/(?:dist\/)?js\/bootstrap(\.min)?\.js)(["'])/g,
          function (match, p1, p2, p3, p4) {
            CDNLinksChanged++;
            return p1 + 'https://cdnjs.cloudflare.com/ajax/libs/bootstrap/5.3.8/js/bootstrap.min.js' + p4;
          },
        ),
      )
      // JSDelivr JS
      .pipe(
        replace(
          /(src=["'])((?:https?:)?\/\/cdn\.jsdelivr\.net\/npm\/bootstrap@4(?:\.\d+){0,2}(?:-[\w.]+)?\/dist\/js\/bootstrap(\.min)?\.js)(["'])/g,
          function (match, p1, p2, p3, p4) {
            CDNLinksChanged++;
            return p1 + 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/js/bootstrap.min.js' + p4;
          },
        ),
      )
      // StackPath / MaxCDN JS
      .pipe(
        replace(
          /(src=["'])((?:https?:)?\/\/(?:stackpath|maxcdn)\.bootstrapcdn\.com\/bootstrap\/4(?:\.\d+){0,2}(?:-[\w.]+)?\/js\/bootstrap(\.min)?\.js)(["'])/g,
          function (match, p1, p2, p3, p4) {
            CDNLinksChanged++;
            return p1 + 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/js/bootstrap.min.js' + p4;
          },
        ),
      )
      // UNPKG JS
      .pipe(
        replace(/(src=["'])((?:https?:)?\/\/unpkg\.com\/bootstrap@4(?:\.\d+){0,2}(?:-[\w.]+)?\/dist\/js\/bootstrap(\.min)?\.js)(["'])/g, function (match, p1, p2, p3, p4) {
          CDNLinksChanged++;
          return p1 + 'https://unpkg.com/bootstrap@5.3.8/dist/js/bootstrap.min.js' + p4;
        }),
      )
      // CDNJS Bundle JS
      .pipe(
        replace(
          /(src=["'])((?:https?:)?\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/(?:twitter-)?bootstrap\/4(?:\.\d+){0,2}(?:-[\w.]+)?\/(?:dist\/)?js\/bootstrap\.bundle(\.min)?\.js)(["'])/g,
          function (match, p1, p2, p3, p4) {
            CDNLinksChanged++;
            return p1 + 'https://cdnjs.cloudflare.com/ajax/libs/bootstrap/5.3.8/js/bootstrap.bundle.min.js' + p4;
          },
        ),
      )
      // JSDelivr Bundle JS
      .pipe(
        replace(
          /(src=["'])((?:https?:)?\/\/cdn\.jsdelivr\.net\/npm\/bootstrap@4(?:\.\d+){0,2}(?:-[\w.]+)?\/dist\/js\/bootstrap\.bundle(\.min)?\.js)(["'])/g,
          function (match, p1, p2, p3, p4) {
            CDNLinksChanged++;
            return p1 + 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/js/bootstrap.bundle.min.js' + p4;
          },
        ),
      )
      // StackPath / MaxCDN Bundle JS
      .pipe(
        replace(
          /(src=["'])((?:https?:)?\/\/(?:stackpath|maxcdn)\.bootstrapcdn\.com\/bootstrap\/4(?:\.\d+){0,2}(?:-[\w.]+)?\/js\/bootstrap\.bundle(\.min)?\.js)(["'])/g,
          function (match, p1, p2, p3, p4) {
            CDNLinksChanged++;
            return p1 + 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/js/bootstrap.bundle.min.js' + p4;
          },
        ),
      )
      // UNPKG Bundle JS
      .pipe(
        replace(/(src=["'])((?:https?:)?\/\/unpkg\.com\/bootstrap@4(?:\.\d+){0,2}(?:-[\w.]+)?\/dist\/js\/bootstrap\.bundle(\.min)?\.js)(["'])/g, function (match, p1, p2, p3, p4) {
          CDNLinksChanged++;
          return p1 + 'https://unpkg.com/bootstrap@5.3.8/dist/js/bootstrap.bundle.min.js' + p4;
        }),
      )
      // Replace the stale Bootstrap 4 SRI hash on rewritten CDN tags, otherwise browsers block the new file
      .pipe(
        replace(/<(?:link|script)\b[^>]*>/g, function (tag) {
          const file = tag.match(/bootstrap[@/]5\.3\.8\/(?:dist\/)?(css\/bootstrap\.min\.css|js\/bootstrap\.min\.js|js\/bootstrap\.bundle\.min\.js)["']/);
          if (!file) {
            return tag;
          }
          return tag.replace(/(\sintegrity\s*=\s*["'])[^"']*(["'])/, '$1' + BOOTSTRAP_SRI[file[1]] + '$2');
        }),
      )
      .pipe(
        replace(DATA_ATTRIBUTE, function () {
          dataAttrChanged++;
          return 'data-bs-';
        }),
      )
      // Attribute selectors in scripts and styles, such as $('[data-dismiss="modal"]')
      .pipe(
        replace(DATA_ATTRIBUTE_SELECTOR, function () {
          dataAttrChanged++;
          return '[data-bs-';
        }),
      )
      .pipe(
        replace(CLASS_ATTRIBUTE, function (match, start, tagName, beforeQuote, quote, classes) {
          const result = migrateClasses(classes, tagName.toLowerCase());
          cssClassChanged += result.changed;
          return start + beforeQuote + quote + result.classes + quote;
        }),
      )
      // .btn-close draws its own icon, so remove the "x" that was the content of the Bootstrap 4 close button
      .pipe(replace(CLOSE_BUTTON, '$1'))
      .pipe(dest(options.dest, { encoding: 'latin1' }))
      .on('data', (data) => {
        if (options.verbose) {
          console.log(`Wrote file: ${data.path}`);
        }
      })
      .on('end', function () {
        console.log(`Completed! Changed ${cssClassChanged} CSS class names, ${dataAttrChanged} data-attributes and ${CDNLinksChanged} CDN links.`);
      })
  );
}

/** parses cli args array and return an options object */
function parseArgs() {
  const options = Object.assign({}, DEFAULT_OPTIONS);

  // Accept both `--src ./dir` and `--src=./dir`
  const argv = process.argv.flatMap((arg) => {
    const flag = arg.match(/^(--(?:src|dest|glob))=([^]*)$/);
    return flag ? [flag[1], flag[2]] : [arg];
  });
  argv.forEach((flag, i) => {
    const value = argv[i + 1];
    if (['--src', '--dest', '--glob'].includes(flag) && (!value || value.startsWith('--'))) {
      throw new Error(`Missing value for the ${flag} option.`);
    }
    switch (flag) {
      case '--src': {
        options.src = value;
        break;
      }
      case '--dest': {
        options.dest = value;
        break;
      }
      case '--glob': {
        options.defaultFileGlob = value;
        break;
      }
      case '--overwrite': {
        options.overwrite = true;
        options.dest = './';
        if (argv.includes('--dest')) {
          throw new Error('Cannot use --overwrite and --dest options together.');
        }
        break;
      }
      case '--verbose': {
        options.verbose = true;
        break;
      }

      default:
        break;
    }
  });
  return options;
}

exports.migrate = migrate;
