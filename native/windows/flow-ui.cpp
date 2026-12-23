// A short-lived UI Automation client for Craft Flow. One transaction is
// carried over private child stdio. No hotkeys, clipboard, browser debugger,
// network listener, password input, or arbitrary executable/URL dispatch.
#define UNICODE
#define _UNICODE
#define NOMINMAX
#include <windows.h>
#include <initguid.h>
#include <uiautomation.h>
#include <shlobj.h>
#include <shobjidl.h>
#include <knownfolders.h>
#include <algorithm>
#include <cstdint>
#include <cstdio>
#include <map>
#include <string>
#include <utility>
#include <vector>

namespace {
using std::string;
using std::wstring;
using std::vector;
using std::to_string;
using Element = IUIAutomationElement;
struct Failure { const char *code; };
[[noreturn]] void fail(const char *code = "PAGE") { throw Failure{code}; }
void require(bool ok, const char *code = "PAGE") { if (!ok) fail(code); }
void check(HRESULT hr, const char *code = "PAGE") {
  if (hr == E_ACCESSDENIED) fail("PERMISSION");
  if (FAILED(hr)) fail(code);
}

// Keep apartment lifetime outside all interface references.
struct Apartment {
  explicit Apartment(DWORD model = COINIT_MULTITHREADED) { check(CoInitializeEx(nullptr, model)); }
  ~Apartment() { CoUninitialize(); }
};
template<class T> struct Com {
  T *p = nullptr;
  Com() = default;
  Com(const Com &o) : p(o.p) { if (p) p->AddRef(); }
  Com(Com &&o) noexcept : p(std::exchange(o.p, nullptr)) {}
  Com &operator=(Com o) noexcept { std::swap(p, o.p); return *this; }
  ~Com() { if (p) p->Release(); }
  T *operator->() const { require(p != nullptr); return p; }
  explicit operator bool() const { return p != nullptr; }
  void **out() { require(!p); return reinterpret_cast<void **>(&p); }
};
struct Variant {
  VARIANT v{};
  Variant() = default;
  Variant(const Variant &) = delete;
  ~Variant() { VariantClear(&v); }
};
struct Bstr {
  BSTR p = nullptr;
  ~Bstr() { SysFreeString(p); }
  wstring str() const { return p ? wstring(p, SysStringLen(p)) : wstring(); }
};
struct Handle {
  HANDLE h;
  ~Handle() { if (h) CloseHandle(h); }
};

string utf8(const wstring &v) {
  if (v.empty()) return {};
  require(v.size() <= 65536);
  int size = WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, v.data(), int(v.size()), nullptr, 0, nullptr, nullptr);
  require(size > 0);
  string out(size_t(size), '\0');
  require(WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, v.data(), int(v.size()), out.data(), size, nullptr, nullptr) == size);
  return out;
}
wstring decode(const string &hex) {
  require(hex.size() % 2 == 0 && hex.size() <= 48000, "INPUT");
  if (hex.empty()) return {};
  auto digit = [](char c) -> int {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    fail("INPUT");
  };
  string raw;
  for (size_t i = 0; i < hex.size(); i += 2) {
    const int c = digit(hex[i]) * 16 + digit(hex[i+1]);
    require(c != 0, "INPUT");
    raw.push_back(char(c));
  }
  int size = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, raw.data(), int(raw.size()), nullptr, 0);
  require(size > 0 && size <= 6000, "INPUT");
  wstring out(size_t(size), 0);
  require(MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, raw.data(), int(raw.size()), out.data(), size) == size, "INPUT");
  return out;
}
string quote(const wstring &v) {
  static const char hex[] = "0123456789abcdef";
  string out = "\"";
  for (char byte : utf8(v)) {
    const unsigned char c = static_cast<unsigned char>(byte);
    if (c == '"' || c == '\\') out += '\\';
    if (c < 32) { out += "\\u00"; out += hex[c >> 4]; out += hex[c & 15]; }
    else out.push_back(char(c));
  }
  return out + "\"";
}
const char *boolean(bool value) { return value ? "true" : "false"; }

wstring folder(REFKNOWNFOLDERID id) {
  PWSTR raw = nullptr;
  const HRESULT hr = SHGetKnownFolderPath(id, KF_FLAG_DONT_VERIFY, nullptr, &raw);
  const wstring path = SUCCEEDED(hr) && raw ? raw : L"";
  CoTaskMemFree(raw);
  return path;
}
// Standalone STA dialog. No path is accepted from the app or the web page.
string chooseDownloads() {
  Com<IFileOpenDialog> dialog;
  check(CoCreateInstance(CLSID_FileOpenDialog, nullptr, CLSCTX_INPROC_SERVER, IID_IFileOpenDialog, dialog.out()));
  DWORD options = 0;
  check(dialog->GetOptions(&options));
  check(dialog->SetOptions(options | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST |
                           FOS_NOCHANGEDIR | FOS_DONTADDTORECENT));
  check(dialog->SetTitle(L"Craft Flow - Choose browser download folder / 选择浏览器下载文件夹"));
  const HRESULT shown = dialog->Show(nullptr);
  if (shown == HRESULT_FROM_WIN32(ERROR_CANCELLED)) return "{\"cancelled\":true}";
  check(shown);
  Com<IShellItem> item;
  check(dialog->GetResult(&item.p));
  PWSTR raw = nullptr;
  check(item->GetDisplayName(SIGDN_FILESYSPATH, &raw));
  const wstring path = raw ? raw : L"";
  CoTaskMemFree(raw);
  require(path.size() > 3 && path[1] == L':' && path[2] == L'\\');
  const auto drive = GetDriveTypeW(path.substr(0,3).c_str());
  require(drive == DRIVE_FIXED || drive == DRIVE_REMOVABLE);
  return "{\"directory\":" + quote(path) + "}";
}
struct Browser {
  wstring exe;
  bool edge;
  string name() const { return edge ? "edge" : "chrome"; }
};
vector<Browser> installations() {
  vector<Browser> paths;
  // Keep Chrome first if neither browser has a visible ordinary window.
  for (bool edge : {false,true}) {
    for (auto id : {&FOLDERID_ProgramFiles, &FOLDERID_ProgramFilesX86, &FOLDERID_LocalAppData}) {
      auto path = folder(*id);
      if (path.empty()) continue;
      bool valid = true;
      for (const auto part : {edge ? L"\\Microsoft" : L"\\Google", edge ? L"\\Edge" : L"\\Chrome", L"\\Application"}) {
        path += part;
        const DWORD flags = GetFileAttributesW(path.c_str());
        if (flags == INVALID_FILE_ATTRIBUTES || !(flags & FILE_ATTRIBUTE_DIRECTORY) || (flags & FILE_ATTRIBUTE_REPARSE_POINT)) {
          valid = false;
          break;
        }
      }
      if (!valid) continue;
      path += edge ? L"\\msedge.exe" : L"\\chrome.exe";
      const DWORD flags = GetFileAttributesW(path.c_str());
      if (flags != INVALID_FILE_ATTRIBUTES && !(flags & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT)))
        paths.push_back({path,edge});
    }
  }
  return paths;
}
const Browser *matchBrowser(const vector<Browser> &browsers, const wchar_t *executable) {
  for (const auto &browser : browsers)
    if (_wcsicmp(executable,browser.exe.c_str()) == 0) return &browser;
  return nullptr;
}

enum class Route { Other, Home, Project, ProjectChat, Music };
bool isUuid(const wstring &s, size_t pos) {
  if (s.size() < pos + 36) return false;
  for (size_t i = 0; i < 36; i++) {
    wchar_t c = s[pos + i];
    bool dash = (i == 8 || i == 13 || i == 18 || i == 23);
    if (dash ? c != L'-' : !((c >= L'0' && c <= L'9') || (c >= L'a' && c <= L'f'))) return false;
  }
  return true;
}
Route route(const wstring &url) {
  const wstring music = L"https://www.flowmusic.app/session/";
  const bool session = url.compare(0, music.size(), music) == 0;
  const wstring host = session ? music : L"https://flow.google.com/";
  if (url.compare(0, host.size(), host) != 0) return Route::Other;
  size_t pos = host.size();
  if (!session && url.compare(pos, 2, L"u/") == 0) {
    pos += 2;
    const auto end = url.find(L'/', pos);
    if (end == wstring::npos || end == pos || end - pos > 2 ||
        (end - pos > 1 && url[pos] == L'0') || url.find_first_not_of(L"0123456789", pos) != end) return Route::Other;
    pos = end + 1;
  }
  if (!session) {
    if (pos == url.size()) return Route::Home;
    if (url.compare(pos, 8, L"project/") != 0) return Route::Other;
    pos += 8;
  }
  if (!isUuid(url, pos)) return Route::Other;
  size_t end = pos + 36;
  if (end < url.size() && url[end] == L'/') ++end;
  if (!session && url.compare(end, 5, L"chat/") == 0) {
    const size_t chat = end + 5;
    if (url.compare(chat, wstring::npos, L"new") == 0 || url.compare(chat, wstring::npos, L"new/") == 0)
      return Route::ProjectChat;
    if (isUuid(url, chat)) {
      size_t chatEnd = chat + 36;
      if (chatEnd < url.size() && url[chatEnd] == L'/') ++chatEnd;
      if (chatEnd == url.size()) return Route::ProjectChat;
    }
    return Route::Other;
  }
  if (session && url.size() == end + 7 && url.compare(end, 7, L"?t=true") == 0) end += 7;
  if (url.size() != end) return Route::Other;
  return session ? Route::Music : Route::Project;
}

struct Window {
  HWND hwnd;
  DWORD pid;
  const Browser *browser = nullptr;
  string id() const { return to_string(reinterpret_cast<uintptr_t>(hwnd)); }
  string fields() const { return "\"browser\":\"" + browser->name() + "\",\"pid\":" + to_string(pid) + ",\"window\":\"" + id() + "\""; }
};
struct Desktop {
  const vector<Browser> browsers = installations();

