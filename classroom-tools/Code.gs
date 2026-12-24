// K-NAM Classroom Tools • Google Apps Script (V8), bound to a teacher's Sheet.
const HEADERS_ = [
  "ห้องเรียน",
  "แก้ไขล่าสุด (UTC)",
  "รุ่นข้อมูล",
  "นักเรียน (คน)",
  "คะแนนทีม",
  "ข้อมูลโปรแกรม (JSON)",
];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("K-NAM")
    .addItem("เปิดเครื่องมือห้องเรียน", "openClassroom")
    .addToUi();
}

// Only called from the script editor or the spreadsheet, never via a web request.
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book)
    throw new Error(
      "เปิด Apps Script จากเมนูส่วนขยายใน Google Sheets แล้วเรียก setup อีกครั้ง",
    );
  const owner = Session.getActiveUser().getEmail();
  if (!owner) throw new Error("กรุณาเข้าสู่ระบบ Google");
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const existing = props.getProperty("owner");
    if (existing && existing !== owner)
      throw new Error("บัญชีนี้ไม่ได้ติดตั้งเครื่องมือชุดนี้");
    let sh = book.getSheetByName("Classroom");
    if (!sh) sh = book.insertSheet("Classroom");
    if (!sh.getLastRow()) {
      sh.getRange("B2")
        .setValue("K-NAM Classroom Tools")
        .setFontSize(14)
        .setFontWeight("bold");
      sh.getRange("B3:C3").setValues([
        ["Classroom", "แก้ไขข้อมูลผ่านแอปเท่านั้น"],
      ]);
      sh.getRange("B5:G5")
        .setValues([HEADERS_])
        .setFontWeight("bold")
        .setBackground("#f2f2f2");
      [235, 215, 98, 120, 310, 350].forEach((w, i) =>
        sh.setColumnWidth(i + 2, w),
      );
      sh.setFrozenRows(5);
    }
    verify_(sh);
    SpreadsheetApp.flush();
    props.setProperties({ book: book.getId(), owner: owner });
  } finally {
    lock.releaseLock();
  }
  onOpen();
}

function verify_(sh) {
  if (
    !sh ||
    JSON.stringify(sh.getRange("B5:G5").getValues()[0]) !==
      JSON.stringify(HEADERS_)
  )
    throw new Error("ตรวจสอบหัวตาราง Classroom แถวที่ 5 ก่อนใช้งาน");
}

function database_() {
  const props = PropertiesService.getScriptProperties();
  const user = Session.getActiveUser().getEmail();
  if (!user || user !== props.getProperty("owner"))
    throw new Error(
      "กรุณารัน setup จากชีตและใช้งานด้วยบัญชีผู้ติดตั้งเท่านั้น",
    );
  const sh = SpreadsheetApp.openById(props.getProperty("book")).getSheetByName(
    "Classroom",
  );
  verify_(sh);
  return sh;
}

function page_() {
  return HtmlService.createHtmlOutputFromFile("index").getContent();
}

function interface_(tool) {
  const code = /^00[1-5]$/.test(tool) ? tool : "001";
  const html = page_().replace('data-tool="auto"', 'data-tool="' + code + '"');
  return HtmlService.createHtmlOutput(html)
    .setTitle("K-NAM Classroom Tools")
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

function openClassroom() {
  setup();
  SpreadsheetApp.getUi().showModalDialog(
    interface_().setWidth(1180).setHeight(760),
    "K-NAM Classroom Tools",
  );
}

function doGet(e) {
  database_();
  return interface_(e && e.parameter && e.parameter.tool);
}

function roomNames_(sh) {
  const count = sh.getLastRow() - 5;
  return count > 0
    ? sh
        .getRange(6, 2, count, 1)
        .getDisplayValues()
        .map((row) => row[0])
    : [];
}

function loadRoom(name) {
  const sh = database_(),
    names = roomNames_(sh);
  const room = name || names.find(Boolean) || "ห้องเรียน 1";
  const i = names.indexOf(room);
  if (i < 0)
    return { room, names: names.filter(Boolean), version: 0, data: null };
  const row = sh.getRange(i + 6, 4, 1, 4).getValues()[0];
  return {
    room,
    names: names.filter(Boolean),
    version: row[0],
    data: JSON.parse(row[3]),
  };
}

function validate_(d) {
  const num = (x, min, max) => Number.isSafeInteger(x) && x >= min && x <= max;
  const list = (a, n, test) =>
    Array.isArray(a) && a.length <= n && a.every(test);
  const label = (s, n) =>
    typeof s === "string" && s.trim() && s.length <= n && !/[\r\n]/.test(s);
  const validIndex = (i) => num(i, 0, d.names.length - 1);
  if (
    !d ||
    !list(d.names, 200, (x) => label(x, 80)) ||
    !list(d.picks, 200, validIndex) ||
    typeof d.unique !== "boolean" ||
    !num(d.min, 1, 9999) ||
    !num(d.max, d.min, d.min + 999) ||
    d.max > 9999 ||
    !list(d.skip, 1000, (n) => num(n, d.min, d.max)) ||
    !list(
      d.numbers,
      1000,
      (n) => num(n, d.min, d.max) && !d.skip.includes(n),
    ) ||
    typeof d.distinct !== "boolean" ||
    !num(d.count, 1, 30) ||
    !list(d.groups, 30, (g) => list(g, 200, validIndex)) ||
    !list(
      d.teams,
      30,
      (t) => label(t.name, 40) && num(t.score, -99999, 99999),
    ) ||
    !d.teams.length ||
    !d.clock ||
    !["up", "down"].includes(d.clock.mode) ||
    !num(d.clock.duration, 1000, 5999000) ||
    !num(d.clock.value, 0, 359999000) ||
    !num(d.clock.start, 0, 9999999999999)
  )
    throw new Error("ข้อมูลห้องเรียนไม่ถูกต้อง");
  const json = JSON.stringify(d);
  if (json.length > 48000)
    throw new Error("ข้อมูลเกินความจุ กรุณาลดจำนวนรายชื่อ");
  return json;
}

function saveRoom(room, version, data) {
  if (
    typeof room !== "string" ||
    !room ||
    room !== room.trim() ||
    room.length > 40 ||
    /^[=+'@-]|[\x00-\x1f]/.test(room) ||
    !Number.isSafeInteger(version) ||
    version < 0
  )
    throw new Error("ชื่อห้องหรือรุ่นข้อมูลไม่ถูกต้อง");
  const json = validate_(data);
  const lock = LockService.getScriptLock();
  lock.waitLock(12000);
  try {
    const sh = database_(),
      names = roomNames_(sh),
      i = names.indexOf(room);
    const row = i < 0 ? names.length + 6 : i + 6;
    const current = i < 0 ? 0 : sh.getRange(row, 4).getValue();
    if (version !== current)
      throw new Error("ห้องนี้ถูกแก้ไขจากหน้าต่างอื่น กรุณาโหลดข้อมูลใหม่");
    if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 10);
    const scores = data.teams
      .map((t) => t.name + " (" + t.score + ")")
      .join(" / ");
    const range = sh.getRange(row, 2, 1, 6);
    range.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
    sh.getRange(row, 2).setNumberFormat("@");
    range.setValues([
      [
        room,
        new Date().toISOString(),
        version + 1,
        data.names.length,
        "ทีม: " + scores,
        json,
      ],
    ]);
    SpreadsheetApp.flush();
    return version + 1;
  } finally {
    lock.releaseLock();
  }
}
