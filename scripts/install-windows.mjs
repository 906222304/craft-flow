// One-command local Windows installer for Craft Flow.
// Uses the exact same allowlist as scripts/package-windows.mjs (no .git, src/, or node_modules).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildWindowsReleaseMap, validateServer } from "./package-windows.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const home = os.homedir();
const configDir = path.join(home, ".gemini", "config");
const pluginsDir = path.join(configDir, "plugins");
const targetDir = path.join(pluginsDir, "craft-flow");
const backupsDir = path.join(configDir, "craft-flow-backups");

for (const req of ["dist/server.cjs", "dist/app.html", "dist/windows/flow-ui.exe", "dist/windows/flow-media.exe"]) {
  const full = path.join(root, req);
  assert.ok(fs.existsSync(full), `Missing build output: ${req}. Run "npm run build:windows" first.`);
}

const { version, expected } = buildWindowsReleaseMap(root);

fs.mkdirSync(pluginsDir, { recursive: true });
fs.mkdirSync(backupsDir, { recursive: true });

const stamp = `${version}-${Date.now()}`;
const workDir = fs.mkdtempSync(path.join(backupsDir, `local-${stamp}-`));
const stageDir = path.join(workDir, "next");
const backupDir = path.join(workDir, "craft-flow-prev");
let oldMoved = false;