  const Browser *browserWindow(HWND hwnd, DWORD *pid) const {
    wchar_t klass[64]{};
    if (!IsWindowVisible(hwnd) || GetWindow(hwnd, GW_OWNER) || !GetClassNameW(hwnd, klass, 64) ||
        wcscmp(klass, L"Chrome_WidgetWin_1") != 0 || !GetWindowThreadProcessId(hwnd, pid)) return nullptr;
    Handle process{OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, *pid)};
    if (!process.h) return nullptr;
    wchar_t executable[4096]{};
    DWORD len = 4096;
    if (!QueryFullProcessImageNameW(process.h, 0, executable, &len)) return nullptr;
    return matchBrowser(browsers, executable);
  }
  vector<Window> list() const {
    struct State {
      const Desktop *desktop;
      vector<Window> found;
    } state{this, {}};
    BOOL ok = EnumWindows([](HWND win, LPARAM context) -> BOOL {
      auto &s = *reinterpret_cast<State *>(context);
      DWORD pid = 0;
      try {
        if (const auto *browser = s.desktop->browserWindow(win, &pid)) s.found.push_back({win,pid,browser});
        return s.found.size() <= 128;
      } catch (...) { return FALSE; }
    }, reinterpret_cast<LPARAM>(&state));
    require(ok, "WINDOW");
    return std::move(state.found);
  }
  Window match(const wstring &pid, const wstring &id) const {
    for (Window w : list()) {
      if (to_string(w.pid) == utf8(pid) && w.id() == utf8(id)) return w;
    }
    return {nullptr, 0};
  }
  static wstring title(Window w) {
    wchar_t caption[1024]{};
    const auto len = GetWindowTextW(w.hwnd, caption, 1024);
    return len > 0 ? wstring(caption, size_t(len)) : L"";
  }
  static bool ordinary(const wstring &caption) {
    return !caption.empty() && caption.find(L"InPrivate") == wstring::npos && caption.find(L"Incognito") == wstring::npos &&
      caption.find(L"无痕") == wstring::npos && caption.find(L"無痕") == wstring::npos;
  }
  static bool possibleFlow(Window w) {
    const auto s = title(w);
    return ordinary(s) && (s.find(L"Flow") != wstring::npos || s.find(L"flow.google.com") != wstring::npos);
  }
  const Browser &preferred(const vector<Window> &before) const {
    require(!browsers.empty(), "WINDOW");
    if (!before.empty() && !IsIconic(before.front().hwnd) && ordinary(title(before.front()))) return *before.front().browser;
    return browsers.front();
  }
  string open(const wstring &url, bool music=false) const {
    require(music ? url == L"https://www.flowmusic.app/session" : (url == L"https://flow.google.com/" || route(url) == Route::Project), "WINDOW");
    auto before = list();
    const auto &chosen = preferred(before);
    const auto &exe = chosen.exe;
    wstring cmd = L"\"" + exe + L"\" --new-window \"" + url + L"\"";
    STARTUPINFOW startup{};
    startup.cb = sizeof(startup);
    PROCESS_INFORMATION info{};
    require(CreateProcessW(exe.c_str(), cmd.data(), nullptr, nullptr, FALSE, 0, nullptr, nullptr, &startup, &info), "WINDOW");
    CloseHandle(info.hThread);
    CloseHandle(info.hProcess);
    if (music) return "{\"opened\":true}";
    HWND seen = nullptr;
    for (int i = 0; i < 60; ++i) {
      Sleep(120);
      auto after = list();
      vector<Window> added;
      for (Window w : after) {
        if (std::none_of(before.begin(), before.end(), [w](Window old){return old.hwnd == w.hwnd && old.pid == w.pid;})) added.push_back(w);
      }
      require(added.size() <= 1, "WINDOW");
      if (added.size() == 1 && added.front().browser->edge == chosen.edge && after.front().hwnd == added.front().hwnd && ordinary(title(added.front()))) {
        if (seen == added.front().hwnd) return "{\"target\":{" + added.front().fields() + ",\"opened\":true}}";
        seen = added.front().hwnd;
      } else seen = nullptr;
    }
    fail("WINDOW");
  }
};

// The browser's top-level UIA Document exposes its URL through the Value pattern.
// Do not use page text, a URL bar, a hyperlink, or an embedded frame as origin.
string runtimeId(SAFEARRAY *array) {
  require(array && SafeArrayGetDim(array) == 1 && SafeArrayGetElemsize(array) == sizeof(LONG));
  LONG lo=0, hi=0;
  check(SafeArrayGetLBound(array, 1, &lo));
  check(SafeArrayGetUBound(array, 1, &hi));
  require(lo == 0 && hi > 0 && hi < 64);
  string out;
  for (LONG i=lo; i<=hi; ++i) {
    LONG part=0;
    check(SafeArrayGetElement(array, &i, &part));
    if (i != lo) out += '.';
    out += to_string(part);
  }
  return out;
}
string currentId(Element *el) {
  Variant id;
  id.v.vt = VT_ARRAY | VT_I4;
  check(el->GetRuntimeId(&id.v.parray), "CHANGED");
  return runtimeId(id.v.parray);
}
string cachedId(Element *el) {
  Variant id;
  if (FAILED(el->GetCachedPropertyValue(UIA_RuntimeIdPropertyId, &id.v)) ||
      id.v.vt != (VT_ARRAY | VT_I4)) return currentId(el);
  return runtimeId(id.v.parray);
}
int cachedNumber(Element *el, PROPERTYID id) {
  Variant value;
  if (FAILED(el->GetCachedPropertyValueEx(id, TRUE, &value.v))) return -1;
  if (value.v.vt == VT_I4) return value.v.lVal;
  if (value.v.vt == VT_BOOL) return value.v.boolVal != VARIANT_FALSE;
  return -1;
}
bool internalBrowserUrl(const wstring &url) {
  for (auto prefix : {L"chrome://", L"chrome-untrusted://", L"edge://", L"edge-untrusted://"}) {
    if (_wcsnicmp(url.c_str(), prefix, wcslen(prefix)) == 0) return true;
  }
  return false;
}
bool chromeInternalDocument(Element *doc) {
  for (auto id : {UIA_ValueValuePropertyId, UIA_LegacyIAccessibleValuePropertyId}) {
    Variant prop;
    if (FAILED(doc->GetCurrentPropertyValueEx(id, TRUE, &prop.v)) ||
        prop.v.vt != VT_BSTR || !prop.v.bstrVal || !SysStringLen(prop.v.bstrVal)) continue;
    wstring url(prop.v.bstrVal, SysStringLen(prop.v.bstrVal));
    // Chrome exposes built-in browser chrome WebUI frames (e.g. chrome://newtab-footer/)
    // as live UIA Documents alongside the active web page. Skip only those internal
    // documents so real split-view or duplicate web documents still fail MULTIPLE.
    return internalBrowserUrl(url);
  }
  return false;
}
wstring currentUrl(Element *doc) {
  for (auto id : {UIA_ValueValuePropertyId, UIA_LegacyIAccessibleValuePropertyId}) {
    Variant prop;
    if (FAILED(doc->GetCurrentPropertyValueEx(id, TRUE, &prop.v)) ||
        prop.v.vt != VT_BSTR || !prop.v.bstrVal || !SysStringLen(prop.v.bstrVal)) continue;
    wstring url(prop.v.bstrVal, SysStringLen(prop.v.bstrVal));
    // Login redirects can append home-page query parameters. They are
    // neither transmitted nor used to select a project.
    const auto suffix = url.find(L'?');
    if (suffix != wstring::npos && route(url.substr(0,suffix)) == Route::Home) url.resize(suffix);
    require(route(url) != Route::Other, "CHANGED");
    return url;
  }
  fail("PAGE");
}
struct Document {
  Window window;
  Com<Element> element;
  string id;
  wstring url;
  bool same(const Document &other) const {
    return window.hwnd == other.window.hwnd && window.pid == other.window.pid && id == other.id && url == other.url;
  }
};
// Chrome MultiContentsView can have several hidden Document placeholders.
// Only an explicit false is safe to skip. Missing UIA data is ambiguous.
enum class DocumentKind { placeholder, web, unknown, multiple };
constexpr DocumentKind documentKind(int control, bool alreadyFound) {
  if (control == 0) return DocumentKind::placeholder;
  if (control != 1) return DocumentKind::unknown;
  return alreadyFound ? DocumentKind::multiple : DocumentKind::web;
}
static_assert(documentKind(0, false) == DocumentKind::placeholder);
static_assert(documentKind(0, true) == DocumentKind::placeholder);
static_assert(documentKind(1, false) == DocumentKind::web);
static_assert(documentKind(1, true) == DocumentKind::multiple);
static_assert(documentKind(-1, false) == DocumentKind::unknown);

