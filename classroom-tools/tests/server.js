// Run the single-paste installer against an in-memory Apps Script test double.
const vm = require("node:vm"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const bundle = require("../bundle");
const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
const src = bundle(fs.readFileSync(__dirname + "/../Code.gs", "utf8"), html);
let owner = "teacher@example.invalid",
  held = false;
const props = {},
  grid = [];
const sheet = {
  getLastRow: () => grid.length,
  getMaxRows: () => 1000,
  setColumnWidth() {},
  setFrozenRows() {},
  getRange(r, c, h = 1, w = 1) {
    if (typeof r === "string") {
      const [_, col, num, end] = /^([A-Z])(\d+)(?::([A-Z])\d+)?$/.exec(r);
      return this.getRange(
        +num,
        col.charCodeAt(0) - 64,
        1,
        end ? 1 + end.charCodeAt(0) - col.charCodeAt(0) : 1,
      );
    }
    return {
      setValues(rows) {
        assert.equal(h, rows.length);
        rows.forEach((values, i) => {
          assert.equal(w, values.length);
          const row = (grid[r + i - 1] ??= []);
          values.forEach((v, j) => {
            row[c + j - 1] = v;
          });
        });
        return this;
      },
      setValue(x) {
        return this.setValues([[x]]);
      },
      getValues() {
        return Array.from({ length: h }, (_, i) =>
          Array.from(
            { length: w },
            (_, j) => grid[r + i - 1]?.[c + j - 1] ?? "",
          ),
        );
      },
      getValue() {
        return this.getValues()[0][0];
      },
      getDisplayValues() {
        return this.getValues();
      },
      setNumberFormat() {
        return this;
      },
      setFontWeight() {
        return this;
      },
      setFontSize() {
        return this;
      },
      setBackground() {
        return this;
      },
      setWrapStrategy() {
        return this;
      },
    };
  },
};
const book = {
  getId: () => "test",
  getSheetByName: (n) => (n === "Classroom" ? sheet : null),
};
const ctx = vm.createContext({
  Session: { getActiveUser: () => ({ getEmail: () => owner }) },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (k) => props[k],
      setProperties: (v) => Object.assign(props, v),
    }),
  },
  LockService: {
    getScriptLock: () => ({
      waitLock() {
        assert(!held);
        held = true;
      },
      releaseLock() {
        held = false;
      },
    }),
  },
  SpreadsheetApp: {
    getActiveSpreadsheet: () => book,
    openById: (id) => {
      assert.equal(id, "test");
      return book;
    },
    flush() {},
    WrapStrategy: { CLIP: 1 },
    getUi: () => ({
      createMenu: () => ({ addItem: () => ({ addToUi() {} }) }),
    }),
  },
  HtmlService: {
    createHtmlOutput: (s) => ({
      html: s,
      setTitle() {
        return this;
      },
      addMetaTag() {
        return this;
      },
    }),
  },
});
vm.runInContext(src, ctx);
assert.equal(ctx.page_(), html);
assert.throws(() => ctx.loadRoom());
ctx.setup();
assert(
  ctx.doGet({ parameter: { tool: "004" } }).html.includes('data-tool="004"'),
);
assert(
  ctx
    .doGet({ parameter: { tool: '"<script>' } })
    .html.includes('data-tool="001"'),
);
const data = {
  names: ["A", "B", "C"],
  picks: [0, 1],
  unique: true,
  min: 1,
  max: 10,
  skip: [2],
  numbers: [3],
  distinct: true,
  count: 2,
  groups: [[1, 2], [0]],
  clock: { mode: "down", duration: 1000, start: 0, value: 1000 },
  teams: [{ name: "=1+2", score: 5 }],
};
assert.equal(ctx.loadRoom().data, null);
assert.equal(ctx.saveRoom("ป.6/1", 0, data), 1);
ctx.setup();
assert.equal(ctx.loadRoom().room, "ป.6/1");
assert.equal(JSON.stringify(ctx.loadRoom().data), JSON.stringify(data));
assert(!grid[5].some((x) => String(x).startsWith("=")));
assert.throws(() => ctx.saveRoom("ป.6/1", 0, data), /หน้าต่าง/);
assert.throws(() => ctx.saveRoom("=bad", 0, data));
assert.throws(() => ctx.saveRoom("ป.6/1", 1, { ...data, picks: [5] }));
assert.throws(() => ctx.saveRoom("ป.6/1", 1, { ...data, numbers: [2] }));
assert.equal(ctx.saveRoom("ป.6/1", 1, data), 2);
assert.equal(ctx.saveRoom("ป.6/2", 0, { ...data, picks: [] }), 1);
assert.equal(ctx.loadRoom("ป.6/2").data.picks.length, 0);
assert.equal(ctx.loadRoom("ป.6/1").data.picks.length, 2);
owner = "other@example.invalid";
assert.throws(() => ctx.setup());
assert.throws(() => ctx.loadRoom());
assert.throws(() => ctx.saveRoom("ป.6/1", 2, data));
assert(!held);
console.log(
  "Bundle, setup, access control, routing, validation, persistence & version conflicts OK",
);