try {
  fs.mkdirSync(stageDir, { recursive: true });
  for (const [name, bytes] of expected) {
    const out = path.join(stageDir, name);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, bytes, { flag: "wx" });
  }

  // Preserve a valid custom local launcher (e.g., absolute agy-node.exe) if already configured.
  const existingCfgPath = path.join(targetDir, "mcp_config.json");
  if (fs.existsSync(existingCfgPath)) {
    try {
      const localBytes = fs.readFileSync(existingCfgPath);
      const localCfg = JSON.parse(localBytes.toString("utf8"));
      const stageCfg = JSON.parse(expected.get("mcp_config.json").toString("utf8"));
      const cmd = localCfg?.mcpServers?.studio?.command;
      if (
        typeof cmd === "string" &&
        path.isAbsolute(cmd) &&
        /^(?:agy-)?node(?:\.exe)?$/i.test(path.basename(cmd))
      ) {
        const normalized = structuredClone(localCfg);
        normalized.mcpServers.studio.command = "node";
        if (JSON.stringify(normalized) === JSON.stringify(stageCfg)) {
          fs.writeFileSync(path.join(stageDir, "mcp_config.json"), localBytes);
        }
      }
    } catch {}
  }

  // Verify staged helpers and isolated MCP startup before touching live folder.
  const uiSelfTest = JSON.parse(
    execFileSync(path.join(stageDir, "dist", "windows", "flow-ui.exe"), ["--self-test"], {
      encoding: "utf8",
      timeout: 15_000,
      windowsHide: true,
    })
  );
  assert.equal(uiSelfTest?.ok, true, "flow-ui.exe --self-test failed");

  const mediaSelfTest = JSON.parse(
    execFileSync(path.join(stageDir, "dist", "windows", "flow-media.exe"), ["--self-test"], {
      encoding: "utf8",
      timeout: 15_000,
      windowsHide: true,
    })
  );
  assert.equal(mediaSelfTest?.ok, true, "flow-media.exe --self-test failed");
  assert.equal(mediaSelfTest?.decoder, "Media Foundation", "Unexpected flow-media decoder");

  const smokeHome = fs.mkdtempSync(path.join(os.tmpdir(), "cf-install-smoke-"));
  try {
    validateServer(stageDir, smokeHome, version);
  } finally {
    fs.rmSync(smokeHome, { recursive: true, force: true });
  }

  let hotSynced = false;
  let updatedFiles = 0;

  function listRelativeFiles(baseDir, relPrefix = "") {
    const out = [];
    for (const ent of fs.readdirSync(baseDir, { withFileTypes: true })) {
      const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      const full = path.join(baseDir, ent.name);
      if (ent.isDirectory()) out.push(...listRelativeFiles(full, rel));
      else out.push(rel);
    }
    return out;
  }

  function removeEmptyDirs(dir, stopAt) {
    if (dir === stopAt) return;
    try {
      if (fs.readdirSync(dir).length === 0) {
        fs.rmdirSync(dir);
        removeEmptyDirs(path.dirname(dir), stopAt);
      }
    } catch {}
  }

  function syncInPlaceAtomic() {
    fs.cpSync(targetDir, backupDir, { recursive: true });
    oldMoved = true;

    const keep = new Set();
    for (const name of expected.keys()) {
      keep.add(name);
      const srcBytes = fs.readFileSync(path.join(stageDir, name));
      const dest = path.join(targetDir, name);
      if (fs.existsSync(dest)) {
        const cur = fs.readFileSync(dest);
        if (cur.equals(srcBytes)) continue;
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const tmpFile = `${dest}.cf-tmp-${process.pid}`;
      try {
        fs.writeFileSync(tmpFile, srcBytes, { flag: "w" });
        fs.renameSync(tmpFile, dest);
        updatedFiles++;
      } catch (fileErr) {
        try { fs.rmSync(tmpFile, { force: true }); } catch {}
        if (fileErr?.code === "EPERM" || fileErr?.code === "EBUSY") {
          throw new Error(
            `文件 ${name} 被占用（${fileErr.code}），请先在 Antigravity 中停止 Craft Flow 服务，再重新运行 npm run install:windows。`
          );
        }
        throw fileErr;
      }
    }

    for (const rel of listRelativeFiles(targetDir)) {
      if (keep.has(rel)) continue;
      const stale = path.join(targetDir, rel);
      try {
        fs.rmSync(stale, { force: true });
        removeEmptyDirs(path.dirname(stale), targetDir);
      } catch {}
    }

    for (const name of expected.keys()) {
      const a = fs.readFileSync(path.join(stageDir, name));
      const b = fs.readFileSync(path.join(targetDir, name));
      assert.ok(a.equals(b), `Verification mismatch after in-place sync: ${name}`);
    }

    fs.rmSync(stageDir, { recursive: true, force: true });
    hotSynced = true;
  }

  if (fs.existsSync(targetDir)) {
    try {
      fs.renameSync(targetDir, backupDir);
      oldMoved = true;
      try {
        fs.renameSync(stageDir, targetDir);
      } catch (swapErr) {
        if (fs.existsSync(backupDir) && !fs.existsSync(targetDir)) {
          fs.renameSync(backupDir, targetDir);
          oldMoved = false;
        }
        throw swapErr;
      }
    } catch (lockErr) {
      if (lockErr?.code === "EPERM" || lockErr?.code === "EBUSY") {
        syncInPlaceAtomic();
      } else {
        throw lockErr;
      }
    }
  } else {
    fs.renameSync(stageDir, targetDir);
  }

  if (!oldMoved) {
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  // Confirm live installed folder self-tests pass.
  const liveUi = JSON.parse(
    execFileSync(path.join(targetDir, "dist", "windows", "flow-ui.exe"), ["--self-test"], {
      encoding: "utf8",
      timeout: 15_000,
      windowsHide: true,
    })
  );
  const liveMedia = JSON.parse(
    execFileSync(path.join(targetDir, "dist", "windows", "flow-media.exe"), ["--self-test"], {
      encoding: "utf8",
      timeout: 15_000,
      windowsHide: true,
    })
  );
  assert.equal(liveUi?.ok, true);
  assert.equal(liveMedia?.ok, true);

  console.log(`Installed Craft Flow ${version} (${expected.size} files) to: ${targetDir}`);
  if (hotSynced) {
    console.log(`Mode: in-place atomic hot-sync (${updatedFiles} file(s) updated; directory held open by running service).`);
    console.log("Restart the Craft Flow service in Antigravity to reload server.cjs into memory.");
  }
  if (oldMoved) console.log(`Previous installation backed up to: ${backupDir}`);
  console.log("flow-ui.exe --self-test:", JSON.stringify(liveUi));
  console.log("flow-media.exe --self-test:", JSON.stringify(liveMedia));
} catch (err) {
  if (!oldMoved) {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
  throw err;
}