struct Automation {
  Com<IUIAutomation> api;
  Com<IUIAutomationCondition> all;
  Com<IUIAutomationCacheRequest> shell, web;
  Automation() {
    check(CoCreateInstance(CLSID_CUIAutomation8, nullptr, CLSCTX_INPROC_SERVER, IID_IUIAutomation, api.out()));
    check(api->get_RawViewCondition(&all.p));
    for (auto *request : {&shell, &web}) {
      check(api->CreateCacheRequest(&request->p));
      check((*request)->put_TreeFilter(all.p));
      check((*request)->put_TreeScope(TreeScope_Element));
      check((*request)->AddProperty(UIA_ControlTypePropertyId));
    }
    check(shell->AddProperty(UIA_IsControlElementPropertyId));
    // Do not cache Value or Text patterns across the tree. Read only
    // the specifically named non-password creation field, after validation.
    web->AddProperty(UIA_RuntimeIdPropertyId); // Some providers already cache this by default.
    for (int id : {UIA_AriaRolePropertyId, UIA_NamePropertyId,
         UIA_IsPasswordPropertyId, UIA_IsEnabledPropertyId, UIA_ToggleToggleStatePropertyId,
         UIA_SelectionItemIsSelectedPropertyId, UIA_ExpandCollapseExpandCollapseStatePropertyId}) check(web->AddProperty(id));
    // HeadingLevel is available since Windows 10 1809. AriaRole can
    // identify headings independently on providers without that property.
    web->AddProperty(UIA_HeadingLevelPropertyId);
  }
  template<class F> void children(Element *parent, bool inside, int &budget, F visit) const {
    Com<IUIAutomationElementArray> entries;
    check(parent->FindAllBuildCache(TreeScope_Children, all.p, inside ? web.p : shell.p, &entries.p));
    int count = 0;
    check(entries->get_Length(&count));
    require(count >= 0 && count <= budget);
    budget -= count;
    for (int i=0; i<count; ++i) {
      Com<Element> child;
      check(entries->GetElement(i, &child.p));
      int type=0;
      check(child->get_CachedControlType(&type));
      visit(child, type);
    }
  }
  // Outside the document only inspect control type and IsControlElement.
  // Do not descend into Chrome's tab/toolbar or form UI.
  void documents(Element *root, int depth, int &budget, Com<Element> &selected) const {
    require(depth < 28);
    children(root, false, budget, [&](const Com<Element> &e, int type) {
      switch (type) {
        case UIA_DocumentControlTypeId: {
          const int control = cachedNumber(e.p, UIA_IsControlElementPropertyId);
          if (control == 0) break;
          if (control == 1 && chromeInternalDocument(e.p)) break;
          const auto kind = documentKind(control, selected.p != nullptr);
          require(kind != DocumentKind::unknown, "PAGE");
          require(kind != DocumentKind::multiple, "MULTIPLE");
          selected = e;
          break;
        }
        case UIA_GroupControlTypeId: case UIA_CustomControlTypeId:
        case UIA_PaneControlTypeId: case UIA_WindowControlTypeId:
          documents(e.p, depth + 1, budget, selected);
          break;
      }
    });
  }
  Document document(Window window) const {
    require(window.hwnd && Desktop::possibleFlow(window), "CHANGED");
    Com<Element> root, doc;
    check(api->ElementFromHandle(window.hwnd, &root.p), "WINDOW");
    int remaining = 500;
    documents(root.p, 0, remaining, doc);
    require(doc.p != nullptr, "PAGE");
    return {window, doc, currentId(doc.p), currentUrl(doc.p)};
  }
};

const char *controlName(int type) {
  switch (type) {
    case UIA_ButtonControlTypeId: return "Button";
    case UIA_SplitButtonControlTypeId: return "Button";
    case UIA_ComboBoxControlTypeId: return "ComboBox";
    case UIA_CheckBoxControlTypeId: return "CheckBox";
    case UIA_DocumentControlTypeId: return "Document";
    case UIA_ImageControlTypeId: return "Image";
    case UIA_EditControlTypeId: return "Edit";
    case UIA_GroupControlTypeId: return "Group";
    case UIA_HyperlinkControlTypeId: return "Hyperlink";
    case UIA_TextControlTypeId: return "Text";
    case UIA_ListItemControlTypeId: return "ListItem";
    case UIA_ListControlTypeId: return "List";
    case UIA_MenuControlTypeId: return "Menu";
    case UIA_MenuItemControlTypeId: return "MenuItem";
    case UIA_RadioButtonControlTypeId: return "RadioButton";
    case UIA_PaneControlTypeId: return "Pane";
    case UIA_TabItemControlTypeId: return "TabItem";
    case UIA_WindowControlTypeId: return "Window";
    case UIA_ProgressBarControlTypeId: return "ProgressBar";
    default: return "Custom";
  }
}
bool equalAny(const wstring &s, std::initializer_list<const wchar_t*> choices);
// Chrome may expose an otherwise empty contenteditable with a trailing line break.
bool ownSlash(const wstring &value) {
  return !value.empty() && value[0] == L'/' && value.find_first_not_of(L"\r\n\u200b\ufeff", 1) == wstring::npos;
}
bool chatLabel(const wstring &label) {
  if (label == L"Describe your goal, @ to add media, / for direct prompting") return true;
  wstring text = label;
  text.erase(std::remove(text.begin(),text.end(),L' '),text.end());
  std::replace(text.begin(),text.end(),L',',L'，');
  if (text == L"請說明目標，輸入@可新增媒體，輸入/可直接輸入提示詞") return true;
  auto at = text.find(L'@'), slash = text.find(L'/');
  return at != wstring::npos && slash > at && slash != wstring::npos &&
    equalAny(text.substr(0,at), {L"描述目标，",L"描述你的目标，",L"描述您的目标，",L"描述目标，输入",L"描述你的目标，输入",L"描述您的目标，输入",L"描述目标，使用",L"描述你的目标，使用",L"描述您的目标，使用"}) &&
    equalAny(text.substr(at,slash-at), {L"@添加媒体，",L"@添加素材，",L"@添加媒体，输入",L"@添加素材，输入",L"@添加媒体，使用",L"@添加素材，使用"}) &&
    equalAny(text.substr(slash), {L"/直接输入提示词",L"/直接撰写提示词",L"/直接提示",L"/直接生成",L"/直接输入提示",L"/以直接输入提示词",L"/以直接撰写提示词",L"/以直接提示",L"/以直接生成",L"/以直接输入提示"});
}
bool directLabel(const wstring &label) {
  if (label == L"Describe the image" || label == L"Describe the video") return true;
  if (equalAny(label,{L"请描述图片内容", L"请描述视频内容"})) return true;
  for (auto prefix : {L"描述", L"描述你", L"描述您", L"請說明", L"請說明你", L"請說明您"}) {
    for (auto suffix : {L"", L"想要生成的", L"想生成的", L"要生成的"}) {
      wstring start = wstring(prefix) + suffix;
      if (label.compare(0,start.size(),start)==0 && equalAny(label.substr(start.size()),{L"图片",L"图像",L"视频",L"圖片",L"圖像",L"影片"})) return true;
    }
  }
  return false;
}
bool musicField(const wstring &name) {
  return equalAny(name,{L"Chat message",L"聊天消息",L"聊天訊息"});
}
bool musicSettings(const wstring &name) {
  return equalAny(name,{L"Settings menu",L"设置菜单",L"設定選單"});
}
bool songOptions(const wstring &name) {
  return name.size()>17 && name.compare(0,17,L"More options for ")==0;
}
bool promptLabel(const wstring &label) {
  if (directLabel(label)) return true;
  if (!_wcsicmp(label.c_str(), L"What do you want to create?")) return true;
  if (label.size() < 2 || (label.back() != L'?' && label.back() != L'？')) return false;
  const wstring body = label.substr(0, label.size()-1);
  return body == L"你想创作什么" || body == L"您想创作什么" ||
    body == L"你希望创作什么" || body == L"您希望创作什么" ||
    body == L"你想創作什麼" || body == L"您想創作什麼" ||
    body == L"你希望創作什麼" || body == L"您希望創作什麼";
}
template<class T> Com<T> pattern(Element *e, PATTERNID patternId, const IID &iid) {
  Com<T> result;
  if (FAILED(e->GetCurrentPatternAs(patternId, iid, result.out()))) return {};
  return result;
}
bool promptValue(Element *e, wstring &result) {
  auto value = pattern<IUIAutomationValuePattern>(e, UIA_ValuePatternId, IID_IUIAutomationValuePattern);
  if (!value) return false;
  Bstr text;
  if (FAILED(value->get_CurrentValue(&text.p))) return false;
  result = text.str();
  return true;
}
// A button's SelectionItem state alone says nothing about aria-pressed.
constexpr int selection(bool button, int toggled, int picked) {
  if (button && toggled < 0) return -1;
  if (toggled >= 0 && picked >= 0 && toggled != picked) return -1;
  const int value = toggled >= 0 ? toggled : picked;
  return value == 0 || value == 1 ? value : -1;
}
static_assert(selection(true, 0, -1) == 0 && selection(true, 1, -1) == 1);
static_assert(selection(true, -1, 0) == -1 && selection(true, 2, -1) == -1);
static_assert(selection(true, 0, 1) == -1 && selection(false, -1, 1) == 1);

