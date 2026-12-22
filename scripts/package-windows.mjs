// Run on the build host (Windows, macOS, or Linux) after building the app and
// the two Windows helpers. Pure Node.js — no bash, zip, or unzip required.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import yauzl from "yauzl";

const defaultRoot = fileURLToPath(new URL("../", import.meta.url));

// Precomputed IEEE 802.3 CRC-32 table for deterministic pure-Node ZIP creation.
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

// DOS date/time for 2000-01-01 00:00:00 (matches touch -t 200001010000).
const FIXED_DOS_TIME = 0x0000;
const FIXED_DOS_DATE = ((2000 - 1980) << 9) | (1 << 5) | 1;

export function buildDeterministicZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const [entryName, rawData] of entries) {
    const nameBuf = Buffer.from(entryName, "utf8");
    const data = Buffer.isBuffer(rawData) ? rawData : Buffer.from(rawData);
    const checksum = crc32(data);
    const compressed = deflateRawSync(data, { level: 9 });
    const useDeflate = compressed.length < data.length;
    const method = useDeflate ? 8 : 0;
    const payload = useDeflate ? compressed : data;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(FIXED_DOS_TIME, 10);
    localHeader.writeUInt16LE(FIXED_DOS_DATE, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // signature
    centralHeader.writeUInt16LE(0x0314, 4); // version made by: Unix, 2.0
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(FIXED_DOS_TIME, 12);
    centralHeader.writeUInt16LE(FIXED_DOS_DATE, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38); // regular file, 0644
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

export async function readZipEntries(zipPath) {
  const data = fs.readFileSync(zipPath);
  const archive = await yauzl.fromBufferPromise(data, { strictFileNames: true, validateEntrySizes: true });
  const names = [];
  const map = new Map();
  try {
    for await (const entry of archive.eachEntry()) {
      const type = (entry.externalFileAttributes >>> 16) & 0xf000;
      assert.ok(!type || type === 0x8000, "Expected regular files in " + entry.fileName);
      assert.ok(!(entry.externalFileAttributes & 0x410), "Unexpected special attributes in " + entry.fileName);
      names.push(entry.fileName);
      const chunks = [];
      for await (const chunk of await archive.openReadStreamPromise(entry)) {
        chunks.push(chunk);
      }
      map.set(entry.fileName, Buffer.concat(chunks));
    }
  } finally {
    archive.close();
  }
  return { names, map };
}

export function loadWindowsReleaseFileList(root = defaultRoot) {
  const scriptPath = path.join(root, "scripts", "package-membership.sh");
  const scriptText = fs.readFileSync(scriptPath, "utf8");
  const match = scriptText.match(/cat <<'FILES'\r?\n([\s\S]*?)\r?\nFILES\r?\n/);
  assert.ok(match, "Could not parse release file list from scripts/package-membership.sh");
  const files = new Map();
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const [name, source = name] = line.split(/\s+/);
    files.set(name, source === "docs/FLOW_QUICKSTART.md" ? "docs/WINDOWS_QUICKSTART.md" : source);
  }
  for (const name of ["dist/windows/flow-ui.exe", "dist/windows/flow-media.exe", "docs/WINDOWS_VERIFY.md"]) {
    files.set(name, name);
  }
  files.set("verify-windows.ps1", "scripts/verify-windows.ps1");
  return files;
}

export function checkPE(data, name) {
  // Validate the AMD64 PE32+ headers on the build host.
  const offset = data.length >= 64 ? data.readUInt32LE(0x3c) : 0;
  const coff = offset + 4;
  const ok =
    data.subarray(0, 2).toString() === "MZ" &&
    offset >= 64 &&
    coff + 22 <= data.length &&
    data.readUInt32LE(offset) === 0x4550 &&
    data.readUInt16LE(coff) === 0x8664 &&
    data.readUInt16LE(coff + 2) > 0 &&
    (data.readUInt16LE(coff + 18) & 0x2002) === 2 &&
    data.readUInt16LE(coff + 16) >= 112 &&
    data.readUInt16LE(coff + 20) === 0x20b &&
    coff + 20 + data.readUInt16LE(coff + 16) + 40 * data.readUInt16LE(coff + 2) <= data.length;
  assert.ok(ok, "Expected a Windows x64 executable in " + name);
}

export function releaseBytes(name, source, { root = defaultRoot, version } = {}) {
  const ver = version ?? JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
  assert.match(ver, /^\d+\.\d+\.\d+$/);
  for (const input of [name, source]) {
    assert.ok(
      input.split("/").every((part) => /^[a-z0-9_-][a-z0-9_.-]*$/i.test(part)),
      "Invalid release path"
    );
  }
  let file = root;
  for (const part of source.split("/")) {
    file = path.join(file, part);
    assert.ok(!fs.lstatSync(file).isSymbolicLink(), "Refusing a symlink in " + source);
  }
  const stat = fs.statSync(file);
  assert.ok(stat.isFile() && stat.size > 0 && stat.size <= 16 * 1024 * 1024, "Invalid release input " + source);
  const data = fs.readFileSync(file);
  const text = data.toString("utf8");
  const privateInfo =
    /(?:\/Users\/[^/\s]+\/|[a-z]:[\\/]Users[\\/][^\\/\s]+[\\/]|[\w.+-]+@(?:gmail|googlemail)\.com\b|[\w-]+\.apps\.googleusercontent\.com\b|-----BEGIN (?:\w+ )?PRIVATE KEY-----|https:\/\/flow\.google\.com\/(?:u\/\d+\/)?project\/[\da-f-]{36})/i;
  assert.ok(
    !privateInfo.test(text) && (!name.endsWith(".exe") || !privateInfo.test(data.toString("utf16le"))),
    "Review local or private content in " + source
  );
  if (name.endsWith(".exe")) checkPE(data, name);
  // The repository keeps both guides in docs/. The ZIP promotes the quick
  // start to the root and supplies a plain-text copy for File Explorer.
  if (source === "docs/WINDOWS_QUICKSTART.md") {
    const guide = text
      .replace(/\r\n/g, "\n")
      .replace(/^(# Craft Flow · Windows x64 预览版 )\d+\.\d+\.\d+$/m, (_, title) => title + ver)
      .replaceAll("](./WINDOWS_VERIFY.md)", "](docs/WINDOWS_VERIFY.md)");
    return Buffer.from(name === "00-START-HERE.txt" ? guide.replaceAll("`", "") : guide);
  }
  if (name === "docs/WINDOWS_VERIFY.md") {
    return Buffer.from(text.replace(/\r\n/g, "\n").replaceAll("](./WINDOWS_QUICKSTART.md)", "](../README.md)"));
  }
  if (name === "plugin.json") {
    const manifest = JSON.parse(text);
    assert.equal(manifest.name, "craft-flow");
    assert.equal(manifest.version, ver);
    manifest.displayName = "Craft Flow (Windows Preview)";
    manifest.description =
      "Windows x64 preview for Antigravity. Use Google Flow credits in regular Chrome or Microsoft Edge with Windows UI Automation. No extra extension or API key for this workflow. Native helpers are unsigned. First sign-in, paid generation and unattended return of new work still need testing. Independent plugin.";
    return Buffer.from(JSON.stringify(manifest, null, 2) + "\n");
  }
  if (name === "skills/craft-flow/SKILL.md") {
    // Retain the common studio instructions and adapt only the platform notes.
    const skill = text
      .replace(/\r\n/g, "\n")
      .replace(
        /## Google Flow membership[\s\S]*?(?=\*\*Sign in to Flow with Google\*\*)/,
        "## Google Flow membership\n\nWindows x64 preview. First sign-in, paid generation and unattended return of new work still need testing. Open the Google Flow panel in Craft Flow. " +
          "The Windows helper uses UI Automation with the visible controls in regular Chrome or Microsoft Edge. Keep your browser and Antigravity at standard privileges. " +
          "Leave sign-in, verification, welcome prompts, permissions, new project creation and spending to the user. " +
          "Never assume a balance or that a request succeeded. If verification fails, stop and offer manual import.\n\n"
      )
      .replaceAll("This Mac", "This PC")
      .replace("project and Downloads first", "project and chosen download folder first")
      .replace("new filenames in Downloads", "new filenames in the chosen download folder")
      .replace(
        /^- \*\*Flow Music\*\* [\s\S]*?(?=^- \*\*Lyria API\*\* )/m,
        "- **Flow Music** uses separate music credits without an API key. On Windows,\n" +
          "  keep the user's music chat selected in regular Chrome or Microsoft Edge. If the chat is\n" +
          "  missing, choose **Open Flow Music** to open the studio. Let the user\n" +
          "  sign in only if prompted and handle any Google One prompts or spending.\n" +
          "  Choose **Find existing track** to review the last song in the selected\n" +
          "  chat. Sending and unattended return still need live testing. If needed, download the\n" +
          "  track and choose **Import audio** for a local MP3 or WAV up to 64 MiB. Never call\n" +
          "  the app-only `studio_flow_music` from chat.\n"
      );
    assert.ok(skill.includes("Windows x64 preview") && !/\bMac(?:OS)?\b/i.test(skill), "Review Windows skill instructions");
    return Buffer.from(skill);
  }
  return data;
}

export function buildWindowsReleaseMap(root = defaultRoot) {
  const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
  assert.match(version, /^\d+\.\d+\.\d+$/);
  const files = loadWindowsReleaseFileList(root);
  const expected = new Map();
  for (const [name, source] of files) {
    expected.set(name, releaseBytes(name, source, { root, version }));
  }
  return { version, expected };
}

export function isolatedChildEnv(home, serviceEnv = {}) {
  const base = {
    HOME: home,
    USERPROFILE: home,
    TMPDIR: home,
    XDG_CONFIG_HOME: path.join(home, "config"),
    XDG_DATA_HOME: path.join(home, "data"),
    TZ: "UTC",
    LC_ALL: "C",
    PATH: process.platform === "win32" ? process.env.PATH || "" : "/usr/bin:/bin",
  };
  if (process.platform === "win32") {
    for (const key of ["SystemRoot", "SystemDrive", "WINDIR", "TEMP", "TMP", "COMSPEC", "LOCALAPPDATA", "APPDATA", "ProgramFiles", "ProgramFiles(x86)"]) {
      if (process.env[key]) base[key] = process.env[key];
    }
  }
  return { ...base, ...serviceEnv };
}

export function validateServer(folder, home, version) {
  const file = (name) => fs.readFileSync(path.join(folder, name), "utf8");
  const config = JSON.parse(file("mcp_config.json"));
  const service = config.mcpServers.studio;
  assert.deepEqual(Object.keys(config.mcpServers), ["studio"]);
  assert.equal(service.command, "node");
  assert.deepEqual(service.args, ["${PLUGIN_ROOT}/dist/server.cjs", "--data-dir=${PLUGIN_DATA}"]);
  assert.deepEqual(service.env, { NODE_USE_ENV_PROXY: "1" });
  const ui = file("dist/app.html");
  const server = file("dist/server.cjs");
  assert.ok(Buffer.byteLength(ui) <= 10 * 1024 * 1024);
  assert.ok(
    ui.includes("data-flow-windows-preview") && server.includes("flow-ui.exe") && server.includes("flow-media.exe"),
    "Rebuild the Windows client and panel before packaging"
  );
  const data = path.join(home, ".gemini", "antigravity", "plugin_data", "craft-flow");
  const request = [
    { id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "craft-flow-windows-package-check", version: "1" } } },
    { method: "notifications/initialized", params: {} },
    { id: 2, method: "tools/list", params: {} },
    { id: 3, method: "resources/read", params: { uri: "ui://craft-flow/app.html" } },
  ];
  const input = request.map((m) => JSON.stringify({ jsonrpc: "2.0", ...m })).join("\n") + "\n";
  const childEnv = isolatedChildEnv(home, { ...service.env, PLUGIN_ROOT: folder, PLUGIN_DATA: data });
  const output = execFileSync(process.execPath, [path.join(folder, "dist", "server.cjs"), "--data-dir=" + data], {
    input,
    cwd: folder,
    env: childEnv,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    timeout: 30_000,
    windowsHide: true,
    stdio: "pipe",
  });
  const responses = output.trim().split(/\r?\n/).map((line) => JSON.parse(line));
  const result = (id) => responses.find((r) => r.id === id)?.result;
  assert.equal(result(1)?.serverInfo?.version, version, "Rebuild dist for this release");
  assert.deepEqual(result(2)?.tools?.find((t) => t.name === "studio_plugin_update")?._meta?.ui?.visibility, ["app"]);
  assert.ok(ui.includes("cf-update-badge"), "Update panel missing");
  const flow = result(2)?.tools?.find((tool) => tool.name === "studio_google_flow");
  const actions = flow?.inputSchema?.properties?.action?.enum;
  for (const action of ["macStart", "macAccounts", "macSwitch", "quote", "generate", "macTrack", "macImport", "macReview"]) {
    assert.ok(actions?.includes(action), "Missing Google Flow action " + action);
  }
  const music = result(2)?.tools?.find((tool) => tool.name === "studio_flow_music");
  assert.deepEqual(music?._meta?.ui?.visibility, ["app"]);
  for (const action of ["reviewExisting", "collectExisting"]) {
    assert.ok(music.inputSchema.properties.action.enum.includes(action), "Missing music action " + action);
  }
  assert.ok(result(3)?.contents?.[0]?.text === ui, "MCP App HTML mismatch");
  return childEnv;
}

async function main() {
  const args = process.argv.slice(2);
  const verifyOnly = args[0] === "--verify";
  if (args.length !== (verifyOnly ? 2 : 1) || !args.at(-1) || args.at(-1).startsWith("--")) {
    throw new Error("Usage: node scripts/package-windows.mjs OUTDIR | --verify ZIP");
  }
  const dest = path.resolve(args.at(-1));
  const { version, expected } = buildWindowsReleaseMap(defaultRoot);
  const entries = Array.from(expected.keys(), (name) => "craft-flow/" + name);
  const archive = verifyOnly ? dest : path.join(dest, "Craft-Flow-" + version + "-Windows-x64-preview.zip");

  async function verify(zipPath) {
    const { names, map } = await readZipEntries(zipPath);
    assert.deepEqual(names, entries, "Unexpected ZIP contents");
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "craft-flow-windows-"));
    try {
      const folder = path.join(home, ".gemini", "config", "plugins", "craft-flow");
      for (const [name, bytes] of expected) {
        const content = map.get("craft-flow/" + name);
        assert.ok(content && content.equals(bytes), "Release mismatch in " + name);
        const target = path.join(folder, name);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content, { flag: "wx" });
      }
      const isolated = validateServer(folder, home, version);
      try {
        for (const input of [zipPath, folder]) {
          execFileSync("agy", ["plugin", "validate", input, "--strict"], { cwd: home, env: isolated, stdio: "pipe", windowsHide: true });
        }
        const listed = execFileSync("agy", ["plugin", "list"], { cwd: home, env: isolated, encoding: "utf8", stdio: "pipe", windowsHide: true });
        assert.match(listed, /- craft-flow \(enabled,/);
        console.error("Antigravity CLI strict validation and isolated discovery passed");
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        console.error("Antigravity CLI unavailable, skipped CLI validation");
      }
      console.error(
        "Craft Flow " + version + " · " + expected.size + " files · isolated " + process.platform + " MCP startup and UI checks passed."
      );
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  }

  if (verifyOnly) {
    await verify(archive);
  } else {
    fs.mkdirSync(dest, { recursive: true });
    const tmp = fs.mkdtempSync(path.join(dest, ".craft-flow-win-"));
    try {
      const zipPath = path.join(tmp, "preview.zip");
      const zipBuf = buildDeterministicZip(Array.from(expected, ([name, bytes]) => ["craft-flow/" + name, bytes]));
      fs.writeFileSync(zipPath, zipBuf);
      await verify(zipPath);
      const manifest = path.join(dest, "SHA256.txt");
      const basename = path.basename(archive);
      const previous = fs.lstatSync(manifest, { throwIfNoEntry: false });
      if (previous) {
        assert.ok(
          previous.isFile() &&
            previous.size < 1024 &&
            fs.readFileSync(manifest, "utf8").trimEnd().replace(/^[a-f0-9]{64}  /i, "") === basename,
          "Use a dedicated Windows output folder with no unrelated checksum manifest"
        );
      }
      const checks = path.join(tmp, "SHA256.txt");
      fs.writeFileSync(checks, createHash("sha256").update(zipBuf).digest("hex") + "  " + basename + "\n");
      fs.renameSync(zipPath, archive);
      fs.renameSync(checks, manifest);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
  console.log(archive);
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  await main();
}
