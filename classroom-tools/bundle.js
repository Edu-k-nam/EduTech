// The installer and CLI use the exact same two source files.
function bundle(server, html) {
  const pattern = /function page_\(\) \{[\s\S]*?\r?\n\}/;
  if (!pattern.test(server) || !html.includes('data-tool="auto"'))
    throw Error("ตรวจสอบไฟล์ต้นฉบับ");
  const body = html
    .split("\n")
    .map((line) => JSON.stringify(line))
    .join(",\n    ");
  return server.replace(
    pattern,
    () =>
      "function page_() {\n  return [\n    " + body + '\n  ].join("\\n");\n}',
  );
}
if (typeof module !== "undefined") {
  module.exports = bundle;
  if (require.main === module) {
    const read = (file) =>
      require("node:fs").readFileSync(__dirname + "/" + file, "utf8");
    process.stdout.write(bundle(read("Code.gs"), read("index.html")));
  }
}