struct Node {
  Com<Element> el;
  string id, parent;
  int type;
  wstring name, aria;
  bool enabled;
  bool prompt() const {
    return (type == UIA_EditControlTypeId || aria == L"textbox") && promptLabel(name);
  }
  bool chat() const {
    return (type == UIA_EditControlTypeId || aria == L"textbox") && chatLabel(name);
  }
  bool same(const Node &other) const {
    return id == other.id && parent == other.parent && name == other.name && type == other.type && aria == other.aria;
  }
  string json(bool music) const {
    string out = "{\"id\":\"" + id + "\",\"parent\":\"" + parent + "\",\"role\":\"" +
      controlName(type) + "\",\"aria\":" + quote(aria) + ",\"name\":" + quote(name) + ",\"enabled\":" + boolean(enabled);
    const int heading = cachedNumber(el.p, UIA_HeadingLevelPropertyId);
    if (heading >= 80051 && heading <= 80059)
      out += ",\"heading\":true,\"headingLevel\":" + to_string(heading - 80050);
    else if (aria == L"heading") out += ",\"heading\":true";
    const bool choice = type == UIA_CheckBoxControlTypeId || type == UIA_RadioButtonControlTypeId ||
      aria == L"checkbox" || aria == L"radio";
    if (choice || type == UIA_ButtonControlTypeId || aria == L"button") {
      const int selected = selection(!choice, cachedNumber(el.p, UIA_ToggleToggleStatePropertyId),
        cachedNumber(el.p, UIA_SelectionItemIsSelectedPropertyId));
      if (selected >= 0) out += string(",\"selected\":") + boolean(selected == 1);
    }
    wstring value;
    if (music) {
      const int expanded = cachedNumber(el.p, UIA_ExpandCollapseExpandCollapseStatePropertyId);
      if (expanded == ExpandCollapseState_Expanded || expanded == ExpandCollapseState_Collapsed)
        out += string(",\"expanded\":") + boolean(expanded == ExpandCollapseState_Expanded);
      if ((type == UIA_EditControlTypeId || aria == L"textbox") && musicField(name) && promptValue(el.p,value))
        out += ",\"value\":" + quote(value);
      if (type == UIA_GroupControlTypeId || type == UIA_CustomControlTypeId || aria == L"group") {
        Bstr automation;
        if (SUCCEEDED(el->get_CurrentAutomationId(&automation.p)) && automation.str().compare(0,5,L"song-")==0)
          out += ",\"automationId\":" + quote(automation.str());
      }
      if (type == UIA_HyperlinkControlTypeId || aria == L"link") {
        for (auto prop : {UIA_ValueValuePropertyId, UIA_LegacyIAccessibleValuePropertyId}) {
          Variant raw;
          if (FAILED(el->GetCurrentPropertyValueEx(prop,TRUE,&raw.v)) || raw.v.vt != VT_BSTR || !raw.v.bstrVal) continue;
          wstring link(raw.v.bstrVal,SysStringLen(raw.v.bstrVal));
          const wstring host=L"https://www.flowmusic.app/";
          if (link.compare(0,host.size(),host)==0 && link.size()<=100 &&
              link.find_first_of(L"?#") == wstring::npos &&
              (link.compare(host.size(),5,L"song/")==0 || equalAny(name,{L"Profile",L"个人资料",L"個人資料"}))) {
            out += ",\"url\":" + quote(link); break;
          }
        }
      }
      return out + "}";
    }
    if (prompt() && promptValue(el.p, value)) out += ",\"value\":" + quote(value);
    // Never return chat contents or treat a chat as an editable generation prompt.
    if (chat() && promptValue(el.p, value))
      out += string(",\"empty\":") + boolean(value.find_first_not_of(L"\r\n\u200b\ufeff") == wstring::npos) +
        ",\"slash\":" + boolean(ownSlash(value));
    return out + "}";
  }
};
struct Snapshot {
  Document doc;
  std::map<string,Node> nodes;
  vector<string> order;
  int budget = 2400;
  void capture(const Automation &uia, Element *root, const string &parent, int depth) {
    require(depth <= 64);
    uia.children(root, true, budget, [&](const Com<Element> &e, int type) {
      BOOL password=FALSE, enabled=FALSE;
      if (FAILED(e->get_CachedIsPassword(&password)) || password) return;
      check(e->get_CachedIsEnabled(&enabled));
      Bstr name, aria;
      check(e->get_CachedName(&name.p));
      e->get_CachedAriaRole(&aria.p);
      Node n{e,cachedId(e.p),parent,type,name.str(),aria.str(),enabled != FALSE};
      if (type == UIA_DocumentControlTypeId) return;
      const bool music = route(doc.url)==Route::Music;
      if (music) {
        if ((type==UIA_EditControlTypeId || n.aria==L"textbox") && !musicField(n.name)) return;
        if (n.aria==L"searchbox" || type==UIA_ToolBarControlTypeId) return;
      } else if (n.prompt() || n.chat()) {
        if (route(doc.url) != Route::Project) return;
      } else if (type == UIA_EditControlTypeId ||
                 n.aria == L"textbox" || n.aria == L"searchbox") return;
      require(nodes.emplace(n.id, n).second);
      order.push_back(n.id);
      if (music) {
        if (type!=UIA_TextControlTypeId && type!=UIA_ImageControlTypeId && type!=UIA_HyperlinkControlTypeId &&
            type!=UIA_EditControlTypeId && n.aria!=L"textbox" &&
            (type!=UIA_ButtonControlTypeId || n.name.compare(0,5,L"Play ")==0 || n.name.compare(0,6,L"Pause ")==0))
          capture(uia,e.p,n.id,depth+1);
        return;
      }
      if (n.prompt() || n.chat() || type == UIA_TextControlTypeId || type == UIA_ImageControlTypeId ||
          type == UIA_ButtonControlTypeId || type == UIA_RadioButtonControlTypeId ||
          type == UIA_CheckBoxControlTypeId || type == UIA_MenuItemControlTypeId ||
          type == UIA_HyperlinkControlTypeId || type == UIA_ComboBoxControlTypeId) return;
      capture(uia, e.p, n.id, depth + 1);
    });
  }
  string json() const {
    string out = "{";
    // The new sidebar uses an editable project name. Use the verified web
    // document's accessible title, never a window caption or arbitrary edit.
    Bstr caption;
    if (route(doc.url) == Route::Project || route(doc.url) == Route::ProjectChat) {
      if (SUCCEEDED(doc.element->get_CurrentName(&caption.p))) {
        const auto title = caption.str();
        if (title.size() <= 340 && (title.compare(0, 14, L"Google Flow - ") == 0 || title.find(L"Google Flow：") == 0))
          out += "\"documentTitle\":" + quote(title) + ",";
      }
    }
    out += "\"nodes\":[";
    for (auto &id : order) {
      if (out.back() != '[') out += ',';
      out += nodes.at(id).json(route(doc.url)==Route::Music);
      require(out.size() < 2000000);
    }
    return out + "]}";
  }
};

