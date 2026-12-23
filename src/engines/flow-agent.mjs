// Agent-callable Google Flow membership-credit image generation engine (Windows UIA).
// Enforces strict maxCredits budget gating (default 0), supports 0-4 local reference
// images, model/aspect/resolution selection, zero-retry submission, and direct outputPath.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";
import { flowModels } from "./flow-controls.mjs";
import { canonicalProject } from "./flow-mac-start.mjs";
import { readImageDimensions } from "./png-inspect.mjs";

const execFileAsync = promisify(execFile);

function defaultMediaHelper() {
  return path.join(
    typeof __dirname === "string" ? __dirname : path.dirname(path.resolve(process.argv[1] || "dist/server.cjs")),
    "windows",
    "flow-media.exe"
  );
}

async function defaultConvertToPng(src, dst) {
  const helper = defaultMediaHelper();
  if (!fs.existsSync(helper)) return false;
  const { stdout } = await execFileAsync(helper, ["--to-png", src, dst], {
    windowsHide: true,
    timeout: 30_000,
    maxBuffer: 64 * 1024,
    encoding: "utf8",
  });
  const parsed = JSON.parse(stdout || "{}");
  return parsed?.ok === true;
}

function detectVerifiedImageSignature(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) {
    return { ext: "png", mimeType: "image/png" };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: "jpg", mimeType: "image/jpeg" };
  }
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
    return { ext: "webp", mimeType: "image/webp" };
  }
  return null;
}

const ALLOWED_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const MAX_REF_BYTES = 32 * 1024 * 1024;
const MAX_REFS = 4;

export function validateReferenceImages(refs = []) {
  if (!Array.isArray(refs)) throw new Error("referenceImages 必须是本地图片路径数组。");
  if (refs.length > MAX_REFS) throw new Error(`最多支持 ${MAX_REFS} 张参考图（收到 ${refs.length} 张）。`);
  return refs.map((raw, idx) => {
    if (typeof raw !== "string" || !raw.trim()) {
      throw new Error(`referenceImages[${idx}] 不能为空。`);
    }
    const resolved = path.resolve(raw.trim());
    const ext = path.extname(resolved).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      throw new Error(`参考图 ${path.basename(resolved)} 格式不支持（仅支持 PNG/JPEG/WebP）。`);
    }
    let st;
    try {
      st = fs.lstatSync(resolved);
    } catch {
      throw new Error(`找不到参考图：${resolved}`);
    }
    if (!st.isFile() || st.isSymbolicLink() || st.size <= 0 || st.size > MAX_REF_BYTES) {
      throw new Error(`参考图必须是 32 MiB 以内的本地普通文件：${resolved}`);
    }
    const head = Buffer.alloc(Math.min(64, st.size));
    const fd = fs.openSync(resolved, "r");
    try {
      fs.readSync(fd, head, 0, head.length, 0);
    } finally {
      fs.closeSync(fd);
    }
    if (!detectVerifiedImageSignature(head)) {
      throw new Error(`参考图文件头校验失败（不是有效 PNG/JPEG/WebP）：${resolved}`);
    }
    return resolved;
  });
}

export function evaluateBudgetGate({ credits, maxCredits = 0, dryRun = false }) {
  if (!Number.isSafeInteger(credits) || credits < 0) {
    return { action: "approval_required", reason: "unreadable_credits" };
  }
  if (dryRun) {
    return { action: "quoted", reason: "dry_run" };
  }
  const limit = Number.isSafeInteger(maxCredits) && maxCredits >= 0 ? maxCredits : 0;
  if (credits > limit) {
    return { action: "approval_required", reason: "exceeds_max_credits" };
  }
  return { action: "submit", reason: "within_budget" };
}

