const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..');

function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bs5-migrate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function runGulp(cwd, ...args) {
  const gulp = path.join(root, 'node_modules', 'gulp', 'bin', 'gulp.js');
  return execFileSync(process.execPath, [gulp, '--gulpfile', path.join(root, 'gulpfile.js'), '--cwd', cwd, 'migrate', ...args], { encoding: 'utf8', stdio: 'pipe' });
}

/** Runs the real gulp task on one file in a temporary folder and returns the migrated bytes */
function migrateFile(t, content, name = 'index.html') {
  const dir = makeTempDir(t);
  const file = path.join(dir, 'pages', name);
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, content);
  runGulp(dir, '--src=./pages');
  return fs.readFileSync(file);
}

const CASES = {
  'keeps going past template code in other attributes': ['<div id="<%= x %>" class="float-left"></div>', '<div id="<%= x %>" class="float-start"></div>'],
  'keeps going past template code in the class attribute': [
    `<a class="btn <?php echo $a ? 'close' : ''; ?> float-left {{ media }}"></a>`,
    `<a class="btn <?php echo $a ? 'close' : ''; ?> float-start {{ media }}"></a>`,
  ],
  'migrates a class attribute inside a template condition': ['<div {{#if a}}class="text-left"{{/if}}></div>', '<div {{#if a}}class="text-start"{{/if}}></div>'],
  'migrates every class in an attribute': ['<i class="ml-1 float-left text-md-right"></i>', '<i class="ms-1 float-start text-md-end"></i>'],
  'leaves bound class expressions alone': ['<a :class="{ close: isOpen }" class="mr-2"></a>', '<a :class="{ close: isOpen }" class="me-2"></a>'],
  'leaves variables in a class attribute alone': [
    `<p class='" . $media . $row[media] . f("media") . " mr-1'></p>`,
    `<p class='" . $media . $row[media] . f("media") . " me-1'></p>`,
  ],
  'migrates custom controls in any order': [
    '<div class="custom-control custom-control-inline custom-radio"></div><div class="custom-switch custom-control"></div>',
    '<div class="form-check form-check-inline"></div><div class="form-switch form-check"></div>',
  ],
  'migrates sr-only-focusable in any order': ['<a class="sr-only-focusable sr-only"></a>', '<a class="visually-hidden-focusable"></a>'],
  'keeps the quotes of a select': [`<?php echo "<select class='form-control form-control-sm'>"; ?>`, `<?php echo "<select class='form-select form-select-sm'>"; ?>`],
  'renames width only on a collapse': ['<i class="width"></i><i class="collapse width"></i>', '<i class="width"></i><i class="collapse collapse-horizontal"></i>'],
  'removes the x from close buttons only': [
    '<button class="close">&times;</button><button class="close"><span aria-hidden="true">×</span></button><button class="btn">Tag <span aria-hidden="true">&times;</span></button>',
    '<button class="btn-close"></button><button class="btn-close"></button><button class="btn">Tag <span aria-hidden="true">&times;</span></button>',
  ],
  'keeps the whitespace before data attributes': ['<a\n\tdata-toggle="modal"\ndata-target="#x"></a>', '<a\n\tdata-bs-toggle="modal"\ndata-bs-target="#x"></a>'],
  'migrates data attribute selectors': [`$('[data-dismiss="modal"], [data-toggle]')`, `$('[data-bs-dismiss="modal"], [data-bs-toggle]')`],
  'migrates short and protocol-relative CDN links': [
    '<link href="https://cdn.jsdelivr.net/npm/bootstrap@4/dist/css/bootstrap.min.css"><script src="//unpkg.com/bootstrap@4.6/dist/js/bootstrap.bundle.js"></script>',
    '<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css"><script src="https://unpkg.com/bootstrap@5.3.8/dist/js/bootstrap.bundle.min.js"></script>',
  ],
};

for (const [name, [input, expected]] of Object.entries(CASES)) {
  test(name, (t) => {
    assert.equal(migrateFile(t, input).toString(), expected);
  });
}

test('keeps the byte order mark and non-UTF-8 bytes', (t) => {
  const bom = Buffer.from('\ufeff<p>\u00e9t\u00e9 \u4f60</p>');
  assert.deepEqual(migrateFile(t, bom, 'bom.cshtml'), bom);
  const latin1 = Buffer.from('<p>\u00e9t\u00e9</p>', 'latin1');
  assert.deepEqual(migrateFile(t, latin1, 'latin1.asp'), latin1);
});

test('rejects an option without a value', (t) => {
  assert.throws(() => runGulp(makeTempDir(t), '--src'), /Missing value for the --src option/);
});