bool equalAny(const wstring &s, std::initializer_list<const wchar_t*> choices) {
  for (auto *choice : choices) if (_wcsicmp(s.c_str(),choice) == 0) return true;
  return false;
}
bool createButton(const wstring &name) {
  return equalAny(name, {L"New project",L"新建项目",L"创建项目",L"新项目",L"新建專案",L"建立專案",L"新專案"});
}
bool generateButton(const wstring &name) {
  return equalAny(name, {L"Start generation",L"开始生成",L"開始生成"});
}
bool allMediaLink(const wstring &name) {
  return equalAny(name, {L"All media",L"所有媒体",L"全部媒体",L"所有媒體",L"全部媒體",L"所有素材",L"全部素材"});
}
bool addMediaButton(const wstring &name) {
  return equalAny(name, {L"Add media to prompt",L"Add media",L"Add ingredients",
    L"在提示框中添加素材",L"在提示詞框中新增素材",L"添加素材",L"新增素材"});
}
bool uploadButton(const wstring &name) {
  return equalAny(name, {L"Upload media",L"Upload",L"上传媒体",L"上传",L"上傳媒體",L"上傳"});
}
bool addToPromptButton(const wstring &name) {
  return equalAny(name, {L"Add to prompt",L"添加到提示",L"添加到提示词",L"新增至提示",L"新增至提示詞",L"加入提示",L"加入提示詞"});
}
bool clearPromptButton(const wstring &name) {
  return equalAny(name, {L"Clear prompt",L"清空提示词",L"清除提示词",L"清除提示",L"清空提示詞",L"清除提示詞"});
}
bool uploadRightsDialog(const wstring &name) {
  return equalAny(name, {L"此图片的使用权",L"此圖片的使用權",L"图片使用权",L"圖片使用權",
    L"此图像的使用权",L"此圖像的使用權",L"Rights to this image",L"Rights to use this image",L"Image rights"});
}
bool uploadAgreeButton(const wstring &name) {
  return equalAny(name, {L"我同意",L"同意",L"I agree",L"Agree"});
}
bool aspectTrigger(const wstring &name) {
  for (auto *prefix : {L"Aspect ratio:",L"Aspect ratio：",L"宽高比:",L"宽高比：",L"画幅:",L"画幅：",
                       L"長寬比:",L"長寬比：",L"寬高比:",L"寬高比：",L"畫幅:",L"畫幅：",L"顯示比例:",L"顯示比例："}) {
    if (_wcsnicmp(name.c_str(), prefix, wcslen(prefix)) == 0) return true;
  }
  return false;
}
bool aspectChoice(const wstring &name) {
  const auto colon = name.find(L':');
  if (colon == wstring::npos || colon == 0 || colon > 2) return false;
  for (size_t i = 0; i < colon; ++i) if (name[i] < L'0' || name[i] > L'9') return false;
  size_t i = colon + 1;
  while (i < name.size() && name[i] >= L'0' && name[i] <= L'9') ++i;
  if (i == colon + 1 || i - (colon + 1) > 2) return false;
  return i == name.size() || name[i] == L' ';
}
bool resolutionChoice(const wstring &name) {
  return equalAny(name, {L"1K", L"2K", L"4K"});
}
bool allowedImageFile(const wstring &filePath) {
  if (filePath.size() < 8 || filePath.size() > 512) return false;
  const bool drive = ((filePath[0] >= L'A' && filePath[0] <= L'Z') || (filePath[0] >= L'a' && filePath[0] <= L'z')) &&
    filePath[1] == L':' && filePath[2] == L'\\';
  if (!drive || filePath.find(L':', 2) != wstring::npos) return false;
  const wchar_t root[] = {filePath[0], L':', L'\\', 0};
  const UINT driveType = GetDriveTypeW(root);
  if (driveType != DRIVE_FIXED && driveType != DRIVE_REMOVABLE) return false;
  const auto dot = filePath.rfind(L'.');
  if (dot == wstring::npos) return false;
  const wstring ext = filePath.substr(dot);
  if (!equalAny(ext, {L".png", L".jpg", L".jpeg", L".webp"})) return false;
  WIN32_FILE_ATTRIBUTE_DATA data{};
  if (!GetFileAttributesExW(filePath.c_str(), GetFileExInfoStandard, &data)) return false;
  if (data.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT)) return false;
  const ULONGLONG size = (ULONGLONG(data.nFileSizeHigh) << 32) | data.nFileSizeLow;
  return size > 0 && size <= 32ull * 1024 * 1024;
}
HWND findFileDialog(HWND ownerHwnd, DWORD pid) {
  struct State { HWND owner; DWORD pid; HWND found; } state{ownerHwnd, pid, nullptr};
  EnumWindows([](HWND hwnd, LPARAM ctx) -> BOOL {
    auto &s = *reinterpret_cast<State *>(ctx);
    if (!IsWindowVisible(hwnd)) return TRUE;
    DWORD wp = 0;
    GetWindowThreadProcessId(hwnd, &wp);
    const HWND owner = GetWindow(hwnd, GW_OWNER);
    // Chrome hosts the Open File dialog in a separate utility process whose GW_OWNER
    // is the exact browser HWND. Accept owner match first, or same-PID owned/top dialog.
    if (owner != s.owner && wp != s.pid) return TRUE;
    wchar_t klass[64]{};
    if (!GetClassNameW(hwnd, klass, 64) || wcscmp(klass, L"#32770") != 0) return TRUE;
    HWND comboEx = GetDlgItem(hwnd, 1148);
    HWND okBtn = GetDlgItem(hwnd, IDOK);
    if (comboEx && okBtn) { s.found = hwnd; return FALSE; }
    return TRUE;
  }, reinterpret_cast<LPARAM>(&state));
  return state.found;
}
bool allowedSaveDir(const wstring &dirPath) {
  if (dirPath.size() < 3 || dirPath.size() > 460) return false;
  const bool drive = ((dirPath[0] >= L'A' && dirPath[0] <= L'Z') || (dirPath[0] >= L'a' && dirPath[0] <= L'z')) &&
    dirPath[1] == L':' && dirPath[2] == L'\\';
  if (!drive || dirPath.find(L':', 2) != wstring::npos) return false;
  if (dirPath.find_first_of(L"*?\"<>|") != wstring::npos) return false;
  const wchar_t root[] = {dirPath[0], L':', L'\\', 0};
  const UINT driveType = GetDriveTypeW(root);
  if (driveType != DRIVE_FIXED && driveType != DRIVE_REMOVABLE) return false;
  WIN32_FILE_ATTRIBUTE_DATA data{};
  if (!GetFileAttributesExW(dirPath.c_str(), GetFileExInfoStandard, &data)) return false;
  if (!(data.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)) return false;
  if (data.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) return false;
  return true;
}
HWND findSaveFilenameEdit(HWND dlg) {
  HWND found = nullptr;
  EnumChildWindows(dlg, [](HWND ch, LPARAM ctx) -> BOOL {
    if (GetDlgCtrlID(ch) != 1001) return TRUE;
    wchar_t klass[64]{};
    if (GetClassNameW(ch, klass, 64) && wcscmp(klass, L"Edit") == 0) {
      *reinterpret_cast<HWND *>(ctx) = ch;
      return FALSE;
    }
    return TRUE;
  }, reinterpret_cast<LPARAM>(&found));
  return found;
}
HWND findSaveDialog(HWND ownerHwnd, DWORD pid) {
  struct State { HWND owner; DWORD pid; HWND found; } state{ownerHwnd, pid, nullptr};
  EnumWindows([](HWND hwnd, LPARAM ctx) -> BOOL {
    auto &s = *reinterpret_cast<State *>(ctx);
    if (!IsWindowVisible(hwnd)) return TRUE;
    DWORD wp = 0;
    GetWindowThreadProcessId(hwnd, &wp);
    const HWND owner = GetWindow(hwnd, GW_OWNER);
    if (owner != s.owner && wp != s.pid) return TRUE;
    wchar_t klass[64]{};
    if (!GetClassNameW(hwnd, klass, 64) || wcscmp(klass, L"#32770") != 0) return TRUE;
    if (GetDlgItem(hwnd, IDOK) && findSaveFilenameEdit(hwnd)) {
      s.found = hwnd;
      return FALSE;
    }
    return TRUE;
  }, reinterpret_cast<LPARAM>(&state));
  return state.found;
}
bool focusWindow(HWND hwnd) {
  if (!hwnd || !IsWindow(hwnd)) return false;
  if (IsIconic(hwnd)) ShowWindow(hwnd, SW_RESTORE);
  if (GetForegroundWindow() == hwnd) return true;
  if (SetForegroundWindow(hwnd)) return true;
  const HWND fg = GetForegroundWindow();
  const DWORD curTid = GetCurrentThreadId();
  const DWORD fgTid = fg ? GetWindowThreadProcessId(fg, nullptr) : 0;
  if (fgTid && fgTid != curTid) {
    AttachThreadInput(curTid, fgTid, TRUE);
    BringWindowToTop(hwnd);
    SetForegroundWindow(hwnd);
    AttachThreadInput(curTid, fgTid, FALSE);
  }
  return GetForegroundWindow() == hwnd;
}
bool submitSaveDialog(HWND dlg, const wstring &saveDir, wstring &outPath) {
  HWND edit = findSaveFilenameEdit(dlg);
  HWND okBtn = GetDlgItem(dlg, IDOK);
  if (!edit || !okBtn) return false;
  wchar_t current[512]{};
  SendMessageW(edit, WM_GETTEXT, 512, reinterpret_cast<LPARAM>(current));
  wstring ext = L".png";
  const wstring curName(current);
  const auto dot = curName.rfind(L'.');
  if (dot != wstring::npos) {
    wstring candidate = curName.substr(dot);
    for (auto &ch : candidate) ch = towlower(ch);
    if (equalAny(candidate, {L".jpg", L".jpeg", L".png", L".webp"})) ext = candidate;
  }
  wstring base = saveDir;
  if (!base.empty() && base.back() != L'\\') base += L'\\';
  outPath = base + L"flow_download" + ext;
  focusWindow(dlg);
  Sleep(120);
  SendMessageW(edit, WM_SETTEXT, 0, reinterpret_cast<LPARAM>(outPath.c_str()));
  Sleep(180);
  SendMessageW(dlg, WM_COMMAND, MAKEWPARAM(IDOK, BN_CLICKED), reinterpret_cast<LPARAM>(okBtn));
  for (int i = 0; i < 45; ++i) {
    Sleep(150);
    if (!IsWindow(dlg) || !IsWindowVisible(dlg)) return true;
  }
  SendMessageW(dlg, WM_COMMAND, MAKEWPARAM(IDCANCEL, BN_CLICKED), 0);
  return false;
}
bool submitFileDialog(HWND dlg, const wstring &filePath) {
  HWND comboEx = GetDlgItem(dlg, 1148);
  if (!comboEx) comboEx = FindWindowExW(dlg, nullptr, L"ComboBoxEx32", nullptr);
  if (!comboEx) return false;
  HWND combo = FindWindowExW(comboEx, nullptr, L"ComboBox", nullptr);
  if (!combo) return false;
  HWND edit = FindWindowExW(combo, nullptr, L"Edit", nullptr);
  HWND okBtn = GetDlgItem(dlg, IDOK);
  if (!edit || !okBtn) return false;
  focusWindow(dlg);
  Sleep(120);
  SendMessageW(edit, WM_SETTEXT, 0, reinterpret_cast<LPARAM>(filePath.c_str()));
  Sleep(180);
  SendMessageW(dlg, WM_COMMAND, MAKEWPARAM(IDOK, BN_CLICKED), reinterpret_cast<LPARAM>(okBtn));
  for (int i = 0; i < 40; ++i) {
    Sleep(150);
    if (!IsWindow(dlg) || !IsWindowVisible(dlg)) return true;
  }
  SendMessageW(dlg, WM_COMMAND, MAKEWPARAM(IDCANCEL, BN_CLICKED), 0);
  return false;
}
bool originalFormatChoice(const wstring &name) {
  for (auto *label : {L"Original size",L"原始尺寸",L"原始大小",L"原始分辨率",L"原始解析度"}) {
    auto at = name.find(label);
    if (at == wstring::npos) continue;
    const wstring rest = name.substr(0,at) + name.substr(at + wcslen(label));
    if (rest.find_first_not_of(L"0123456789kKpP()（） ") == wstring::npos) return true;
  }
  return equalAny(name, {L"2K", L"1K", L"4K"});
}
bool permittedPress(const Node &node, Route scope) {
  const auto type = node.type;
  const auto &role = node.aria, &name = node.name;
  const bool button = type == UIA_ButtonControlTypeId || type == UIA_SplitButtonControlTypeId || role == L"button";
  const bool link = type == UIA_HyperlinkControlTypeId || role == L"link";
  if (scope == Route::Home) return button && createButton(name);
  if (scope == Route::ProjectChat) return link && allMediaLink(name);
  if (scope != Route::Project) return false;
  if (button && (generateButton(name) || addMediaButton(name) || uploadButton(name) || addToPromptButton(name) || clearPromptButton(name))) return true;
  if ((button || type == UIA_ComboBoxControlTypeId || role == L"combobox") &&
      (equalAny(name, {L"Account details",L"账号详情",L"帳號詳細資料",L"帳戶詳細資料",
        L"Close account panel",L"关闭账号面板",L"關閉帳號面板",L"關閉帳戶面板",L"選擇帳戶面板",
        L"Settings trigger",L"生成设置",L"设置触发器",L"生成設定",L"設定觸發器",L"設定觸發條件",
        L"Select model family", L"选择模型系列", L"选择模型",L"選擇模型系列",L"選擇模型",L"選取模型系列"}) ||
       aspectTrigger(name))) return true;
  if (type == UIA_RadioButtonControlTypeId || role == L"radio") {
    wstring count = name;
    count.erase(std::remove(count.begin(), count.end(), L' '), count.end());
    return equalAny(name, {L"Video",L"视频",L"影片",L"Image",L"图片",L"图像",L"圖片",L"圖像"}) ||
      equalAny(count, {L"x1",L"×1"}) || resolutionChoice(name) || aspectChoice(name);
  }
  if (type == UIA_MenuItemControlTypeId || type == UIA_ListItemControlTypeId || role == L"option" ||
      role == L"menuitem" || role == L"menuitemradio" || role == L"menuitemcheckbox") {
    wstring family = name;
    if (family.compare(0, wcslen(L"🍌"), L"🍌") == 0) family.erase(0, family.find_first_not_of(L' ', wcslen(L"🍌")));
    if (equalAny(family, {L"Nano Banana 3",L"Nano Banana 2.1",L"Nano Banana 2 Lite",L"Nano Banana 2",L"Nano Banana Pro",L"Nano Banana",L"Imagen 4",
      L"Omni 1.2 Flash",L"Omni 1.2",L"Veo 3.1",L"Veo 3.1 Fast",L"Veo 3.1 Quality",
      L"Veo 3.1 - Fast",L"Veo 3.1 - Quality",L"Veo 3.1 Lite"}) || equalAny(name, {L"Download",L"下载",L"下載"})) return true;
    // The JS side additionally verifies the exact resolution/label grammar.
    if (originalFormatChoice(name) || aspectChoice(name)) return true;
  }
  return false;
}