export function diffSingleNewImage(beforeItems, afterItems) {
  const counts = new Map();
  for (const it of beforeItems || []) {
    const key = `${it.mode}/${it.title}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const added = [];
  for (const it of afterItems || []) {
    const key = `${it.mode}/${it.title}`;
    const left = counts.get(key) || 0;
    if (left > 0) {
      counts.set(key, left - 1);
    } else {
      added.push(it);
    }
  }
  if (!added.length) return null;
  if (added.length !== 1 || added[0].mode !== "image" || !added[0].title) {
    throw Object.assign(new Error("检测到多个或非预期的媒体变更，请手动查看 Flow 项目，切勿重试。"), { code: "FLOW_ITEM" });
  }
  return added[0].title;
}

export function createFlowAgent({
  driver,
  bookmark,
  now = Date.now,
  sleep = wait,
  importLayer = null,
  acquireLock = null,
  convertToPng = process.platform === "win32" ? defaultConvertToPng : null,
} = {}) {
  let busy = false;

  async function resolveProjectRef({ projectUrl, signal }) {
    const wanted = projectUrl ? canonicalProject(projectUrl) : "";
    if (projectUrl && !wanted) {
      throw new Error("projectUrl 必须是合法的 https://flow.google.com/project/<uuid> 链接。");
    }
    const targetUrl = wanted || bookmark?.read?.() || "";
    const pickWindow = (list, allowMinimized) => {
      const usable = list.filter((w) => (allowMinimized || !w.minimized) && (w.isProject || w.inChat));
      return wanted
        ? usable.find((w) => canonicalProject(w.url.replace(/\/chat\/.*$/, "")) === wanted)
        : usable.find((w) => w.front) || usable[0];
    };
    const restoreIfMinimized = async (win) => {
      if (!win?.minimized) return win;
      await driver.run({ op: "show", target: { pid: win.pid, window: win.window } }, signal);
      for (let i = 0; i < 12; i++) {
        await sleep(350, undefined, { signal });
        const polled = await driver.run({ op: "listAll" }, signal);
        const refreshed = (polled?.windows || []).find((w) => w.pid === win.pid && w.window === win.window);
        if (refreshed && !refreshed.minimized) return refreshed;
      }
      return win;
    };

    const listRes = await driver.run({ op: "listAll" }, signal);
    const wins = Array.isArray(listRes?.windows) ? listRes.windows : [];
    let chosen = pickWindow(wins, false) || pickWindow(wins, true);

    if (!chosen && targetUrl) {
      await driver.open(false, targetUrl);
      for (let i = 0; i < 20; i++) {
        await sleep(500, undefined, { signal });
        const retry = await driver.run({ op: "listAll" }, signal);
        const list = Array.isArray(retry?.windows) ? retry.windows : [];
        chosen = pickWindow(list, false) || pickWindow(list, true);
        if (chosen) break;
      }
    }

    if (!chosen) {
      return {
        needsUserAction: true,
        reason: "no_open_project",
        message: "未检测到已登录且打开的 Google Flow 项目窗口。请在普通 Chrome 或 Edge 窗口中登录并打开目标项目，然后重试。",
      };
    }

    chosen = await restoreIfMinimized(chosen);

    if (chosen.inChat) {
      const switched = await driver.run({ op: "exitChat", target: { pid: chosen.pid, window: chosen.window } }, signal);
      chosen = switched.window;
    }

    await driver.run({ op: "show", target: { pid: chosen.pid, window: chosen.window } }, signal);
    await sleep(250, undefined, { signal });
    let connected;
    for (let i = 0; i < 12; i++) {
      try {
        connected = await driver.run({ op: "connect", target: { pid: chosen.pid, window: chosen.window } }, signal);
        break;
      } catch (err) {
        if (!["PAGE", "CONTROL", "CONNECT"].includes(err?.macCode) || i === 11) throw err;
        await sleep(750, undefined, { signal });
      }
    }
    return { needsUserAction: false, ref: connected.ref, items: connected.items || [], pending: connected.pending || 0 };
  }

  async function runAgentFlowImage(params = {}, signal) {
    if (process.platform !== "win32" || !driver) {
      return {
        status: "needs_user_action",
        reason: "unsupported_platform",
        message: "flow_generate_image 目前仅支持 Windows UI Automation 通道。请在侧栏 Craft Flow 面板手动操作。",
      };
    }
    if (busy) {
      throw new Error("当前已有 Google Flow 任务正在执行，请等待完成后再调用。");
    }
    const prompt = typeof params.prompt === "string" ? params.prompt.trim() : "";
    if (!prompt || prompt.length > 5000) {
      throw new Error("prompt 必须为 1–5000 个字符的非空文本。");
    }
    const model = params.model || "Nano Banana 3";
    if (!flowModels.image.includes(model)) {
      throw new Error(`不支持的图片模型：${model}（可选：${flowModels.image.join("、")}）。`);
    }
    const aspectRatio = params.aspectRatio ? String(params.aspectRatio).trim() : "";
    if (aspectRatio && !/^\d+:\d+$/.test(aspectRatio)) {
      throw new Error(`无效的 aspectRatio：${aspectRatio}（示例：1:1、16:9、3:4）。`);
    }
    const resolution = params.resolution ? String(params.resolution).trim().toUpperCase() : "2K";
    if (!["1K", "2K", "4K"].includes(resolution)) {
      throw new Error(`无效的 resolution：${resolution}（可选：1K、2K、4K）。`);
    }
    const maxCredits = params.maxCredits === undefined ? 0 : Number(params.maxCredits);
    if (!Number.isSafeInteger(maxCredits) || maxCredits < 0) {
      throw new Error("maxCredits 必须为大于等于 0 的整数。");
    }
    const dryRun = Boolean(params.dryRun);
    const timeoutSec = Math.min(600, Math.max(30, Number(params.timeoutSec) || 300));
    const refs = validateReferenceImages(params.referenceImages || []);
    const outputPath = params.outputPath ? path.resolve(params.outputPath) : "";

    let releaseLock = null;
    if (acquireLock) {
      try {
        releaseLock = acquireLock();
      } catch {
        throw Object.assign(new Error("当前已有 Google Flow 任务正在执行，请等待完成后再调用。"), { macCode: "BUSY" });
      }
    }
    busy = true;
    let tempDir = null;
    try {
      const bound = await resolveProjectRef({ projectUrl: params.projectUrl, signal });
      if (bound.needsUserAction) {
        return { status: "needs_user_action", reason: bound.reason, message: bound.message };
      }
      if (bound.pending > 0) {
        return {
          status: "needs_user_action",
          reason: "project_busy",
          message: "当前 Google Flow 项目已有正在生成的任务，请等待其完成后再调用。",
          projectUrl: canonicalProject(bound.ref.url),
        };
      }

      const acctRes = await driver.run({ op: "account", ref: bound.ref }, signal);
      const account = acctRes.account || {};
      if (!account.email) {
        return {
          status: "needs_user_action",
          reason: "unverified_account",
          message: "未能核实当前 Google Flow 账号邮箱，请检查登录状态后重试。",
        };
      }
      const ref = acctRes.ref || bound.ref;
      const projectCanonical = canonicalProject(ref.url);

      // Step 1: Switch to /image mode & quote exact model / aspectRatio / resolution / x1.
      const quoted = await driver.run(
        {
          op: "quote",
          ref,
          expectedEmail: account.email,
          mode: "image",
          model,
          aspectRatio: aspectRatio || undefined,
          resolution,
        },
        signal
      );

      const gate = evaluateBudgetGate({ credits: quoted.credits, maxCredits, dryRun });
      if (gate.action === "quoted") {
        return {
          status: "quoted",
          account,
          projectUrl: projectCanonical,
          model,
          aspectRatio: aspectRatio || undefined,
          resolution,
          credits: quoted.credits,
          details: quoted.details,
          referenceCount: refs.length,
          maxCredits,
        };
      }
      if (gate.action === "approval_required") {
        return {
          status: "approval_required",
          reason: gate.reason,
          account,
          projectUrl: projectCanonical,
          model,
          aspectRatio: aspectRatio || undefined,
          resolution,
          credits: quoted.credits,
          maxCredits,
          details: quoted.details,
          referenceCount: refs.length,
          message:
            gate.reason === "exceeds_max_credits"
              ? `当前报价 ${quoted.credits} 积分超过授权上限 maxCredits=${maxCredits}，已硬停未提交。如需继续请显式传入 maxCredits >= ${quoted.credits}。`
              : "未能读取到明确的积分报价，已硬停未提交。",
        };
      }

      // Steps 2 & 3: Upload 0..4 refs (after budget gate!), wait until gallery pending===0,
      // then submit EXACTLY ONCE. On pre-submit failure after uploading refs, clear our own
      // newly attached refs so the next call doesn't hit DRAFT.
      let beforeItems = acctRes.items || bound.items || [];
      let submitted;
      let uploadedAnyRef = false;
      let submittedOnce = false;
      try {
        for (const filePath of refs) {
          await driver.run({ op: "uploadRef", ref, filePath }, signal);
          uploadedAnyRef = true;
        }

        if (refs.length > 0) {
          await sleep(1000, undefined, { signal });
          let prevKey = null;
          let settled = false;
          let lastPending = 0;
          for (let i = 0; i < 30; i++) {
            const st = await driver.run({ op: "status", ref }, signal);
            const items = Array.isArray(st?.items) ? st.items : beforeItems;
            const key = JSON.stringify(items);
            beforeItems = items;
            lastPending = Number(st?.pending) || 0;
            if (lastPending === 0 && key === prevKey) {
              settled = true;
              break;
            }
            prevKey = key;
            await sleep(750, undefined, { signal });
          }
          if (!settled && lastPending > 0) {
            throw Object.assign(new Error("参考图仍在 Flow 图库上传处理中（超过 25s 未完成），已中止且未提交。"), { macCode: "BUSY" });
          }
        }

        // Step 3: Submit EXACTLY ONCE (never retry on error/UNCERTAIN).
        const expectedQuote = {
          credits: quoted.credits,
          details: quoted.details,
          settings: quoted.settings,
          ...(quoted.direct ? { direct: quoted.direct } : {}),
        };
        submitted = await driver.run(
          {
            op: "submit",
            ref,
            expectedEmail: account.email,
            mode: "image",
            model,
            aspectRatio: aspectRatio || undefined,
            resolution,
            prompt,
            expected: expectedQuote,
            expires: now() + 90_000,
            before: beforeItems,
            ...(refs.length > 0 ? { allowRefs: true } : {}),
          },
          signal
        );
        submittedOnce = true;
      } catch (preErr) {
        if (uploadedAnyRef && !submittedOnce && preErr?.macCode !== "UNCERTAIN") {
          try {
            await driver.run({ op: "clearComposer", ref }, signal);
          } catch {}
        }
        throw preErr;
      }
      const baselineItems = submitted.items || beforeItems;

      // Step 4: Poll until the unique new image tile stabilizes.
      const deadline = now() + timeoutSec * 1000;
      let candidate = null;
      let confirmedTitle = "";
      let siteNoticeCount = 0;
      while (now() < deadline) {
        await sleep(3000, undefined, { signal });
        const status = await driver.run({ op: "wait", ref, prompt, onlyPending: true }, signal);
        if (status.pending > 1) {
          throw new Error("检测到多个并发生成任务，请手动检查 Flow 项目，切勿重试。");
        }
        if (status.pending === 1) {
          candidate = null;
          siteNoticeCount = 0;
          continue;
        }
        const nextTitle = diffSingleNewImage(baselineItems, status.items);
        if (!nextTitle) {
          candidate = null;
          if (status.siteNotice) {
            siteNoticeCount += 1;
            if (siteNoticeCount >= 2) {
              return {
                status: "site_error",
                projectUrl: projectCanonical,
                credits: quoted.credits,
                model,
                message: "Google Flow 页面提示「出了点问题，请重试。」（未自动重试），请检查原 Flow 项目页面后决定是否手动重试。",
              };
            }
          } else {
            siteNoticeCount = 0;
          }
          continue;
        }
        siteNoticeCount = 0;
        if (candidate === nextTitle) {
          confirmedTitle = nextTitle;
          break;
        }
        candidate = nextTitle;
      }
      if (!confirmedTitle) {
        return {
          status: "timeout",
          projectUrl: projectCanonical,
          credits: quoted.credits,
          model,
          message: `已提交 1 次生成，但在 ${timeoutSec}s 内未确认到唯一的新图片。请勿重复提交，稍后到原 Flow 项目查收。`,
        };
      }

      // Step 5: Trigger Download (Original size / 2K), handling both Chrome Save As dialog
      // and direct Downloads folder watching (configured dir + system Downloads).
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-agent-flow-"));
      const tempFile = path.join(tempDir, "downloaded.png");
      let sourceFile = tempFile;
      let watcher = null;
      const titleHadDuplicate = baselineItems.some((it) => it.mode === "image" && it.title === confirmedTitle);
      try {
        watcher = await driver.watch(confirmedTitle, tempFile, {
          mode: "image",
          tile: true,
          signal,
          timeout: 60_000,
          maxBytes: MAX_REF_BYTES,
        });
        const dlRes = await driver.run(
          {
            op: "download",
            ref,
            title: confirmedTitle,
            mode: "image",
            prefer2k: resolution === "2K",
            saveDir: tempDir,
            ...(titleHadDuplicate ? { allowNewest: true } : {}),
          },
          signal
        );
        if (dlRes?.savedPath) {
          try {
            watcher?.cancel?.();
          } catch {}
          sourceFile = dlRes.savedPath;
          const dlDeadline = now() + 30_000;
          let prevSig = null;
          let ready = false;
          while (now() < dlDeadline) {
            signal?.throwIfAborted();
            try {
              const st = fs.statSync(sourceFile);
              if (st.isFile() && st.size > 0) {
                const curSig = `${st.size}:${st.mtimeMs}`;
                if (curSig === prevSig) {
                  ready = true;
                  break;
                }
                prevSig = curSig;
                await sleep(450, undefined, { signal });
                continue;
              }
            } catch {}
            prevSig = null;
            await sleep(350, undefined, { signal });
          }
          if (!ready) {
            throw new Error(`另存为文件未在 30s 内完成写入：${sourceFile}`);
          }
        } else {
          await watcher.result;
        }
      } catch (dlErr) {
        try {
          watcher?.cancel?.();
        } catch {}
        return {
          status: "downloaded_failed",
          projectUrl: projectCanonical,
          title: confirmedTitle,
          credits: quoted.credits,
          model,
          message: `作品「${confirmedTitle}」已生成成功，但自动下载取回失败（${dlErr?.message || dlErr}）。请勿重复生成，直接从原 Flow 项目手动下载原图。`,
        };
      }

      const buf = fs.readFileSync(sourceFile);
      let sig = detectVerifiedImageSignature(buf);
      if (!sig) {
        throw new Error("下载的文件不是有效的 PNG/JPEG/WebP 图片。");
      }
      let finalPath = outputPath;
      let convertedFrom = null;
      let extensionMismatch = false;
      if (finalPath) {
        fs.mkdirSync(path.dirname(finalPath), { recursive: true });
        if (path.extname(finalPath).toLowerCase() === ".png" && sig.ext !== "png" && convertToPng) {
          let ok = false;
          try {
            ok = await convertToPng(sourceFile, finalPath);
          } catch {}
          if (ok && fs.existsSync(finalPath)) {
            const outBuf = fs.readFileSync(finalPath);
            const outSig = detectVerifiedImageSignature(outBuf);
            if (outSig?.ext === "png") {
              convertedFrom = sig.mimeType;
              sig = outSig;
            } else {
              fs.copyFileSync(sourceFile, finalPath);
              extensionMismatch = true;
            }
          } else {
            fs.copyFileSync(sourceFile, finalPath);
            extensionMismatch = true;
          }
        } else {
          fs.copyFileSync(sourceFile, finalPath);
          if (path.extname(finalPath).toLowerCase() === ".png" && sig.ext !== "png") {
            extensionMismatch = true;
          }
        }
      } else {
        finalPath = path.join(os.tmpdir(), `flow-${Date.now()}.${sig.ext}`);
        fs.copyFileSync(sourceFile, finalPath);
      }
      const finalSize = fs.statSync(finalPath).size;
      const dims = readImageDimensions(finalPath);

      let imported = null;
      if (params.importToProject && importLayer) {
        imported = await importLayer({
          projectId: params.projectId,
          name: confirmedTitle,
          imagePath: finalPath,
        });
      }

      return {
        status: "completed",
        outputPath: finalPath,
        title: confirmedTitle,
        mimeType: sig.mimeType,
        ...(convertedFrom ? { convertedFrom } : {}),
        ...(extensionMismatch ? { extensionMismatch: true } : {}),
        width: dims?.width || null,
        height: dims?.height || null,
        bytes: finalSize,
        credits: quoted.credits,
        model,
        aspectRatio: aspectRatio || undefined,
        resolution,
        details: quoted.details,
        projectUrl: projectCanonical,
        referenceCount: refs.length,
        ...(imported ? { importedProjectId: imported.projectId, importedLayerId: imported.layerId } : {}),
      };
    } finally {
      busy = false;
      try {
        releaseLock?.();
      } catch {}
      if (tempDir) {
        try {
          fs.rmSync(tempDir, { recursive: true, force: true });
        } catch {}
      }
    }
  }

  return { runAgentFlowImage, busy: () => busy };
}
