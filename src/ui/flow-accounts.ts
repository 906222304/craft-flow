import { t } from "./i18n";

// These are the currently visible Flow identities, not Craft Flow profile
// logins. Only use the server-issued, temporary accountId to make a choice.
type Escape = (value:string) => string;
export type FlowAccount = {email:string; credits?:number};
export type FlowChoice = FlowAccount & {
  accountId:string; current:boolean; available:boolean; remembered:boolean; title?:string;
};
export type FlowAccounts = {accounts:FlowChoice[]; incomplete?:boolean; forget?:FlowChoice; projects?:boolean; ambiguous?:boolean};

export function readFlowAccounts(data: FlowAccounts): FlowAccounts {
  if (!Array.isArray(data?.accounts) || data.accounts.some(row =>
    typeof row?.accountId !== "string" || !row.accountId || typeof row.email !== "string" || !row.email ||
    typeof row.current !== "boolean" || typeof row.available !== "boolean" || typeof row.remembered !== "boolean" ||
    (row.title !== undefined && typeof row.title !== "string")) ||
    data.accounts.filter(row=>row.current).length > 1 ||
    new Set(data.accounts.map(row => row.accountId)).size !== data.accounts.length) {
    throw new Error(t("无法核对账号列表，请刷新后重试。","Could not verify the accounts. Refresh the list and try again."));
  }
  return {accounts:data.accounts, incomplete:data.incomplete, projects:data.projects, ambiguous:data.ambiguous};
}

function balance(value?:number) {
  if (value === undefined || !Number.isSafeInteger(value) || value < 0)
    return t("未显示余额","Balance unavailable");
  return value.toLocaleString("en-US") + t(" 积分"," credits");
}

export function accountButton(disabled:string) {
  return `<button type="button" class="cf-chip" data-flow-accounts ${disabled}>${t("切换账号","Switch account")}</button>`;
}

export function accountHelp(issue?:string, browserHint=t) {
  switch (issue) {
    case "BACKGROUND":
      return browserHint("请把原项目窗口放在其他 Chrome 窗口前面，保持「所有媒体」标签页选中，再点「检查连接」。",
        "Bring the original project to the front in Chrome, keep All media selected, then choose Check connection.");
    case "MENU":
      return t("请收起 Flow 网页上的账号面板或设置菜单，再点「检查连接」。",
        "Close the account panel or settings menu in Flow, then choose Check connection.");
    case "PAGE": case "CONTROL":
      return t("请等原项目的「所有媒体」加载完成，再点「检查连接」。",
        "Wait for All media to load in the original project, then choose Check connection.");
    case "PERMISSION":
      return browserHint("请检查 Antigravity 访问 Chrome 的权限，再点「检查连接」。",
        "Check Antigravity’s permission to access Chrome, then choose Check connection.");
    default:
      return browserHint("请在 Chrome 核对 Flow 头像下的账号和原项目，收起账号面板，再点「检查连接」。",
        "Check the account under your Flow avatar and the original project in Chrome, close the account panel, then choose Check connection.");
  }
}

export function currentAccount(esc:Escape, account:FlowAccount | undefined, disabled:string, title?:string) {
  return `<div class="cf-flow-owner">
    <div>
      <b data-flow-account-current>${disabled ? t("正在核对账号…","Checking account…") : account?.email ? esc(account.email) : t("未核实账号","Account not verified")}</b>
      ${disabled ? "" : `<span data-flow-account-credits>${account?.email ? balance(account.credits) : t("请检查连接","Check connection")}</span>`}
      ${!disabled && account?.email && title ? `<span class="cf-flow-account-project">${t("项目 · ","Project · ")}${esc(title)}</span>` : ""}
    </div>
    ${accountButton(disabled)}
  </div>`;
}