bool insideUploadRightsDialog(const Snapshot &snap, const Node &node) {
  string cur = node.parent;
  for (int depth = 0; depth < 64 && !cur.empty(); ++depth) {
    auto it = snap.nodes.find(cur);
    if (it == snap.nodes.end()) return false;
    const auto &anc = it->second;
    if ((anc.aria == L"dialog" || anc.type == UIA_WindowControlTypeId) && uploadRightsDialog(anc.name)) return true;
    cur = anc.parent;
  }
  return false;
}
void verifyControl(const Node &node) {
  BOOL enabled = FALSE, password = TRUE, offscreen = TRUE;
  int type = 0;
  Bstr name, aria;
  check(node.el->get_CurrentIsEnabled(&enabled), "CHANGED");
  check(node.el->get_CurrentIsPassword(&password), "CHANGED");
  check(node.el->get_CurrentIsOffscreen(&offscreen), "CHANGED");
  check(node.el->get_CurrentControlType(&type), "CHANGED");
  check(node.el->get_CurrentName(&name.p), "CHANGED");
  node.el->get_CurrentAriaRole(&aria.p);
  require(enabled && !password && !offscreen && node.type == type && node.name == name.str() &&
          node.aria == aria.str() && currentId(node.el.p) == node.id, "CHANGED");
}

// One pattern call only. If an attempted invocation fails, never repeat it
// using another pattern, simulate input, or try to select a nearby control.
void invoke(const Node &node) {
  auto e = node.el.p;
  if (node.type == UIA_RadioButtonControlTypeId || node.aria == L"radio" || node.aria == L"option") {
    auto select = pattern<IUIAutomationSelectionItemPattern>(e, UIA_SelectionItemPatternId, IID_IUIAutomationSelectionItemPattern);
    if (select) { check(select->Select(), "CONTROL"); return; }
  }
  auto press = pattern<IUIAutomationInvokePattern>(e, UIA_InvokePatternId, IID_IUIAutomationInvokePattern);
  if (press) { check(press->Invoke(), "CONTROL"); return; }
  if (node.type == UIA_ComboBoxControlTypeId || node.type == UIA_MenuItemControlTypeId ||
      node.aria == L"combobox" || node.aria == L"button" || node.aria == L"menuitem") {
    auto expand = pattern<IUIAutomationExpandCollapsePattern>(e, UIA_ExpandCollapsePatternId, IID_IUIAutomationExpandCollapsePattern);
    if (expand) {
      ExpandCollapseState state;
      check(expand->get_CurrentExpandCollapseState(&state), "CONTROL");
      if (state == ExpandCollapseState_Collapsed) { check(expand->Expand(), "CONTROL"); return; }
      if (state == ExpandCollapseState_Expanded) { check(expand->Collapse(), "CONTROL"); return; }
    }
  }
  fail("CONTROL");
}

struct Provider {
  Automation uia;
  Desktop desktop;
  Snapshot last{};
  Document edited{};
  Document commandDoc{};
  string commandInput;
  bool commandAttempted = false;
  wstring inputLabel;
  string inputId;
  wstring prompt;
  string musicSnapshot;
  Node musicToggle{};
  Document settingsDoc{};
  bool submitted = false;
  bool created = false;

