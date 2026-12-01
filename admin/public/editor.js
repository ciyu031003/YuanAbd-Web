/* admin/public/editor.js — 编辑器页交互（零依赖，渐进增强）
   元素缺失即跳过；CSP 允许 'self' 脚本，因此以独立文件引入而非内联。 */
(function () {
  "use strict";

  /* ---------------- sources 可增删条目 ---------------- */
  var addBtn = document.getElementById("src-add");
  var list = document.getElementById("src-list");
  var tpl = document.getElementById("src-type-options");

  function nextIndex() {
    var max = -1;
    if (list) {
      Array.prototype.forEach.call(list.querySelectorAll('input[name^="src_title_"]'), function (el) {
        var m = /src_title_(\d+)/.exec(el.name);
        if (m) max = Math.max(max, parseInt(m[1], 10));
      });
    }
    return max + 1;
  }
  function rowHtml() {
    var opts = tpl ? tpl.innerHTML : '<option value="">（无）</option>';
    var i = nextIndex();
    var no = i + 1;
    return '<div class="row src-row" style="margin-bottom:8px">' +
      '<input type="text" name="src_title_' + i + '" aria-label="参考资料 ' + no + ' 标题（必填）" placeholder="标题（必填）" style="flex:2">' +
      '<input type="text" name="src_url_' + i + '" aria-label="参考资料 ' + no + ' URL（必填）" placeholder="https://…（必填）" style="flex:3">' +
      '<select name="src_type_' + i + '" aria-label="参考资料 ' + no + ' 类型" style="flex:1">' + opts + '</select>' +
      '<button class="btn btn--sm" type="button" data-src-remove aria-label="删除第 ' + no + ' 条参考资料">删除</button></div>';
  }
  if (addBtn && list) {
    addBtn.addEventListener("click", function () {
      list.insertAdjacentHTML("beforeend", rowHtml());
    });
    list.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-src-remove]");
      if (!btn) return;
      var row = btn.closest(".src-row");
      if (row) row.remove();
    });
  }

  /* ---------------- 领域联动分类 ---------------- */
  var domSel = document.getElementById("domain");
  var catSel = document.getElementById("category");
  if (domSel && catSel) {
    var sync = function () {
      var v = domSel.value;
      Array.prototype.forEach.call(catSel.options, function (o) {
        if (!o.value) return;
        o.hidden = o.getAttribute("data-dom") !== v;
      });
      var sel = catSel.selectedOptions[0];
      if (sel && sel.hidden) catSel.value = "";
    };
    domSel.addEventListener("change", sync);
    sync();
  }

  /* ---------------- 标题 → URL 标识（slug）自动生成 ----------------
     第一次写文章的人不知道 slug 是什么；标题是中文时又无法直接音译。
     规则：标题里有足够 ASCII 字符就转成 kebab-case；纯中文标题生成
     fix-YYYYMMDD-随机4位，保证可发布、可改。用户手动改过 slug 后不再自动覆盖。 */
  var titleEl = document.getElementById("title");
  var slugEl = document.getElementById("slug");
  var slugTouched = false;

  function autoSlug(title) {
    var ascii = String(title || "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    if (ascii.length >= 3) return ascii;
    var d = new Date();
    var p = function (n) { return ("0" + n).slice(-2); };
    var rnd = Math.random().toString(36).slice(2, 6);
    return "fix-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + rnd;
  }
  if (titleEl && slugEl && !slugEl.readOnly) {
    slugEl.addEventListener("input", function () { slugTouched = true; updateWritebar(); });
    titleEl.addEventListener("input", function () {
      if (slugTouched || slugEl.value) return;
      slugEl.value = autoSlug(titleEl.value);
      updateWritebar();
    });
  }

  /* ---------------- 底部操作条：实时提示还差几项必填 ---------------- */
  var wbHint = document.getElementById("writebar-hint");
  function updateWritebar() {
    if (!wbHint) return;
    var missing = [], els = {
      title: document.getElementById("title"), slug: document.getElementById("slug"),
      domain: document.getElementById("domain"), category: document.getElementById("category")
    };
    var label = { title: "标题", slug: "URL 标识", domain: "领域", category: "分类" };
    Object.keys(els).forEach(function (k) {
      var el = els[k];
      if (el && !String(el.value || "").trim()) missing.push(label[k]);
    });
    var srcInputs = document.querySelectorAll('[name^="src_title_"]');
    var hasSrc = false;
    Array.prototype.forEach.call(srcInputs, function (i) { if (String(i.value || "").trim()) hasSrc = true; });
    if (!hasSrc) missing.push("参考资料");
    if (missing.length) {
      wbHint.textContent = "还差 " + missing.length + " 项必填：" + missing.join("、");
    } else {
      wbHint.textContent = "必填项已齐全，可以保存并提交审核";
    }
  }
  /* ---------------- 右侧发布前检查：随填写实时更新 ----------------
     服务端渲染时字段还是空的，清单会一直显示红色「填写标题」；
     这里按同一套规则在前端重算，让清单和底部提示保持一致（最终校验仍在服务端）。 */
  var GLYPH = { ok: "✓", warn: "!", bad: "✕" };
  function splitCount(v) { return String(v || "").split(/[,，、]/).filter(function (x) { return x.trim(); }).length; }
  function refreshChecklist() {
    var box = document.getElementById("publish-check");
    if (!box) return;
    var val = function (id) { var el = document.getElementById(id); return el ? String(el.value || "").trim() : ""; };
    var bodyVal = ta ? ta.value : "";
    var srcCount = 0;
    Array.prototype.forEach.call(document.querySelectorAll('[name^="src_title_"]'), function (el) {
      if (String(el.value || "").trim()) srcCount++;
    });
    function sectionOk(names) {
      return names.some(function (n) { return bodyVal.indexOf("## " + n) >= 0; });
    }
    var states = {
      title: val("title") ? "ok" : "bad",
      slug: val("slug") ? "ok" : "bad",
      domain: (val("domain") && val("category")) ? "ok" : "bad",
      risk: val("risk") ? "ok" : "bad",
      symptoms: splitCount(val("symptoms")) >= 3 ? "ok" : "warn",
      keywords: splitCount(val("keywords")) >= 5 ? "ok" : "warn",
      aliases: splitCount(val("aliases")) >= 2 ? "ok" : "warn",
      related: splitCount(val("related")) >= 2 ? "ok" : "warn",
      "src-list": srcCount >= 1 ? "ok" : "bad",
      body: (sectionOk(["一句话结论", "快速概览"]) && sectionOk(["分步骤"])) ? "ok" : "bad"
    };
    var bad = 0, warn = 0;
    Array.prototype.forEach.call(box.querySelectorAll("[data-chk]"), function (li) {
      var key = li.getAttribute("data-chk");
      var st = states[key] || (li.className.indexOf("check--warn") >= 0 ? "warn" : "ok");
      li.className = "check--" + st;
      if (st === "bad") bad++; else if (st === "warn") warn++;
      var ic = li.querySelector(".check__ic");
      if (ic) { ic.innerHTML = ""; ic.textContent = GLYPH[st]; }
    });
    var alert = box.querySelector(".alert");
    if (alert) {
      if (bad) {
        alert.className = "alert alert--err";
        alert.style.marginBottom = "12px";
        alert.textContent = "有 " + bad + " 项必须修复，否则构建会失败";
      } else if (warn) {
        alert.className = "alert alert--warn";
        alert.style.marginBottom = "12px";
        alert.textContent = "有 " + warn + " 项建议完善（不阻塞发布）";
      } else {
        alert.className = "alert alert--ok";
        alert.style.marginBottom = "12px";
        alert.textContent = "全部检查通过";
      }
    }
  }

  if (document.getElementById("writebar")) document.body.classList.add("has-writebar");

  var editorForm = document.getElementById("editor");

  /* 新建文章：把「正文」组提到「核心信息」之前 —— 第一次写的人先看到写作区，
     标题/领域/分类等元信息放到下面，发布前再补。已有文章保持原顺序（先改标题/分类）。 */
  if (editorForm && /\/articles\/new$/.test(editorForm.getAttribute("action") || "")) {
    var bodyGrp = document.querySelector(".grp--body");
    var coreGrp = document.querySelector(".grp--core");
    if (bodyGrp && coreGrp && bodyGrp.parentNode === coreGrp.parentNode) {
      bodyGrp.parentNode.insertBefore(bodyGrp, coreGrp);
      bodyGrp.setAttribute("open", "");
      var bodyTa = document.getElementById("body");
      if (bodyTa) {
        setTimeout(function () {
          try {
            bodyTa.focus({ preventScroll: true });
            bodyTa.setSelectionRange(bodyTa.value.length, bodyTa.value.length);
          } catch (e) {}
        }, 80);
      }
    }
  }
  if (editorForm) {
    editorForm.addEventListener("input", function () { updateWritebar(); refreshChecklist(); });
    editorForm.addEventListener("change", function () { updateWritebar(); refreshChecklist(); });
    updateWritebar();
    refreshChecklist();
  }

  /* ---------------- 正文：段落导航 + 字数统计 ---------------- */
  var ta = document.querySelector("[data-toc-source]");
  var toc = document.getElementById("toc");
  var wc = document.getElementById("wc");

  function renderToc() {
    if (!ta) return;
    var lines = ta.value.split(/\r?\n/);
    var items = [];
    for (var i = 0; i < lines.length; i++) {
      var m = /^##\s+(.+?)\s*$/.exec(lines[i]);
      if (m) items.push({ title: m[1], line: i });
    }
    if (wc) {
      var text = ta.value.replace(/\s/g, "");
      wc.textContent = "正文 " + text.length + " 字 / " + ta.value.split(/\r?\n/).length + " 行";
      /* 预计阅读时长：中文按 400 字/分钟（与站内文章的口吻一致） */
      var rt = document.getElementById("rt");
      if (rt) rt.textContent = text.length ? "约 " + Math.max(1, Math.round(text.length / 400)) + " 分钟读完" : "";
    }
    var focusList = document.getElementById("fx-focus-toc-list");
    if (focusList) {
      focusList.innerHTML = items.length
        ? items.map(function (it) {
            return '<li><a href="#" data-line="' + it.line + '">' + it.title.replace(/[<>&]/g, "") + "</a></li>";
          }).join("")
        : '<li class="muted">还没有「## 段落」</li>';
    }
    if (!toc) return;
    if (!items.length) { toc.innerHTML = '<li class="muted">正文里还没有「## 段落」</li>'; return; }
    toc.innerHTML = items.map(function (it) {
      return '<li><a href="#" data-line="' + it.line + '">' + it.title.replace(/[<>&]/g, "") + "</a></li>";
    }).join("");
  }

  function jumpToBodyLine(a) {
    if (!a || !ta) return;
    var target = parseInt(a.getAttribute("data-line"), 10);
    var lines = ta.value.split(/\r?\n/);
    var pos = 0;
    for (var i = 0; i < target && i < lines.length; i++) pos += lines[i].length + 1;
    ta.focus();
    ta.setSelectionRange(pos, pos);
    var lh = parseFloat(getComputedStyle(ta).lineHeight) || 22;
    ta.scrollTop = Math.max(0, target * lh - lh * 3);
  }
  if (toc) {
    toc.addEventListener("click", function (e) {
      var a = e.target.closest("a[data-line]");
      if (!a) return;
      e.preventDefault();
      jumpToBodyLine(a);
    });
  }
  var focusToc = document.getElementById("fx-focus-toc");
  if (focusToc) {
    focusToc.addEventListener("click", function (e) {
      var a = e.target.closest("a[data-line]");
      if (!a) return;
      e.preventDefault();
      jumpToBodyLine(a);
    });
  }

  if (ta) {
    var timer = null;
    ta.addEventListener("input", function () {
      if (timer) clearTimeout(timer);
      timer = setTimeout(renderToc, 250);
    });
    renderToc();
  }

  /* ---------------- 检查清单：点击跳转到对应字段 ---------------- */
  document.addEventListener("click", function (e) {
    var a = e.target.closest("[data-jump]");
    if (!a) return;
    var id = a.getAttribute("data-jump");
    var el = document.getElementById(id) || document.getElementById("f-" + id);
    if (!el) return;
    e.preventDefault();
    var det = el.closest("details");
    if (det) det.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (el.focus) { try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); } }
    var box = el.closest(".field") || el;
    box.style.transition = "background .2s";
    /* 原先是 var(--brand-weak)，但这个变量在样式表里从未定义，
       导致「点检查项跳转并高亮字段」静默失效（背景被置为无效值）。
       改用页面主色浅底 --pg-s，高亮同时跟随当前页面的撞色。 */
    box.style.background = "var(--pg-s)";
    setTimeout(function () { box.style.background = ""; }, 900);
  });

  /* ---------------- 快捷键：Ctrl/Cmd+S 保存 ---------------- */
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      var form = document.getElementById("editor");
      if (!form) return;
      e.preventDefault();
      var btn = form.querySelector('button[name="action"][value="save"]');
      if (btn) btn.click();
    }
  });

  /* ---------------- 正文：插入骨架 / 插入图片 / 粘贴上传 ----------------
     注意：只保留真实存在的控件。旧代码里还有一个 [data-insert-image] 分支，
     但模板中从来没有这个属性（图片按钮用的是 [data-upload-image]），
     整段逻辑（两个 window.prompt）是永远执行不到的死代码，已删除。 */
  var skeletonBtn = document.querySelector("[data-insert-skeleton]");

  function insertAtCursor(text) {
    if (!ta) return;
    var s = ta.selectionStart, e = ta.selectionEnd;
    ta.value = ta.value.slice(0, s) + text + ta.value.slice(e);
    ta.selectionStart = ta.selectionEnd = s + text.length;
    ta.focus();
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }

  var SKELETON = [
    "## 一句话结论", "", "", "",
    "## 30 秒快速排查", "", "1. ", "",
    "## 适用 / 不适用", "", "**适用：**", "", "- ", "", "**不适用：**", "", "- ", "",
    "## 开始前确认", "", "- [ ] ", "",
    "## 分步骤", "", "### 步骤 1：", "", "**目的**：", "", "**操作**：", "", "**预期结果**：", "", "**失败怎么办**：", "",
    "## 怎么确认修好了", "", "1. ", "",
    "## 还是不行？", "", "", "",
    "## 预防", "", "1. ", "",
    "## 更新日志", "", "| 日期 | 版本 | 变更 | 作者 |", "|---|---|---|---|",
    "| " + new Date().toISOString().slice(0, 10) + " | 1.0 | 初版 |  |", ""
  ].join("\n");

  if (skeletonBtn) {
    skeletonBtn.addEventListener("click", function () {
      if (ta && ta.value.trim()) {
        if (!confirm("正文里已有内容，插入骨架会追加到末尾。继续？")) return;
        insertAtCursor("\n\n" + SKELETON);
      } else {
        insertAtCursor(SKELETON);
      }
      if (typeof renderToc === "function") renderToc();
    });
  }

  /* ---------------- 图片：上传 → 立即插入 Markdown ----------------
     上一版上传成功后只提示「去媒体库复制路径」，多两步且容易漏。
     现在服务端在 X-FX-JSON: 1 时返回 relPath，前端直接插到光标处。 */
  var uploadEndpoint = document.body.getAttribute("data-upload-endpoint");
  var pageCsrf = document.body.getAttribute("data-csrf");
  var imgFile = document.getElementById("fx-img-file");
  var uploadBtn = document.querySelector("[data-upload-image]");

  function note(msg, kind, action) {
    var el = document.getElementById("fx-upload-note");
    if (!el) {
      el = document.createElement("div");
      el.id = "fx-upload-note";
      el.style.cssText = "position:fixed;right:18px;bottom:58px;z-index:99;padding:9px 14px;border-radius:10px;" +
        "font-size:12.5px;font-weight:600;box-shadow:0 10px 30px -12px rgba(0,0,0,.4);transition:opacity .3s;max-width:340px;" +
        "display:flex;align-items:center;gap:10px";
      document.body.appendChild(el);
    }
    el.innerHTML = "";
    var text = document.createElement("span");
    text.textContent = msg;
    el.appendChild(text);
    if (action) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = action.label;
      btn.style.cssText = "flex:none;border:0;border-radius:7px;padding:4px 9px;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer;" +
        "background:rgba(255,255,255,.55);color:inherit";
      btn.addEventListener("click", function () {
        el.style.opacity = "0";
        action.fn();
      });
      el.appendChild(btn);
    }
    el.style.background = kind === "err" ? "var(--warn-weak)" : "var(--ok-weak)";
    el.style.color = kind === "err" ? "var(--warn)" : "var(--ok)";
    el.style.opacity = "1";
    clearTimeout(note._t);
    note._t = setTimeout(function () { el.style.opacity = "0"; }, action ? 6000 : 3200);
  }

  /* 媒体路径：服务端返回 relPath = "media/<file>.png"（站点 /fixboxs/ 下）。
     文章页在 /fixboxs/fix/<slug>.html，因此正文里必须写 ../media/<file>.png，
     否则线上会解析成 /fixboxs/fix/media/... 而 404。
     预览/缩略图则走后台自己的 /media/<file>（与本站同源，CSP img-src 'self' 可加载）。 */
  function mediaPaths(relPath) {
    var name = String(relPath || "").replace(/^\.?\/?(?:fixboxs\/)?media\//, "");
    return { file: name, md: "../media/" + name, view: "/media/" + name };
  }

  /* ---------------- 正文图片清单：图注 / 来源 / 排序 ----------------
     公众号式图片说明：每张图可以补「图注」（图片下方）与「来源」（图片来源），
     对应 Markdown：![alt](../media/x.png "来源") + 下一行图注。
     清单按正文出现顺序列出，可上移/下移或拖拽排序；标题图标取自 Lucide 数据模板。 */
  var iconSet = document.getElementById("fx-ui-icons");
  function uiIcon(name) {
    if (!iconSet || !iconSet.content) return "";
    var span = iconSet.content.querySelector('[data-icon="' + name + '"]');
    var svg = span && span.querySelector("svg");
    return svg ? svg.outerHTML : "";
  }

  var IMG_LINE_RE = /^\s*!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/;
  function isBlockStart(line) {
    return /^(#{1,4}\s|\s*[-*+]\s|\s*\d+[.)]\s|\s*>|\s*\||\s*!\[|\s*\$\$)/.test(String(line || ""));
  }
  function localName(src) {
    var mm = /(?:^|\/)media\/([^)\s]+)$/.exec(String(src || ""));
    return mm ? mm[1] : "";
  }
  function imageBlocks() {
    var lines = String(ta ? ta.value : "").split("\n");
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(IMG_LINE_RE);
      if (!m) continue;
      var caption = "", capLine = -1;
      if (i + 1 < lines.length) {
        var nxt = lines[i + 1];
        if (nxt.trim() && !isBlockStart(nxt)) { caption = nxt.trim(); capLine = i + 1; }
      }
      var end = capLine > 0 ? capLine + 1 : i + 1;
      out.push({ start: i, end: end, alt: m[1], src: m[2], source: m[3] || "",
        caption: caption, lines: lines.slice(i, end) });
    }
    return out;
  }
  function findImageIndexByPath(path) {
    var blocks = imageBlocks();
    for (var i = 0; i < blocks.length; i++) if (blocks[i].src === path) return i;
    return -1;
  }

  function refreshUploadChips() {
    var host = document.getElementById("fx-uploads");
    if (!host || !ta) return;
    host.innerHTML = "";
    var blocks = imageBlocks();
    blocks.forEach(function (b, idx) {
      if (!localName(b.src)) return;
      var card = document.createElement("div");
      card.className = "fx-up";
      card.setAttribute("data-idx", String(idx));
      card.setAttribute("draggable", "true");
      var main = document.createElement("a");
      main.className = "fx-up__main";
      main.href = "/media/" + localName(b.src);
      main.target = "_blank";
      main.rel = "noopener";
      main.title = "打开原图：" + b.src;
      var img = document.createElement("img");
      img.src = "/media/" + localName(b.src);
      img.alt = b.alt || "";
      img.loading = "lazy";
      img.decoding = "async";
      var code = document.createElement("code");
      code.textContent = b.src;
      main.appendChild(img);
      main.appendChild(code);
      var meta = document.createElement("span");
      meta.className = "fx-up__meta";
      meta.textContent = (b.caption || b.source)
        ? [b.caption, b.source ? "来源：" + b.source : ""].filter(Boolean).join(" · ")
        : "可补充图注 / 来源";
      var acts = document.createElement("span");
      acts.className = "fx-up__acts";
      function mkBtn(kind, label, iconName, disabled, cls) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "fx-up__btn" + (cls ? " " + cls : "");
        btn.setAttribute("data-img-" + kind, String(idx));
        btn.title = label;
        btn.setAttribute("aria-label", label);
        btn.innerHTML = uiIcon(iconName);
        btn.disabled = !!disabled;
        return btn;
      }
      acts.appendChild(mkBtn("edit", "编辑图注与来源", "pen"));
      acts.appendChild(mkBtn("up", "上移", "up", idx === 0, "fx-up__btn--up"));
      acts.appendChild(mkBtn("down", "下移", "down", idx === blocks.length - 1));
      card.appendChild(main);
      card.appendChild(meta);
      card.appendChild(acts);
      host.appendChild(card);
    });
    host.hidden = !host.children.length;
  }

  /* 用占位符重排 image block：只移动图片块（图片行 + 图注行），其余段落保持原位 */
  function rewriteBlocks(mutator) {
    var blocks = imageBlocks();
    if (!blocks.length || !ta) return;
    var lines = ta.value.split("\n");
    var tokens = blocks.map(function (_, i) { return "\u0000FXI" + i + "\u0000"; });
    for (var i = blocks.length - 1; i >= 0; i--) {
      lines.splice(blocks[i].start, blocks[i].end - blocks[i].start, tokens[i]);
    }
    mutator(blocks, lines, tokens);
    var payload = {};
    blocks.forEach(function (b, i) { payload[tokens[i]] = b.lines; });
    var out = [];
    lines.forEach(function (line) {
      if (payload[line]) out.push.apply(out, payload[line]);
      else out.push(line);
    });
    ta.value = out.join("\n");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    refreshUploadChips();
  }
  function swapImages(a, b) {
    if (a === b) return;
    rewriteBlocks(function (blocks, lines, tokens) {
      var ia = lines.indexOf(tokens[a]), ib = lines.indexOf(tokens[b]);
      if (ia < 0 || ib < 0) return;
      lines[ia] = tokens[b];
      lines[ib] = tokens[a];
    });
  }
  function moveImage(from, to) {
    if (from === to) return;
    if (Math.abs(from - to) === 1) { swapImages(from, to); return; }
    rewriteBlocks(function (blocks, lines, tokens) {
      var ia = lines.indexOf(tokens[from]);
      if (ia < 0) return;
      lines.splice(ia, 1);
      var ib = lines.indexOf(tokens[to]);
      if (ib < 0) ib = lines.length;
      lines.splice(ib, 0, tokens[from]);
    });
  }

  /* 拖拽排序：拖到目标卡片的「上半 / 下半」决定插入到它前面还是后面，
     并显示一条插入位置指示线（.drop-before / .drop-after）。 */
  function clearDropMarks(host) {
    Array.prototype.forEach.call(host.querySelectorAll(".fx-up"), function (x) {
      x.classList.remove("is-over", "drop-before", "drop-after");
    });
  }
  function moveImageTo(from, to, after) {
    if (from === to) return;
    if (Math.abs(from - to) === 1) { swapImages(from, to); return; }
    rewriteBlocks(function (blocks, lines, tokens) {
      var ia = lines.indexOf(tokens[from]);
      if (ia < 0) return;
      lines.splice(ia, 1);
      var ib = lines.indexOf(tokens[to]);
      if (ib < 0) ib = lines.length - 1;
      lines.splice(after ? ib + 1 : ib, 0, tokens[from]);
    });
  }
  (function bindImageDnD() {
    var host = document.getElementById("fx-uploads");
    if (!host) return;
    var dragIdx = -1;
    var autoTimer = null, autoSpeed = 0;
    function stopAutoScroll() {
      if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
      autoSpeed = 0;
    }
    host.addEventListener("dragstart", function (e) {
      var card = e.target.closest(".fx-up");
      if (!card) return;
      dragIdx = Number(card.getAttribute("data-idx"));
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", String(dragIdx)); } catch (err) {}
      card.classList.add("is-drag");
    });
    host.addEventListener("dragover", function (e) {
      if (dragIdx < 0) return;
      e.preventDefault();
      var card = e.target.closest(".fx-up");
      if (!card) return;
      var rect = card.getBoundingClientRect();
      var after = e.clientY > rect.top + rect.height / 2;
      clearDropMarks(host);
      card.classList.add("is-over", after ? "drop-after" : "drop-before");
      /* 靠近视口上下边缘时自动滚动，长清单拖拽不用手动滚 */
      var sp = e.clientY < 90 ? -14 : (e.clientY > window.innerHeight - 90 ? 14 : 0);
      if (sp === 0) { stopAutoScroll(); }
      else if (sp !== autoSpeed) {
        stopAutoScroll();
        autoSpeed = sp;
        autoTimer = setInterval(function () { window.scrollBy(0, autoSpeed); }, 24);
      }
    });
    host.addEventListener("dragleave", function (e) {
      if (e.target === host) clearDropMarks(host);
    });
    host.addEventListener("drop", function (e) {
      if (dragIdx < 0) return;
      e.preventDefault();
      var card = e.target.closest(".fx-up");
      if (!card) { clearDropMarks(host); dragIdx = -1; return; }
      var after = card.classList.contains("drop-after");
      var to = Number(card.getAttribute("data-idx"));
      var from = dragIdx;
      dragIdx = -1;
      clearDropMarks(host);
      stopAutoScroll();
      moveImageTo(from, to, after);
    });
    host.addEventListener("dragend", function () {
      dragIdx = -1;
      clearDropMarks(host);
      stopAutoScroll();
      Array.prototype.forEach.call(host.querySelectorAll(".fx-up"), function (x) { x.classList.remove("is-drag"); });
    });
    /* 点缩略图：先放大查看，再决定是否编辑说明（不再直接跳走） */
    host.addEventListener("click", function (e) {
      var main = e.target.closest(".fx-up__main");
      if (!main) return;
      e.preventDefault();
      var card = main.closest(".fx-up");
      if (!card) return;
      openImageView(Number(card.getAttribute("data-idx")));
    });
  })();

  /* 图片放大查看 */
  var imgViewDlg = document.getElementById("fx-img-view");
  var imgViewIdx = -1;
  function openImageView(idx) {
    if (!imgViewDlg) return;
    var b = imageBlocks()[idx];
    if (!b) return;
    imgViewIdx = idx;
    var img = document.getElementById("fx-img-view-img");
    var name = localName(b.src);
    img.src = "/media/" + name;
    img.alt = b.alt || "";
    document.getElementById("fx-img-view-meta").textContent =
      [b.caption || "（还没有图注）", b.source ? "来源：" + b.source : ""].filter(Boolean).join(" · ");
    var pathEl = document.getElementById("fx-img-view-path");
    pathEl.textContent = "图片路径：" + b.src;
    fetch("/media/" + name, { method: "HEAD" }).then(function (r) {
      var n = Number(r.headers.get("content-length") || 0);
      if (n > 0) pathEl.textContent += " · 大小：" + (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.round(n / 1024) + " KB");
    }).catch(function () {});
    var open = document.getElementById("fx-img-view-open");
    if (open) open.href = "/media/" + name;
    imgViewDlg.showModal();
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-img-view-close]")) { if (imgViewDlg) imgViewDlg.close(); return; }
    if (e.target.closest("[data-img-view-edit]")) {
      if (imgViewDlg) imgViewDlg.close();
      openImageMeta(imgViewIdx);
    }
  });
  if (imgViewDlg) imgViewDlg.addEventListener("click", function (e) { if (e.target === imgViewDlg) imgViewDlg.close(); });

  /* 图注 / 来源编辑弹层 */
  var imgMetaDlg = document.getElementById("fx-img-meta");
  var imgMetaIdx = -1;
  function openImageMeta(idx) {
    if (!imgMetaDlg) return;
    var b = imageBlocks()[idx];
    if (!b) return;
    imgMetaIdx = idx;
    document.getElementById("fx-img-alt").value = b.alt || "";
    document.getElementById("fx-img-caption").value = b.caption || "";
    document.getElementById("fx-img-source").value = b.source || "";
    document.getElementById("fx-img-path").textContent = "图片路径：" + b.src;
    imgMetaDlg.showModal();
    setTimeout(function () { document.getElementById("fx-img-caption").focus(); }, 30);
  }
  function saveImageMeta() {
    if (!ta || imgMetaIdx < 0) return;
    var blocks = imageBlocks();
    var b = blocks[imgMetaIdx];
    if (!b) { if (imgMetaDlg) imgMetaDlg.close(); return; }
    var alt = String(document.getElementById("fx-img-alt").value || "").replace(/[\[\]]/g, "").trim();
    var caption = String(document.getElementById("fx-img-caption").value || "").trim();
    var source = String(document.getElementById("fx-img-source").value || "").replace(/"/g, "").trim();
    if (!alt) { document.getElementById("fx-img-alt").focus(); return; }
    var imgLine = "![" + alt + "](" + b.src + (source ? ' "' + source + '"' : "") + ")";
    var payload = [imgLine];
    if (caption) payload.push(caption);
    var lines = ta.value.split("\n");
    lines.splice(b.start, b.end - b.start, ...payload);
    ta.value = lines.join("\n");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    refreshUploadChips();
    imgMetaDlg.close();
    note("图片说明已更新");
  }
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-img-edit],[data-img-up],[data-img-down],[data-img-meta-close],[data-img-meta-save]");
    if (!btn) return;
    if (btn.hasAttribute("data-img-meta-close")) { if (imgMetaDlg) imgMetaDlg.close(); return; }
    if (btn.hasAttribute("data-img-meta-save")) { saveImageMeta(); return; }
    if (btn.hasAttribute("data-img-edit")) { openImageMeta(Number(btn.getAttribute("data-img-edit"))); return; }
    var idx = Number(btn.getAttribute("data-img-up") || btn.getAttribute("data-img-down"));
    if (btn.hasAttribute("data-img-up")) moveImage(idx, idx - 1);
    else moveImage(idx, idx + 1);
  });
  if (imgMetaDlg) imgMetaDlg.addEventListener("click", function (e) { if (e.target === imgMetaDlg) imgMetaDlg.close(); });

  /* 图片压缩强度：高清 / 标准 / 省流，存在本机 */
  var COMPRESS_KEY = "fx-compress-preset";
  var COMPRESS_PRESETS = {
    high: { max: 2000, q: 0.92, label: "高清" },
    standard: { max: 1600, q: 0.85, label: "标准" },
    light: { max: 1280, q: 0.72, label: "省流" }
  };
  function compressPreset() {
    try {
      var v = localStorage.getItem(COMPRESS_KEY);
      if (COMPRESS_PRESETS[v]) return COMPRESS_PRESETS[v];
    } catch (e) {}
    return COMPRESS_PRESETS.standard;
  }
  (function bindCompressSelect() {
    var sel = document.getElementById("fx-compress-preset");
    if (!sel) return;
    try { var saved = localStorage.getItem(COMPRESS_KEY); if (COMPRESS_PRESETS[saved]) sel.value = saved; } catch (e) {}
    sel.addEventListener("change", function () {
      try { localStorage.setItem(COMPRESS_KEY, sel.value); } catch (e) {}
      var p = COMPRESS_PRESETS[sel.value] || COMPRESS_PRESETS.standard;
      note("图片压缩：" + p.label + "（最长边 " + p.max + "px）");
    });
  })();

  /* 上传队列状态：同一时间只允许一批，进度条上可取消 */
  var uploadState = null;
  var uploadCancelBtn = document.querySelector("[data-upload-cancel]");
  if (uploadCancelBtn) {
    uploadCancelBtn.addEventListener("click", function () {
      if (uploadState) {
        uploadState.cancelled = true;
        uploadCancelBtn.disabled = true;
        uploadCancelBtn.textContent = "正在取消…";
      }
    });
  }

  /* 大图上传前在浏览器里压缩：按压缩强度设置最长边与 WebP 质量。
     手机截图常见 3–8MB，压缩后通常几百 KB，文章体积和加载速度都会好很多。 */
  function compressImage(file) {
    if (!file || !/^image\/(jpeg|png|webp)$/i.test(file.type || "")) return Promise.resolve({ file: file, saved: 0 });
    if (file.size <= 1.2 * 1024 * 1024) return Promise.resolve({ file: file, saved: 0 });
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var preset = compressPreset();
          var max = preset.max;
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var scale = Math.min(1, max / Math.max(w, h));
          var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
          var c = document.createElement("canvas");
          c.width = cw; c.height = ch;
          c.getContext("2d").drawImage(img, 0, 0, cw, ch);
          c.toBlob(function (blob) {
            URL.revokeObjectURL(url);
            if (!blob || blob.size >= file.size) { resolve({ file: file, saved: 0 }); return; }
            var name = file.name.replace(/\.(png|jpe?g|webp)$/i, "") + ".webp";
            var nf = new File([blob], name, { type: "image/webp" });
            resolve({ file: nf, saved: file.size - nf.size, original: file.size });
          }, "image/webp", compressPreset().q);
        } catch (e) {
          URL.revokeObjectURL(url);
          resolve({ file: file, saved: 0 });
        }
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve({ file: file, saved: 0 }); };
      img.src = url;
    });
  }

  function uploadRaw(file, alt) {
    var fd = new FormData();
    fd.append("_csrf", pageCsrf || "");
    fd.append("alt", alt);
    fd.append("desensitized", "1");
    fd.append("file", file, file.name);
    return fetch(uploadEndpoint, {
      method: "POST", body: fd, credentials: "same-origin",
      headers: { "X-FX-JSON": "1" }
    })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) throw new Error((j && j.error) || "上传失败");
        return mediaPaths(j.relPath);
      });
  }

  /* 批量上传：顺序上传 + 进度条 + 失败项可重试 */
  function uploadFiles(files, source, presetAlt) {
    if (!uploadEndpoint || !ta) return;
    var list = Array.prototype.slice.call(files || []).filter(function (f) {
      return f && /^image\//.test(f.type || "");
    });
    if (!list.length) return;
    if (uploadState) { note("正在上传，请等当前批次完成或点取消", "err"); return; }
    var altBase = presetAlt;
    if (altBase === undefined) {
      altBase = window.prompt(list.length > 1
        ? "这批图片用来做什么？（alt 文本前缀，可留空）"
        : "这张图说明什么？（alt 文本，必填）", "");
      if (list.length === 1 && !altBase) { note("必须填写 alt 文本才能上传", "err"); return; }
      if (list.length > 1 && altBase === null) return;
    }
    var altFor = function (i) {
      return list.length === 1 ? (altBase || "") : ((altBase ? altBase + " " : "") + (i + 1));
    };
    var bar = document.getElementById("fx-upload-progress");
    function barText(t, pct) {
      if (!bar) return;
      bar.hidden = false;
      bar.querySelector(".fx-upbar__t").textContent = t;
      bar.querySelector(".fx-upbar__track i").style.width = pct + "%";
    }
    var done = 0, okItems = [], failed = [], savedTotal = 0;
    var state = uploadState = { cancelled: false };
    if (uploadCancelBtn) {
      uploadCancelBtn.hidden = false;
      uploadCancelBtn.disabled = false;
      uploadCancelBtn.textContent = "取消";
    }
    function resetBar() {
      uploadState = null;
      if (uploadCancelBtn) { uploadCancelBtn.hidden = true; uploadCancelBtn.disabled = false; uploadCancelBtn.textContent = "取消"; }
    }
    function finish(label) {
      if (okItems.length) {
        insertAtCursor("\n" + okItems.map(function (it) { return "![" + it.alt + "](" + it.md + ")"; }).join("\n\n") + "\n");
        refreshUploadChips();
      }
      barText(label + (okItems.length ? "（已完成 " + okItems.length + "/" + list.length + " 张）" : ""), 100);
      setTimeout(function () { if (bar) bar.hidden = true; }, 1400);
      resetBar();
      if (state.cancelled) {
        note("已取消上传" + (okItems.length ? "，已插入 " + okItems.length + " 张已完成的图片" : ""), okItems.length ? "ok" : "err");
        return;
      }
      var first = okItems[0];
      var savedNote = savedTotal > 0 ? "（已压缩节省 " + Math.round(savedTotal / 1024) + " KB）" : "";
      if (failed.length) {
        var failMsg = (okItems.length ? "已上传 " + okItems.length + " 张，" : "") + failed.length + " 张失败" +
          (failed[0] && failed[0].error ? "：" + failed[0].error : "");
        note(failMsg, "err", {
          label: "重试失败项",
          fn: function () { uploadFiles(failed.map(function (x) { return x.file; }), source, altBase); }
        });
        return;
      }
      if (okItems.length === 1) {
        var msg = "已插入图片" + savedNote;
        if (source === "paste" || source === "drop") {
          var shown = false;
          try { shown = localStorage.getItem("fx-paste-tip-v1") === "1"; } catch (e) {}
          msg = "已插入" + (source === "paste" ? "粘贴" : "拖入") + "的图片";
          if (!shown) {
            msg += "：建议补充图注，读者更容易看懂";
            try { localStorage.setItem("fx-paste-tip-v1", "1"); } catch (e) {}
          }
        }
        note(msg, "ok", {
          label: "补充图注",
          fn: function () { openImageMeta(findImageIndexByPath(first.md)); }
        });
      } else {
        note("已上传 " + okItems.length + " 张图片" + savedNote, "ok");
      }
    }
    function step() {
      if (state.cancelled) { finish("已取消"); return; }
      if (done >= list.length) { finish("上传完成"); return; }
      barText("正在处理 " + (done + 1) + "/" + list.length + "：" + list[done].name, Math.round(done / list.length * 100));
      var f = list[done];
      compressImage(f)
        .then(function (cr) {
          if (cr.saved > 0) savedTotal += cr.saved;
          if (state.cancelled) return Promise.reject(new Error("cancelled"));
          barText("正在上传 " + (done + 1) + "/" + list.length + "：" + cr.file.name, Math.round(done / list.length * 100));
          return uploadRaw(cr.file, altFor(done));
        })
        .then(function (p) { okItems.push({ alt: altFor(done), md: p.md }); })
        .catch(function (e) {
          if (!(e && e.message === "cancelled")) failed.push({ file: f, alt: altFor(done), error: e && e.message });
        })
        .then(function () { done++; step(); });
    }
    step();
  }

  function uploadFile(file, altText, source) {
    uploadFiles([file], source, altText);
  }

  if (ta) {
    refreshUploadChips();
    var chipTimer = null;
    ta.addEventListener("input", function () {
      if (chipTimer) clearTimeout(chipTimer);
      chipTimer = setTimeout(refreshUploadChips, 500);
    });
  }

  if (uploadBtn && imgFile) {
    uploadBtn.addEventListener("click", function () { imgFile.click(); });
    imgFile.addEventListener("change", function () {
      if (imgFile.files && imgFile.files.length) uploadFiles(imgFile.files);
      imgFile.value = "";
    });
  }

  if (ta && uploadEndpoint) {
    ta.addEventListener("paste", function (ev) {
      var items = (ev.clipboardData || {}).items || [];
      var files = [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.indexOf("image/") === 0) {
          var f = items[i].getAsFile && items[i].getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) {
        ev.preventDefault();
        uploadFiles(files, "paste");
      }
    });
    ta.addEventListener("dragover", function (ev) { ev.preventDefault(); });
    ta.addEventListener("drop", function (ev) {
      var files = (ev.dataTransfer || {}).files || [];
      var imgs = Array.prototype.filter.call(files, function (f) { return /^image\//.test(f.type || ""); });
      if (imgs.length) {
        ev.preventDefault();
        uploadFiles(imgs, "drop");
      }
    });
  }
  /* ---------------- 全屏分栏：左侧原文可编辑，右侧实时渲染 ----------------
     用原生 <dialog> 进入顶层：自带焦点圈定与 Esc 关闭，不用自己实现遮罩层。
     左侧 textarea 内容实时同步回 #body（保存/自动保存/图片清单都走同一份数据），
     右侧 iframe 以与线上相同的 build-fix 引擎渲染，输入停顿 500ms 后刷新。 */
  var fsDlg = document.getElementById("fs-editor");
  var fsSrc = document.getElementById("fs-source");
  var fsPrev = document.getElementById("fs-preview");
  var fsStatus = document.getElementById("fs-status");
  var fsCount = document.getElementById("fs-count");
  var fsOpenBtns = document.querySelectorAll("[data-fs-open]");
  var fsCloseBtn = document.getElementById("fs-close");
  var fsSaveBtn = document.getElementById("fs-save");
  var fsTimer = null, fsSeq = 0;

  function fsForm() { return document.getElementById("editor"); }

  function fsSyncToForm() {
    if (!ta || !fsSrc) return;
    if (ta.value === fsSrc.value) return;
    ta.value = fsSrc.value;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function fsPaintCount() {
    if (!fsCount || !fsSrc) return;
    var v = fsSrc.value || "";
    fsCount.textContent = v.length + " 字 · " + (v ? v.split("\n").length : 0) + " 行";
  }

  function fsRender() {
    if (!fsDlg || !fsDlg.open || !fsPrev || !fsSrc) return;
    var f = fsForm();
    if (!f) return;
    var seq = ++fsSeq;
    /* 预览接口用 parseForm 解析 urlencoded；FormData 是 multipart，必须显式转换 */
    var fd = new URLSearchParams();
    new FormData(f).forEach(function (v, k) { if (typeof v === "string") fd.append(k, v); });
    fd.set("md", fsSrc.value);
    if (fsStatus) fsStatus.textContent = "渲染中…";
    fetch("/articles/preview", {
      method: "POST", body: fd.toString(), credentials: "same-origin",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" }
    })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (seq !== fsSeq) return;                 // 只采纳最新一次渲染
        if (j.error) {
          fsPrev.textContent = "";
          var p = document.createElement("p");
          p.className = "muted";
          p.style.padding = "18px";
          p.textContent = "预览失败：" + j.error;
          fsPrev.appendChild(p);
          if (fsStatus) fsStatus.textContent = "预览失败";
          return;
        }
        var ifr = document.createElement("iframe");
        ifr.setAttribute("title", "文章预览");
        /* 不给 allow-same-origin：预览文档是 opaque origin，文章里的脚本碰不到后台 DOM */
        ifr.setAttribute("sandbox", "allow-scripts allow-popups");
        ifr.srcdoc = j.html || "";
        fsPrev.innerHTML = "";
        fsPrev.appendChild(ifr);
        if (fsStatus) {
          var t = new Date();
          fsStatus.textContent = "已更新 " + ("0" + t.getHours()).slice(-2) + ":" + ("0" + t.getMinutes()).slice(-2) + ":" + ("0" + t.getSeconds()).slice(-2);
        }
      })
      .catch(function () {
        if (seq !== fsSeq) return;
        fsPrev.textContent = "";
        var p2 = document.createElement("p");
        p2.className = "muted";
        p2.style.padding = "18px";
        p2.textContent = "预览请求失败（网络或会话过期）";
        fsPrev.appendChild(p2);
        if (fsStatus) fsStatus.textContent = "预览失败";
      });
  }

  function fsSchedule() {
    fsSyncToForm();
    fsPaintCount();
    if (fsTimer) clearTimeout(fsTimer);
    fsTimer = setTimeout(fsRender, 500);
  }

  function fsOpen() {
    if (!fsDlg || !fsSrc || !ta) return;
    fsSrc.value = ta.value;
    fsPaintCount();
    if (typeof fsDlg.showModal === "function") fsDlg.showModal();
    else fsDlg.setAttribute("open", "");
    document.body.classList.add("fs-open");
    if (fsStatus) fsStatus.textContent = "渲染中…";
    fsRender();
    setTimeout(function () {
      fsSrc.focus();
      try { fsSrc.setSelectionRange(fsSrc.value.length, fsSrc.value.length); } catch (e) {}
    }, 40);
  }

  function fsClose() {
    if (!fsDlg) return;
    fsSyncToForm();
    if (typeof fsDlg.close === "function") fsDlg.close();
    else fsDlg.removeAttribute("open");
    document.body.classList.remove("fs-open");
    if (ta) ta.focus();
  }

  function fsSave() {
    fsSyncToForm();
    var btn = document.querySelector('#editor button[name="action"][value="save"]');
    if (btn) btn.click();
  }

  if (fsDlg && fsSrc && ta) {
    Array.prototype.forEach.call(fsOpenBtns, function (b) { b.addEventListener("click", fsOpen); });
    if (fsCloseBtn) fsCloseBtn.addEventListener("click", fsClose);
    if (fsSaveBtn) fsSaveBtn.addEventListener("click", fsSave);
    fsSrc.addEventListener("input", fsSchedule);
    // Esc / 点击遮罩关闭（dialog 的 cancel 会带默认关闭行为，这里统一走 fsClose 以同步内容）
    fsDlg.addEventListener("cancel", function (e) { e.preventDefault(); fsClose(); });
    fsDlg.addEventListener("click", function (e) { if (e.target === fsDlg) fsClose(); });
    document.addEventListener("keydown", function (e) {
      if (!fsDlg.open) return;
      if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "S")) { e.preventDefault(); fsSave(); }
    });
  }

  /* ---------------- 自动存草稿（仅已有文章；30s 心跳，脏了才发） ----------------
     与手动保存的差异：跳过 lint 闸门（草稿允许写到一半）与修订快照（避免噪音）；
     成功后把服务端返回的新 contentHash 写回 baseHash，防止手动保存误报 409。 */
  var form = document.getElementById("editor");
  if (form && ta && !/\/articles\/new$/.test(form.getAttribute("action") || "")) {
    var baseInput = form.querySelector('[name="baseHash"]');
    var autosaveBtn = document.getElementById("autosave-toggle");
    var autosavePaused = false;
    var autosaveOn = true;
    try { autosaveOn = localStorage.getItem("fx.autosave") !== "0"; } catch (e) {}
    var dirty = false;

    document.addEventListener("input", function () { dirty = true; }, true);
    form.addEventListener("submit", function () { dirty = false; });

    function paintAutosaveBtn() {
      if (!autosaveBtn) return;
      autosaveBtn.setAttribute("aria-pressed", autosaveOn ? "true" : "false");
      autosaveBtn.textContent = autosavePaused ? "自动保存：已停（版本冲突）" : (autosaveOn ? "自动保存：开" : "自动保存：关");
      autosaveBtn.classList.toggle("btn--primary", autosaveOn && !autosavePaused);
    }
    if (autosaveBtn) {
      autosaveBtn.addEventListener("click", function () {
        autosaveOn = !autosaveOn; autosavePaused = false;
        try { localStorage.setItem("fx.autosave", autosaveOn ? "1" : "0"); } catch (e) {}
        paintAutosaveBtn();
      });
      paintAutosaveBtn();
    }

    function autosaveFlash(msg, ok) {
      var el = document.getElementById("autosave-note");
      if (!el) {
        el = document.createElement("div");
        el.id = "autosave-note";
        el.style.cssText = "position:fixed;right:18px;bottom:18px;z-index:99;padding:9px 14px;border-radius:12px;" +
          "font-size:12.5px;font-weight:600;box-shadow:0 10px 30px -12px rgba(0,0,0,.45);transition:opacity .4s";
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.style.background = ok ? "var(--s-mint)" : "var(--s-coral)";
      el.style.color = ok ? "var(--i-mint)" : "var(--i-coral)";
      el.style.opacity = "1";
      clearTimeout(autosaveFlash._t);
      autosaveFlash._t = setTimeout(function () { el.style.opacity = "0"; }, 2200);
    }

    function doAutosave() {
      if (!autosaveOn || autosavePaused || document.hidden) { autosaveTick(); return; }
      if (!dirty) { autosaveTick(); return; }
      var fd = new FormData(form);
      fetch(form.getAttribute("action") + "/autosave", { method: "POST", body: fd, credentials: "same-origin" })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j.ok) {
            dirty = false;
            /* app.js 的 beforeunload 守卫有自己的 dirty 标记：
               不同步清掉会导致「已经自动保存了，关页面还提示未保存」。 */
            if (window.FXAdmin && window.FXAdmin.markClean) window.FXAdmin.markClean();
            if (baseInput && j.hash) baseInput.value = j.hash;
            autosaveFlash("已自动保存 " + new Date().toLocaleTimeString("zh-CN", { hour12: false }), true);
          } else if (j.error && /被他人修改/.test(j.error)) {
            /* 409：说明别人在编辑同一篇，停掉自动保存避免互相覆盖 */
            autosavePaused = true;
            paintAutosaveBtn();
            autosaveFlash("他人已修改本文，自动保存已暂停", false);
          } else {
            autosaveFlash("自动保存失败：" + (j.error || "未知错误"), false);
          }
        })
        .catch(function () { autosaveFlash("自动保存失败（网络）", false); });
      autosaveTick();
    }
    function autosaveTick() { setTimeout(doAutosave, 30000); }
    autosaveTick();
  }
  /* ---------------- 正文快捷格式（工具条 + 快捷键） ----------------
     只做「围绕选区」的可靠变换：多行选中时逐行加前缀，单行/无选区时插入模板。
     不引入 Markdown 解析器，保持零依赖。 */
  (function () {
    if (!ta) return;
    var state = document.getElementById("autosave-state");

    function setState(text, tone) {
      if (!state) return;
      state.textContent = text;
      state.style.color = tone === "warn" ? "var(--warn)" : (tone === "ok" ? "var(--ok)" : "var(--ink-3)");
    }

    function lineBounds(v, s, e) {
      var start = v.lastIndexOf("\n", Math.max(0, s - 1)) + 1;
      var end = v.indexOf("\n", e);
      if (end < 0) end = v.length;
      return [start, end];
    }
    function wrap(mark) {
      var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
      var sel = v.slice(s, e) || "文本";
      var next = v.slice(0, s) + mark + sel + mark + v.slice(e);
      ta.value = next;
      ta.selectionStart = s + mark.length;
      ta.selectionEnd = s + mark.length + sel.length;
      ta.focus();
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    function prefixLines(prefix) {
      var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
      var b = lineBounds(v, s, e);
      var block = v.slice(b[0], b[1]);
      var lines = block.split("\n");
      var numbered = prefix === "1. ";
      var next = lines.map(function (ln, i) {
        if (numbered) return (i + 1) + ". " + ln.replace(/^\d+\.\s+/, "");
        return prefix + ln.replace(new RegExp("^" + prefix.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&")), "");
      }).join("\n");
      ta.value = v.slice(0, b[0]) + next + v.slice(b[1]);
      ta.selectionStart = b[0];
      ta.selectionEnd = b[0] + next.length;
      ta.focus();
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    }
    function insertBlock(text) {
      var v = ta.value, s = ta.selectionStart;
      var before = v.slice(0, s);
      var pad = before && !/\n\n$/.test(before) ? (before.slice(-1) === "\n" ? "\n" : "\n\n") : "";
      insertAtCursor(pad + text);
    }

    var TEMPLATES = {
      table: "| 现象 | 先查什么 | 命令 / 操作 |\n|---|---|---|\n|  |  |  |",
      quote: "> 提示：\n"
    };

    document.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-md]");
      if (!btn || !ta) return;
      var kind = btn.getAttribute("data-md");
      if (kind === "bold") wrap("**");
      else if (kind === "italic") wrap("*");
      else if (kind === "code") wrap("\u0060");
      else if (kind === "h2") prefixLines("## ");
      else if (kind === "ul") prefixLines("- ");
      else if (kind === "ol") prefixLines("1. ");
      else if (kind === "quote") prefixLines("> ");
      else if (kind === "table") insertBlock(TEMPLATES.table);
      else if (kind === "link") {
        var url = window.prompt("链接地址（站内可写 ./slug.html）", "./");
        if (!url) return;
        var vv = ta.value, ss = ta.selectionStart, ee = ta.selectionEnd;
        var txt = vv.slice(ss, ee) || "链接文字";
        var md = "[" + txt + "](" + url + ")";
        ta.value = vv.slice(0, ss) + md + vv.slice(ee);
        ta.selectionStart = ss + 1;
        ta.selectionEnd = ss + 1 + txt.length;
        ta.focus();
        ta.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });

    document.addEventListener("keydown", function (e) {
      /* 只有焦点在正文框里才处理格式快捷键：
         旧实现在焦点位于标题/领域等输入框时也拦 Ctrl+B / Ctrl+I，
         会在用户没看正文的时候悄悄改正文内容。 */
      if (!ta || document.activeElement !== ta) return;
      var mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "b") { e.preventDefault(); wrap("**"); }
      else if (mod && e.key.toLowerCase() === "i") { e.preventDefault(); wrap("*"); }
      else if (mod && e.altKey && e.key === "2") { e.preventDefault(); prefixLines("## "); }
      else if (e.key === "Tab" && document.activeElement === ta) {
        e.preventDefault();
        var v = ta.value, s = ta.selectionStart;
        ta.value = v.slice(0, s) + "  " + v.slice(ta.selectionEnd);
        ta.selectionStart = ta.selectionEnd = s + 2;
      }
    });

    // 输入即提示「未保存」；提交时置为「保存中」
    if (ta) {
      var t2 = null;
      ta.addEventListener("input", function () {
        setState("未保存…", "warn");
        clearTimeout(t2);
        t2 = setTimeout(function () { setState("未保存（30 秒后自动保存）", "warn"); }, 900);
      });
    }
    var form = document.getElementById("editor");
    if (form) form.addEventListener("submit", function () { setState("正在保存…"); });
  })();

  /* ---------------- 插入公式（LaTeX → 构建时渲染为 MathML） ----------------
     公式历史与收藏存 localStorage（仅本机、不含文章内容），
     最近 8 条自动积累；收藏可手动加/取消，点一下插入到光标处。 */
  var formulaDlg = document.getElementById("fx-formula");
  var formulaTex = document.getElementById("fx-formula-tex");
  var FORMULA_KEY = "fx-formula-store-v1";

  function loadFormulaStore() {
    try {
      var s = JSON.parse(localStorage.getItem(FORMULA_KEY) || "{}");
      return {
        recent: Array.isArray(s.recent) ? s.recent.filter(function (x) { return typeof x === "string" && x; }) : [],
        fav: Array.isArray(s.fav) ? s.fav.filter(function (x) { return typeof x === "string" && x; }) : []
      };
    } catch (e) { return { recent: [], fav: [] }; }
  }
  function saveFormulaStore(s) {
    try { localStorage.setItem(FORMULA_KEY, JSON.stringify(s)); } catch (e) {}
  }
  function pushFormulaRecent(tex) {
    if (!tex) return;
    var s = loadFormulaStore();
    s.recent = [tex].concat(s.recent.filter(function (x) { return x !== tex; })).slice(0, 8);
    saveFormulaStore(s);
    renderFormulaStore();
  }
  function toggleFormulaFav(tex) {
    if (!tex) return;
    var s = loadFormulaStore();
    var i = s.fav.indexOf(tex);
    if (i >= 0) s.fav.splice(i, 1);
    else s.fav = [tex].concat(s.fav).slice(0, 20);
    saveFormulaStore(s);
    renderFormulaStore();
  }
  function renderFormulaStore() {
    var s = loadFormulaStore();
    function paint(sel, list, emptyText, removable) {
      var host = document.querySelector(sel);
      if (!host) return;
      host.innerHTML = "";
      if (!list.length) {
        var span = document.createElement("span");
        span.className = "muted";
        span.textContent = emptyText;
        host.appendChild(span);
        return;
      }
      list.forEach(function (tex) {
        var wrap = document.createElement("span");
        wrap.className = "fx-fchip";
        var use = document.createElement("button");
        use.type = "button";
        use.className = "fx-fchip__use";
        use.setAttribute("data-formula-use", tex);
        use.title = "插入：" + tex;
        use.textContent = tex;
        wrap.appendChild(use);
        if (removable) {
          var del = document.createElement("button");
          del.type = "button";
          del.className = "fx-fchip__del";
          del.setAttribute("data-formula-unfav", tex);
          del.setAttribute("aria-label", "取消收藏：" + tex);
          del.innerHTML = uiIcon("close");
          wrap.appendChild(del);
        }
        host.appendChild(wrap);
      });
    }
    paint("#fx-formula-recent", s.recent, "还没有最近使用的公式", false);
    paint("#fx-formula-fav", s.fav, "收藏常用公式，下次一键插入", true);
  }

  if (formulaDlg) {
    renderFormulaStore();
    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-formula-open]")) {
        e.preventDefault();
        renderFormulaStore();
        formulaDlg.showModal();
        if (formulaTex) { formulaTex.focus(); formulaTex.select(); }
      }
      if (e.target.closest("[data-formula-close]")) formulaDlg.close();
      if (e.target.closest("[data-formula-insert]")) {
        var tex = formulaTex ? formulaTex.value.trim() : "";
        if (!tex) { if (formulaTex) formulaTex.focus(); return; }
        var mode = formulaDlg.querySelector('input[name="fx-formula-mode"]:checked');
        var block = mode && mode.value === "block";
        insertAtCursor(block ? "\n$$\n" + tex + "\n$$\n" : "$" + tex + "$");
        pushFormulaRecent(tex);
        formulaDlg.close();
        if (typeof renderToc === "function") renderToc();
      }
      var use = e.target.closest("[data-formula-use]");
      if (use && formulaTex) {
        e.preventDefault();
        formulaTex.value = use.getAttribute("data-formula-use") || "";
        formulaTex.focus();
      }
      var unfav = e.target.closest("[data-formula-unfav]");
      if (unfav) { e.preventDefault(); toggleFormulaFav(unfav.getAttribute("data-formula-unfav")); }
      if (e.target.closest("[data-formula-fav-add]")) {
        e.preventDefault();
        var cur = formulaTex ? formulaTex.value.trim() : "";
        if (!cur) { if (formulaTex) formulaTex.focus(); return; }
        toggleFormulaFav(cur);
      }
    });
    formulaDlg.addEventListener("click", function (e) {
      if (e.target === formulaDlg) { formulaDlg.close(); return; }
      var tpl = e.target.closest("[data-tex]");
      if (tpl && formulaTex) {
        e.preventDefault();
        var tex = tpl.getAttribute("data-tex") || "";
        var s = formulaTex.selectionStart, en = formulaTex.selectionEnd;
        var v = formulaTex.value;
        formulaTex.value = v.slice(0, s) + tex + v.slice(en);
        formulaTex.focus();
        formulaTex.selectionStart = formulaTex.selectionEnd = s + tex.length;
      }
    });
    if (formulaTex) formulaTex.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        var btn = formulaDlg.querySelector("[data-formula-insert]");
        if (btn) btn.click();
      }
    });
  }

  /* ---------------- 从图片库插入 ---------------- */
  var mediaDlg = document.getElementById("fx-media");
  if (mediaDlg) {
    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-media-open]")) {
        e.preventDefault();
        mediaDlg.showModal();
      }
      if (e.target.closest("[data-media-close]")) mediaDlg.close();
      var item = e.target.closest("[data-media-path]");
      if (item && mediaDlg.contains(item)) {
        e.preventDefault();
        var p = item.getAttribute("data-media-path") || "";
        var alt = item.getAttribute("data-media-alt") || "";
        if (!p) return;
        insertAtCursor("\n![" + alt + "](" + p + ")\n");
        mediaDlg.close();
        refreshUploadChips();
        if (typeof renderToc === "function") renderToc();
        note("已插入图片", "ok", {
          label: "补充图注",
          fn: function () { openImageMeta(findImageIndexByPath(p)); }
        });
      }
    });
    mediaDlg.addEventListener("click", function (e) { if (e.target === mediaDlg) mediaDlg.close(); });
  }

  /* ---------------- 编辑历史：本次会话内的正文快照，可一键恢复 ---------------- */
  var HIST_KEY = "fx-history:" + location.pathname.replace(/^\/+|\/+$/g, "").replace(/[^a-z0-9-]/gi, "-");
  var hist = [];
  try { hist = JSON.parse(sessionStorage.getItem(HIST_KEY) || "[]"); } catch (e) { hist = []; }
  if (!Array.isArray(hist)) hist = [];
  function histSave(force) {
    if (!ta) return;
    var v = ta.value;
    if (!force && hist.length && hist[hist.length - 1].v === v) return;
    hist.push({ t: Date.now(), v: v });
    if (hist.length > 30) hist.shift();
    try { sessionStorage.setItem(HIST_KEY, JSON.stringify(hist)); } catch (e) {}
  }
  if (ta) {
    histSave(true);
    var histTimer = null;
    ta.addEventListener("input", function () {
      if (histTimer) clearTimeout(histTimer);
      histTimer = setTimeout(function () { histSave(false); }, 1500);
    });
  }
  function histTime(t) {
    var d = new Date(t);
    var p = function (n) { return ("0" + n).slice(-2); };
    return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }
  function histFirstLine(v) {
    var l = String(v || "").split(/\r?\n/).filter(function (x) { return x.trim(); })[0] || "";
    return l.replace(/^#+\s*/, "").slice(0, 40);
  }
  function escHtml(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  /* 行级 diff：先裁掉公共前后缀，再对中间块做 LCS；超大块退化为「全删 + 全加」 */
  function diffLines(aText, bText) {
    var a = String(aText || "").split("\n"), b = String(bText || "").split("\n");
    var s = 0;
    while (s < a.length && s < b.length && a[s] === b[s]) s++;
    var ea = a.length, eb = b.length;
    while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
    var A = a.slice(s, ea), B = b.slice(s, eb), ops = [];
    if (A.length * B.length > 250000) {
      A.forEach(function (x) { ops.push({ t: "del", v: x }); });
      B.forEach(function (x) { ops.push({ t: "add", v: x }); });
      return ops;
    }
    var n = A.length, m = B.length, i, j;
    var dp = [];
    for (i = 0; i <= n; i++) { dp[i] = new Array(m + 1); for (j = 0; j <= m; j++) dp[i][j] = 0; }
    for (i = n - 1; i >= 0; i--) {
      for (j = m - 1; j >= 0; j--) {
        dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    i = 0; j = 0;
    while (i < n && j < m) {
      if (A[i] === B[j]) { ops.push({ t: "ctx", v: A[i] }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ t: "del", v: A[i] }); i++; }
      else { ops.push({ t: "add", v: B[j] }); j++; }
    }
    while (i < n) { ops.push({ t: "del", v: A[i++] }); }
    while (j < m) { ops.push({ t: "add", v: B[j++] }); }
    return ops;
  }
  function histShowDiff(idx) {
    var panel = document.getElementById("fx-history-diff");
    if (!panel || !ta || !hist[idx]) return;
    var h = hist[idx];
    var ops = diffLines(h.v, ta.value);
    var add = 0, del = 0;
    ops.forEach(function (o) { if (o.t === "add") add++; else if (o.t === "del") del++; });
    var out = '<div class="fx-history__diffhd">对比：' + histTime(h.t) + " → 当前 · <b>+" + add + "</b> / <b>-" + del + "</b> 行</div>";
    var shown = 0;
    ops.forEach(function (o) {
      if (o.t === "ctx" || shown >= 300) return;
      shown++;
      out += '<div class="fx-diff__line fx-diff__line--' + o.t + '"><span class="fx-diff__sign">' +
        (o.t === "add" ? "+" : "-") + "</span><span>" + escHtml(o.v) + "</span></div>";
    });
    if (!add && !del) out += '<div class="muted" style="padding:8px">与当前内容一致</div>';
    if (shown >= 300) out += '<div class="muted" style="padding:6px 8px">仅显示前 300 行变化</div>';
    panel.innerHTML = out;
    panel.hidden = false;
    panel.scrollTop = 0;
  }

  function histRender() {
    var list = document.getElementById("fx-history-list");
    if (!list) return;
    list.innerHTML = "";
    if (hist.length <= 1) {
      list.innerHTML = '<li class="muted">还没有可恢复的历史：继续编辑会自动记录（最多 30 条）</li>';
      return;
    }
    for (var i = hist.length - 1; i >= 0; i--) {
      var h = hist[i];
      var li = document.createElement("li");
      li.className = "fx-history__item";
      var main = document.createElement("div");
      main.className = "fx-history__main";
      var time = document.createElement("b");
      time.textContent = histTime(h.t);
      var meta = document.createElement("span");
      meta.className = "muted";
      meta.textContent = "正文 " + String(h.v || "").replace(/\s/g, "").length + " 字 · " + histFirstLine(h.v);
      main.appendChild(time);
      main.appendChild(meta);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn--sm" + (i === hist.length - 1 ? " btn--ghost" : "");
      btn.setAttribute("data-history-restore", String(i));
      btn.textContent = i === hist.length - 1 ? "当前" : "恢复";
      btn.disabled = i === hist.length - 1;
      var cmp = document.createElement("button");
      cmp.type = "button";
      cmp.className = "btn btn--sm btn--ghost";
      cmp.setAttribute("data-history-diff", String(i));
      cmp.textContent = "对比";
      li.appendChild(main);
      li.appendChild(cmp);
      li.appendChild(btn);
      list.appendChild(li);
    }
  }
  var histDlg = document.getElementById("fx-history");
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-history-open]")) {
      e.preventDefault();
      histRender();
      var diffPanel = document.getElementById("fx-history-diff");
      if (diffPanel) { diffPanel.hidden = true; diffPanel.innerHTML = ""; }
      if (histDlg) histDlg.showModal();
      return;
    }
    var diffBtn = e.target.closest("[data-history-diff]");
    if (diffBtn) {
      e.preventDefault();
      histShowDiff(Number(diffBtn.getAttribute("data-history-diff")));
      return;
    }
    if (e.target.closest("[data-history-close]")) { if (histDlg) histDlg.close(); return; }
    var rb = e.target.closest("[data-history-restore]");
    if (rb && ta) {
      var idx = Number(rb.getAttribute("data-history-restore"));
      var h = hist[idx];
      if (!h) return;
      histSave(true);
      ta.value = h.v;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      if (typeof renderToc === "function") renderToc();
      if (typeof refreshUploadChips === "function") refreshUploadChips();
      if (histDlg) histDlg.close();
      note("已恢复到 " + histTime(h.t) + " 的内容");
    }
  });
  if (histDlg) histDlg.addEventListener("click", function (e) { if (e.target === histDlg) histDlg.close(); });

  /* ---------------- 专注模式：只留正文，隐藏侧栏 / 检查清单 / 写作引导 ----------------
     状态存 localStorage；F 切换，Esc 退出；对话框打开时不抢 Esc。 */
  var FOCUS_KEY = "fx-focus-mode";
  var focusBtns = document.querySelectorAll("[data-focus-toggle]");
  function applyFocus(on) {
    document.body.classList.toggle("focus-mode", !!on);
    Array.prototype.forEach.call(focusBtns, function (b) {
      b.setAttribute("aria-pressed", on ? "true" : "false");
      var sp = b.querySelector("span");
      if (sp) sp.textContent = on ? "退出专注" : "专注";
    });
    try { localStorage.setItem(FOCUS_KEY, on ? "1" : "0"); } catch (e) {}
  }
  var focusFullBtn = document.querySelector("[data-focus-fullscreen]");
  function toggleFocusFullscreen() {
    if (!document.body.classList.contains("focus-mode")) applyFocus(true);
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
    } else if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(function () {});
    }
  }
  function paintFocusFull() {
    if (!focusFullBtn) return;
    var sp = focusFullBtn.querySelector("span");
    if (sp) sp.textContent = document.fullscreenElement ? "退出全屏" : "全屏";
  }
  if (focusFullBtn) {
    focusFullBtn.addEventListener("click", function (e) {
      e.preventDefault();
      toggleFocusFullscreen();
    });
  }
  document.addEventListener("fullscreenchange", paintFocusFull);
  paintFocusFull();
  var focusInit = false;
  try { focusInit = localStorage.getItem(FOCUS_KEY) === "1"; } catch (e) {}
  if (focusInit) applyFocus(true);
  Array.prototype.forEach.call(focusBtns, function (b) {
    b.addEventListener("click", function (e) {
      e.preventDefault();
      applyFocus(!document.body.classList.contains("focus-mode"));
    });
  });
  document.addEventListener("keydown", function (e) {
    var t = e.target;
    var typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
    if (typing) {
      if (e.key === "Escape" && document.body.classList.contains("focus-mode")) applyFocus(false);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector("dialog[open]")) return;
    if (e.shiftKey && (e.key === "f" || e.key === "F")) {
      e.preventDefault();
      toggleFocusFullscreen();
    } else if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      applyFocus(!document.body.classList.contains("focus-mode"));
    } else if (e.key === "Escape" && document.body.classList.contains("focus-mode")) {
      applyFocus(false);
    }
  });

})();