export function accountMenu(esc:Escape, sheet:FlowAccounts, pending:string, browserHint=t) {
  const {accounts,incomplete,forget,projects,ambiguous} = sheet;
  if (forget) return `<div class="cf-flow-switch">
    <strong>${t("忘记此账号的项目？","Forget this account’s project?")}</strong>
    <b>${esc(forget.email)}</b>
    <p>${t("仅清除本机记住的项目，不会退出 Google 或删除官网作品。","Only the project saved on this device will be forgotten. You stay signed in to Google and your work stays in Flow.")}</p>
    <div class="cf-flow-row">
      <button type="button" class="cf-btn" data-flow-forget-cancel ${pending ? "disabled" : ""}>${t("保留","Keep")}</button>
      <button type="button" class="cf-btn cf-btn-ghost" data-flow-forget-confirm ${pending ? "disabled" : ""}>${pending ? t("正在忘记…","Removing…") : t("确认忘记","Confirm removal")}</button>
    </div>
  </div>`;
  const rows = accounts.map(row => {
    const id = esc(row.accountId);
    const action = row.current ? browserHint("当前","Current") : projects ? browserHint("连接","Connect") : row.available ? browserHint("切换","Switch") : browserHint("在 Chrome 打开","Open in Chrome");
    return `<div class="cf-flow-account-row">
      <button type="button" data-flow-account="${id}" aria-current="${row.current}" ${row.current || pending ? "disabled" : ""}>
        <span class="cf-flow-account-details">
          <b>${esc(row.email)}</b>
          ${row.available ? `<span data-flow-balance>${balance(row.credits)}</span>` : ""}
          ${row.title ? `<span class="cf-flow-account-project">${esc(row.title)}</span>` : ""}
        </span>
        <span class="cf-flow-account-choice">${action}</span>
      </button>
      ${!row.current && row.remembered ? `<button type="button" class="cf-chip" data-flow-forget-account="${id}" aria-label="${t("忘记","Forget")} ${esc(row.email)}" ${pending ? "disabled" : ""}>${t("忘记","Forget")}</button>` : ""}
    </div>`;
  }).join("");
  return `<div class="cf-flow-switch">
    <div class="cf-flow-row">
      <strong>${projects ? t("选择已打开的项目","Choose an open project") : t("切换账号","Switch account")}</strong>
      <button type="button" class="cf-chip" data-flow-accounts-refresh ${pending ? "disabled" : ""}>${t("刷新列表","Refresh list")}</button>
    </div>
    ${pending ? `<p role="status">${browserHint("正在核对 Chrome 中的 Flow 账号和积分…","Checking Flow accounts and credits in Chrome…")}</p>`
      : rows ? `<div class="cf-flow-account-list">${rows}</div>`
      : projects ? `<p>${browserHint("没有可直接选择的项目。请在 Chrome 窗口中选中项目的「所有媒体」，再刷新列表。","No project is available. Select All media in a Chrome window, then refresh the list.")}</p>`
      : `<p>${browserHint("还没有可切换的账号。请添加账号，或在 Chrome 中打开 Flow 项目再刷新。","No accounts to switch to yet. Add one, or open a Flow project in Chrome and refresh.")}</p>`}
    ${ambiguous ? `<p role="status">${t("同一账号的同名项目已隐藏。请把目标窗口放到最前面，返回后点「连接当前项目」。","Matching project names for the same account are hidden. Bring the intended window to the front, go back and choose Connect current project.")}</p>` : ""}
    ${incomplete ? `<p role="status">${browserHint("部分账号未能核实。请在对应 Chrome 窗口选中 Flow 项目标签页，再刷新列表。","Some accounts could not be verified. Select the Flow project tab in its Chrome window, then refresh the list.")}</p>` : ""}
    <div class="cf-flow-row">
      <button type="button" class="cf-btn cf-btn-ghost" data-flow-accounts-close>${t("返回创作","Back to creation")}</button>
      ${projects ? "" : `<button type="button" class="cf-btn cf-btn-primary" data-flow-add-account ${pending ? "disabled" : ""}>${t("添加账号","Add account")}</button>`}
    </div>
  </div>`;
}