  string windows() const {
    string out = "{\"windows\":[";
    bool incomplete = false;
    const auto candidates = desktop.list();
    int visited = 0;
    for (Window window : candidates) {
      if (!Desktop::possibleFlow(window)) continue;
      if (++visited > 32) { incomplete = true; break; }
      try {
        const auto doc = uia.document(window);
        if (route(doc.url)==Route::Music) continue;
        if (out.back() != '[') out += ',';
        out += "{" + window.fields() + ",\"doc\":\"" + doc.id + "\",\"url\":" + quote(doc.url) +
          ",\"front\":" + boolean(candidates.front().hwnd == window.hwnd) +
          ",\"minimized\":" + boolean(IsIconic(window.hwnd)) +
          (route(doc.url) == Route::ProjectChat ? ",\"inChat\":true" : "") + "}";
      } catch (const Failure &error) {
        if (!strcmp(error.code,"PERMISSION")) throw;
        incomplete = true;
      }
    }
    return out + (incomplete ? "],\"incomplete\":true}" : "]}");
  }
  Document musicFront() const {
    const auto all = desktop.list();
    require(!all.empty() && !IsIconic(all.front().hwnd) && Desktop::possibleFlow(all.front()), "CONNECT");
    const auto doc = uia.document(all.front());
    require(route(doc.url)==Route::Music,"CONNECT");
    return doc;
  }
  Document bind(const vector<wstring> &args) const {
    Window w = desktop.match(args[0], args[1]);
    require(w.hwnd != nullptr, "CLOSED");
    require(!IsIconic(w.hwnd), "WINDOW");
    const auto doc = route(args[3])==Route::Music ? musicFront() : uia.document(w);
    require(doc.window.hwnd==w.hwnd, "CHANGED");
    require(doc.id == utf8(args[2]) && doc.url == args[3] && route(doc.url) != Route::Other, "CHANGED");
    return doc;
  }
  Snapshot capture(const vector<wstring> &args) const {
    Snapshot fresh{};
    fresh.doc = bind(args);
    fresh.capture(uia, fresh.doc.element.p, "", 0);
    require(fresh.doc.same(bind(args)), "CHANGED");
    return fresh;
  }
  void musicAction(const Snapshot &fresh, const Node &node, const wstring &verb, const wstring &text) {
    const bool button=node.type==UIA_ButtonControlTypeId || node.type==UIA_SplitButtonControlTypeId || node.aria==L"button";
    const bool item=node.type==UIA_MenuItemControlTypeId || node.aria==L"menuitem" || button;
    const auto &name=node.name;
    if (verb==L"musicDraft" || verb==L"musicSend") {
      const Node *field=nullptr;
      for (auto &entry:fresh.nodes) {
        const Node &n=entry.second;
        if ((n.type==UIA_EditControlTypeId || n.aria==L"textbox") && musicField(n.name)) {
          require(!field && n.enabled,"INPUT");
          field=&n;
        }
      }
      wstring current;
      require(field && !text.empty() && text.size()<=4000 && promptValue(field->el.p,current),"INPUT");
      verifyControl(*field);
      if (verb==L"musicDraft") {
        require(field==&node && current.empty() && inputId.empty(),"DRAFT");
        auto value=pattern<IUIAutomationValuePattern>(node.el.p,UIA_ValuePatternId,IID_IUIAutomationValuePattern);
        BOOL readOnly=TRUE;
        require(value && SUCCEEDED(value->get_CurrentIsReadOnly(&readOnly)) && !readOnly,"INPUT");
        Bstr entry;
        entry.p=SysAllocStringLen(text.data(),UINT(text.size()));
        require(entry.p!=nullptr,"INPUT");
        inputId=node.id;
        check(value->SetValue(entry.p),"INPUT");
        return;
      }
      auto parent=fresh.nodes.find(field->parent);
      bool sibling=field->parent==node.parent;
      if (!sibling && parent!=fresh.nodes.end() && !node.parent.empty() && parent->second.parent==node.parent) {
        const auto &wrapper=parent->second;
        sibling=(wrapper.type==UIA_GroupControlTypeId || wrapper.aria==L"group") &&
          std::count_if(fresh.nodes.begin(),fresh.nodes.end(),[&](auto &entry){return entry.second.parent==field->parent;})==1;
      }
      require(!submitted && inputId.empty() && current==text && button && !field->parent.empty() &&
              sibling && equalAny(name,{L"Send message",L"发送消息",L"傳送訊息"}),"INPUT");
      verifyControl(node);
      submitted=true;
      try {invoke(node);} catch (...) {fail("UNCERTAIN");}
      return;
    }
    require(text.empty(),"INPUT");
    if (verb==L"musicClose" && musicSettings(name) && (node.type==UIA_MenuControlTypeId || node.aria==L"menu")) {
      require(musicToggle.el && settingsDoc.same(fresh.doc),"MENU");
      auto toggle=pattern<IUIAutomationExpandCollapsePattern>(musicToggle.el.p,UIA_ExpandCollapsePatternId,IID_IUIAutomationExpandCollapsePattern);
      if (!toggle) {
        verifyControl(musicToggle);
        invoke(musicToggle);
        return;
      }
      ExpandCollapseState state;
      require(SUCCEEDED(toggle->get_CurrentExpandCollapseState(&state)) && state==ExpandCollapseState_Expanded,"MENU");
      check(toggle->Collapse(),"MENU");
      return;
    }
    require((verb==L"musicExpand" && item && equalAny(name,{L"Download",L"下载",L"下載"})) ||
            (verb==L"musicPress" && ((button && (musicSettings(name) || songOptions(name) ||
              equalAny(name,{L"Producer settings",L"制作人设置",L"製作人設定",L"Close",L"关闭",L"關閉"}))) ||
              (item && name==L"MP3"))),"CONTROL");
    verifyControl(node);
    if (musicSettings(name)) { musicToggle=node; settingsDoc=fresh.doc; }
    invoke(node);
  }
  void action(const vector<wstring> &args) {
    const string id = utf8(args[4]);
    const auto &verb = args[5], &text = args[6];
    const auto prior = std::exchange(last, Snapshot{});
    require(prior.nodes.count(id) && prior.nodes.at(id).enabled, "CONTROL");
    require(verb == L"set" || verb==L"musicDraft" || verb==L"musicSend" || text.empty(), "INPUT");
    // Re-resolve within this document, compare the prior role, name and
    // parent, and confirm the selected document again before interacting.
    const auto fresh = capture(args);
    require(prior.doc.same(fresh.doc) && fresh.nodes.count(id), "CHANGED");
    const auto &node = fresh.nodes.at(id);
    require(node.same(prior.nodes.at(id)) && node.enabled, "CHANGED");
    const auto scope = route(fresh.doc.url);
    if (scope==Route::Music) {
      // Decisions apply to this exact tree, including the current draft and
      // profile. Reject changes while waiting for a user or a native dialog.
      require(std::exchange(musicSnapshot,string{})==fresh.json(),"CHANGED");
      musicAction(fresh,node,verb,text);
      return;
    }
    if (verb == L"removeCommand") {
      require(scope == Route::Project && inputId.empty() && equalAny(node.name,{L"Remove command",L"移除指令",L"移除命令",L"删除命令",L"删除指令",L"刪除命令",L"刪除指令"}) &&
              (node.type == UIA_ButtonControlTypeId || node.aria == L"button"), "CONTROL");
      int found = 0;
      for (const auto &pair : fresh.nodes) {
        const auto &box = pair.second;
        if (box.chat() || equalAny(box.name,{L"Clear prompt",L"清空提示词",L"清除提示词",L"清除提示",L"清空提示詞",L"清除提示詞"}) || (generateButton(box.name) && box.enabled)) fail("DRAFT");
        if (!box.prompt()) continue;
        wstring current;
        require(directLabel(box.name) && promptValue(box.el.p,current) &&
                current.find_first_not_of(L"\r\n\u200b\ufeff") == wstring::npos, "DRAFT");
        ++found;
      }
      require(found == 1, "CONTROL");
      verifyControl(node);
      invoke(node);
      return;
    }
    // A chat is never a generation prompt. Only open the slash picker and
    // undo our own single slash if Chrome did not expose the command list.
    if (verb == L"commands" || verb == L"resetCommands") {
      const bool opening = verb == L"commands";
      require(scope == Route::Project && node.chat() && inputId.empty(), "CONTROL");
      if (opening) require(commandInput.empty() && !commandAttempted, "CHANGED");
      else require(commandDoc.same(fresh.doc) && commandInput == id, "CHANGED");
      auto value = pattern<IUIAutomationValuePattern>(node.el.p, UIA_ValuePatternId, IID_IUIAutomationValuePattern);
      BOOL readOnly = TRUE;
      wstring previous;
      require(value && SUCCEEDED(value->get_CurrentIsReadOnly(&readOnly)) && !readOnly &&
              promptValue(node.el.p, previous) &&
              (opening ? previous.find_first_not_of(L"\r\n\u200b\ufeff") == wstring::npos : ownSlash(previous)), "DRAFT");
      verifyControl(node);
      Bstr entry;
      entry.p = SysAllocString(opening ? L"/" : L"");
      require(entry.p != nullptr, "CONTROL");
      check(value->SetValue(entry.p), "CONTROL");
      commandInput = opening ? id : "";
      commandDoc = fresh.doc;
      return;
    }
    if (verb == L"chooseCommand") {
      require(scope == Route::Project && !commandAttempted && commandDoc.same(fresh.doc) && fresh.nodes.count(commandInput) &&
              fresh.nodes.count(node.parent) && equalAny(fresh.nodes.at(node.parent).name,{L"Commands",L"指令",L"命令"}) &&
              (node.type == UIA_ListItemControlTypeId || node.aria == L"option") &&
              equalAny(node.name, {L"/image Generate an image directly", L"/video Generate a video directly",
                L"/image 直接生成图片",L"/image 直接生成图像",L"/image 直接生成一张图片",L"/image 直接生成一张图像",L"/video 直接生成视频",L"/video 直接生成一段视频",
                L"/image 直接生成圖片",L"/image 直接生成圖像",L"/image 直接生成一張圖片",L"/image 直接生成一張圖像",L"/video 直接生成影片",L"/video 直接生成一段影片"}), "CONTROL");
      const auto &box = fresh.nodes.at(commandInput);
      wstring current;
      require(box.chat() && promptValue(box.el.p,current) && ownSlash(current), "CHANGED");
      verifyControl(node);
      // Chrome may expose SelectionItem on an option but only highlight it.
      // Activate the verified command once. Keep the input binding solely
      // to allow undoing our slash if the direct editor never appears.
      commandAttempted = true;
      auto press = pattern<IUIAutomationInvokePattern>(node.el.p, UIA_InvokePatternId, IID_IUIAutomationInvokePattern);
      if (press) { check(press->Invoke(), "CONTROL"); return; }
      auto legacy = pattern<IUIAutomationLegacyIAccessiblePattern>(node.el.p,
        UIA_LegacyIAccessiblePatternId, IID_IUIAutomationLegacyIAccessiblePattern);
      require(bool(legacy), "CONTROL");
      check(legacy->DoDefaultAction(), "CONTROL");
      return;
    }
    if (verb == L"set") {
      require(scope == Route::Project && node.prompt() && inputId.empty() && !text.empty() && text.size() <= 5000, "INPUT");
      auto value = pattern<IUIAutomationValuePattern>(node.el.p, UIA_ValuePatternId, IID_IUIAutomationValuePattern);
      BOOL readOnly = TRUE;
      wstring previous;
      require(value && SUCCEEDED(value->get_CurrentIsReadOnly(&readOnly)) && !readOnly &&
              promptValue(node.el.p, previous) && previous.find_first_not_of(L" \r\n\t\u200b\ufeff") == wstring::npos, "INPUT");
      verifyControl(node);
      Bstr entry;
      entry.p = SysAllocStringLen(text.data(), UINT(text.size()));
      require(entry.p != nullptr, "INPUT");
      check(value->SetValue(entry.p), "INPUT");
      edited = fresh.doc;
      inputId = node.id;
      inputLabel = node.name;
      prompt = text;
      return;
    }
    if (verb == L"menu") {
      require(scope == Route::Project && !node.name.empty() &&
              (node.type == UIA_GroupControlTypeId || node.type == UIA_PaneControlTypeId ||
               node.type == UIA_CustomControlTypeId || node.type == UIA_ListItemControlTypeId ||
               node.aria == L"group"), "ITEM");
      Com<IUIAutomationElement3> tile;
      check(node.el->QueryInterface(IID_IUIAutomationElement3, tile.out()), "CONTROL");
      verifyControl(node);
      check(tile->ShowContextMenu(), "CONTROL");
      return;
    }
    const bool consentAgree = scope == Route::Project &&
      (node.type == UIA_ButtonControlTypeId || node.aria == L"button") &&
      uploadAgreeButton(node.name) && insideUploadRightsDialog(fresh, node);
    require(verb == L"press" && (permittedPress(node, scope) || consentAgree), "CONTROL");
    if (createButton(node.name)) {
      require(!created, "CHANGED");
      created = true;
    }
    const bool submit = generateButton(node.name);
    if (submit) {
      wstring value;
      require(!submitted && !inputId.empty() && edited.same(fresh.doc) && fresh.nodes.count(inputId), "INPUT");
      const auto &editor = fresh.nodes.at(inputId);
      require(editor.prompt() && editor.name == inputLabel && promptValue(editor.el.p, value) && value == prompt, "INPUT");
      submitted = true;
    }
    verifyControl(node);
    try { invoke(node); }
    catch (...) {
      if (submit) fail("UNCERTAIN");
      throw;
    }
  }
  void uploadFile(const vector<wstring> &args) {
    const string id = utf8(args[4]);
    const wstring &filePath = args[5];
    require(allowedImageFile(filePath), "INPUT");
    const auto prior = std::exchange(last, Snapshot{});
    require(prior.nodes.count(id) && prior.nodes.at(id).enabled, "CONTROL");
    const auto fresh = capture(args);
    require(route(fresh.doc.url) == Route::Project && prior.doc.same(fresh.doc) && fresh.nodes.count(id), "CHANGED");
    const auto &node = fresh.nodes.at(id);
    require(node.same(prior.nodes.at(id)) && node.enabled && uploadButton(node.name), "CHANGED");
    focusWindow(fresh.doc.window.hwnd);
    Sleep(150);
    verifyControl(node);
    invoke(node);
    HWND dlg = nullptr;
    for (int i = 0; i < 55; ++i) {
      Sleep(150);
      dlg = findFileDialog(fresh.doc.window.hwnd, fresh.doc.window.pid);
      if (dlg) break;
    }
    require(dlg != nullptr, "UPLOAD");
    require(submitFileDialog(dlg, filePath), "UPLOAD");
  }
  string saveDownload(const vector<wstring> &args) {
    const Window win = desktop.match(args[0], args[1]);
    require(win.hwnd, "WINDOW");
    const wstring &saveDir = args[2];
    require(allowedSaveDir(saveDir), "INPUT");
    DWORD waitMs = 4500;
    if (args.size() >= 4 && !args[3].empty()) {
      const long parsed = std::wcstol(args[3].c_str(), nullptr, 10);
      if (parsed >= 500 && parsed <= 15000) waitMs = DWORD(parsed);
    }
    HWND dlg = nullptr;
    const DWORD steps = (waitMs + 149) / 150;
    for (DWORD i = 0; i < steps; ++i) {
      dlg = findSaveDialog(win.hwnd, win.pid);
      if (dlg) break;
      Sleep(150);
    }
    if (!dlg) return "{\"saved\":false,\"dialog\":false}";
    wstring outPath;
    require(submitSaveDialog(dlg, saveDir, outPath), "ORIGINAL");
    return "{\"saved\":true,\"dialog\":true,\"path\":" + quote(outPath) + "}";
  }
  string request(const string &name, const vector<wstring> &args) {
    const auto n = args.size();
    if (name == "support" && n == 0) {
      bool edge = false;
      for (const auto &browser : desktop.browsers) edge |= browser.edge;
      return string("{\"mac\":\"") + (desktop.browsers.empty() ? "chrome" : "ready") +
        "\",\"edge\":" + boolean(edge) + ",\"downloads\":" + quote(folder(FOLDERID_Downloads)) + "}";
    }
    if (name == "openMusic" && n == 0) return desktop.open(L"https://www.flowmusic.app/session",true);
    if (name == "musicFront" && n == 0) {
      const auto doc=musicFront();
      return "{" + doc.window.fields() + ",\"doc\":\"" + doc.id + "\",\"url\":" + quote(doc.url) + "}";
    }
    if (name == "windows" && n == 0) return windows();
    if (name == "open" && n == 1) return desktop.open(args.front());
    if (name == "exists" && n == 2) {
      return string("{\"exists\":") + boolean(desktop.match(args[0],args[1]).hwnd != nullptr) + "}";
    }
    if (name == "show" && (n == 2 || n == 3)) {
      const Window window = desktop.match(args[0],args[1]);
      require(window.hwnd, "WINDOW");
      // The server marks only a newly opened user-selected window as
      // "opened". It can be shown during sign-in without reading its page.
      if (n < 3 || args[2] != L"opened") uia.document(window);
      const bool shown = focusWindow(window.hwnd);
      return string("{\"shown\":") + boolean(shown) + "}";
    }
    if (name == "snapshot" && n == 4) {
      last = Snapshot{};
      auto fresh = capture(args);
      auto result = fresh.json();
      musicSnapshot = route(fresh.doc.url)==Route::Music ? result : string{};
      last = std::move(fresh);
      return result;
    }
    if (name == "action" && n == 7) {
      action(args);
      return "{\"ok\":true}";
    }
    if (name == "uploadFile" && n == 6) {
      uploadFile(args);
      return "{\"ok\":true}";
    }
    if (name == "saveDownload" && (n == 3 || n == 4)) {
      return saveDownload(args);
    }
    fail("INPUT");
  }
};
string dispatch(Provider &provider, const string &line) {
  const size_t end = line.find('\t');
  const auto command = line.substr(0, end);
  vector<wstring> args;
  size_t i = end;
  while (i != string::npos) {
    require(args.size() < 7, "INPUT");
    size_t next = line.find('\t', i+1);
    args.push_back(decode(line.substr(i+1, next-i-1)));
    i = next;
  }
  return provider.request(command, args);
}
void reply(const string &json) {
  std::fwrite(json.data(), 1, json.size(), stdout);
  std::fputc('\n', stdout);
  std::fflush(stdout);
}
} // namespace

int main(int argc, char **argv) {
  const bool probe = argc == 2 && !strcmp(argv[1],"--self-test");
  const bool pick = argc == 2 && !strcmp(argv[1],"--pick-downloads");
  if (!probe && !pick && (argc != 2 || strcmp(argv[1],"--stdio"))) return 2;
  try {
    Apartment apartment(pick ? COINIT_APARTMENTTHREADED : COINIT_MULTITHREADED);
    if (pick) {
      reply(chooseDownloads());
      return 0;
    }
    if (probe) {
      const wstring id = L"01234567-89ab-cdef-0123-456789abcdef";
      const wstring music = L"https://www.flowmusic.app/session/" + id;
      require(route(music + L"?t=true") == Route::Music && route(music + L"/?t=true") == Route::Music &&
              route(music + L"?T=TRUE") == Route::Other && route(music + L"?t=true&x=1") == Route::Other &&
              route(L"https://flow.google.com/project/" + id + L"?t=true") == Route::Other &&
              route(L"https://flow.google.com/u/1/project/" + id + L"/chat/new") == Route::ProjectChat &&
              route(L"https://flow.google.com/project/" + id + L"/chat/" + id) == Route::ProjectChat &&
              route(L"https://flow.google.com/project/" + id + L"/chat/invalid") == Route::Other, "PAGE");
      require(allMediaLink(L"所有媒体") && addMediaButton(L"在提示框中添加素材") && uploadButton(L"上传媒体") &&
              addToPromptButton(L"添加到提示") && clearPromptButton(L"清除提示") &&
              uploadRightsDialog(L"此图片的使用权") && !uploadRightsDialog(L"其他对话框") &&
              uploadAgreeButton(L"我同意") && !uploadAgreeButton(L"取消") &&
              aspectTrigger(L"宽高比：16:9") && aspectChoice(L"1:1 头像") && aspectChoice(L"16:9 宽屏") &&
              !aspectChoice(L"not-a-ratio") && resolutionChoice(L"2K") && !resolutionChoice(L"8K"), "CONTROL");
      require(chatLabel(L"描述您的目标，输入 @ 添加媒体，输入 / 直接撰写提示词") &&
              chatLabel(L"描述您的目标，输入 @ 添加媒体，输入 / 以直接撰写提示词") &&
              !chatLabel(L"描述您的目标，输入 @ 添加媒体，输入 / 直接撰写提示词示例") &&
              !promptLabel(L"描述您的目标，输入 @ 添加媒体，输入 / 直接撰写提示词"), "CONTROL");
      require(chatLabel(L"請說明目標，輸入 @ 可新增媒體，輸入 / 可直接輸入提示詞") &&
              !promptLabel(L"請說明目標，輸入 @ 可新增媒體，輸入 / 可直接輸入提示詞") &&
              directLabel(L"描述影片") && promptLabel(L"請說明圖片") && promptLabel(L"您想創作什麼？") &&
              generateButton(L"開始生成") && createButton(L"新建專案") &&
              ownSlash(L"/\n") && !ownSlash(L"/draft"), "CONTROL");
      Node control{};
      control.enabled = true;
      control.type = UIA_ButtonControlTypeId;
      control.name = L"設定觸發條件";
      require(permittedPress(control, Route::Project) && !permittedPress(control, Route::Home), "CONTROL");
      control.name = L"設定";
      require(!permittedPress(control, Route::Project), "CONTROL");
      control.type = UIA_ComboBoxControlTypeId;
      control.name = L"選取模型系列";
      require(permittedPress(control, Route::Project) && !permittedPress(control, Route::Home), "CONTROL");
      const Browser chrome{L"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",false};
      const Browser edge{L"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",true};
      const vector<Browser> both{chrome,edge}, edgeOnly{edge};
      require(matchBrowser(both,chrome.exe.c_str()) == &both[0] &&
              matchBrowser(both,edge.exe.c_str()) == &both[1] &&
              matchBrowser(edgeOnly,edge.exe.c_str()) == &edgeOnly[0] &&
              !matchBrowser(edgeOnly,chrome.exe.c_str()) && !matchBrowser(both,L"C:\\Temp\\msedge.exe") &&
              !Desktop::ordinary(L"Flow - InPrivate - Microsoft Edge") && !Desktop::ordinary(L"Flow - Incognito") &&
              Desktop::ordinary(L"Google Flow - Microsoft Edge") && internalBrowserUrl(L"edge://sidebar/") &&
              internalBrowserUrl(L"EDGE-UNTRUSTED://copilot/") && internalBrowserUrl(L"chrome://newtab-footer/") &&
              !internalBrowserUrl(L"https://example.org/edge://") && !internalBrowserUrl(L"https://flow.google.com/") &&
              directLabel(L"请描述图片内容") && directLabel(L"请描述视频内容") && !directLabel(L"请描述图片内容示例"), "CONTROL");
      wchar_t tmpDir[MAX_PATH]{};
      const DWORD tmpLen = GetTempPathW(MAX_PATH, tmpDir);
      require(tmpLen > 0 && tmpLen < MAX_PATH && allowedSaveDir(wstring(tmpDir, tmpLen)) &&
              !allowedSaveDir(L"C:\\__craft_flow_missing_dir__") && !allowedSaveDir(L"relative\\path"), "INPUT");
      Automation automation;
      reply("{\"ok\":true}");
      return 0;
    }
    Provider provider;
    char line[65540];
    while (std::fgets(line, sizeof(line), stdin)) {
      string message(line);
      if (message.empty() || message.back() != '\n') return 2;
      message.pop_back();
      if (!message.empty() && message.back() == '\r') message.pop_back();
      try { reply(dispatch(provider,message)); }
      catch (const Failure &error) { reply(string("{\"error\":\"") + error.code + "\"}"); }
      catch (...) { reply("{\"error\":\"PAGE\"}"); }
    }
    return 0;
  } catch (...) {
    reply("{\"error\":\"PAGE\"}");
    return 1;
  }
}
