/* ============================================================
   积木 UI · 导出引擎
   一份设计，导出到多种格式：
     图像  PNG / JPG / SVG / PDF（A4 分页位图）
     交付  HTML 单页 / 交付包 ZIP / 样式表 CSS / 规格 Markdown
     工程  JSON
   位图链路：HTML+CSS → SVG(foreignObject) → Image → canvas
   PDF：canvas 切片 → JPEG → 手写 PDF 对象（DCTDecode）
   ZIP：store 模式（不压缩）+ 自实现 CRC32
   ============================================================ */
(function (root) {
  'use strict';

  const UI = root.UI;
  const Render = root.Render;
  const enc = new TextEncoder();
  const PAGE_W = 1440;          // 导出画布宽度（与设计稿一致）
  const MAX_PX = 42e6;          // 单张位图像素上限，超了自动降倍率

  /* ---------------------------------------------- 基础 */
  function safeName(s) {
    return String(s || '积木UI页面').replace(/[\\/:*?"<>|]/g, '-').slice(0, 40);
  }

  function saveBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 800);
  }

  function saveCanvas(canvas, name, type, quality) {
    return new Promise((resolve) => {
      canvas.toBlob(blob => {
        if (blob) saveBlob(blob, name);
        resolve(!!blob);
      }, type || 'image/png', quality);
    });
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  let crcTable = null;
  function crc32(bytes) {
    if (!crcTable) {
      crcTable = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        crcTable[i] = c >>> 0;
      }
    }
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  /* ---------------------------------------------- 文档解析 */
  function extract(doc) {
    const body = /<body([^>]*)>([\s\S]*)<\/body>/i.exec(doc) || [];
    const style = /<style>([\s\S]*?)<\/style>/i.exec(doc) || [];
    return { bodyAttrs: body[1] || '', bodyHtml: body[2] || '', css: style[1] || '' };
  }

  function asXhtml(html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    return new XMLSerializer().serializeToString(tpl.content);
  }

  function svgMarkup(doc, w, h, scale) {
    const parts = extract(doc);
    const m = /\sstyle="([^"]*)"/.exec(parts.bodyAttrs);
    const bodyStyle = m ? m[1] : '';
    const W = Math.round(w * scale);
    const H = Math.round(h * scale);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H +
      '" viewBox="0 0 ' + w + ' ' + h + '">' +
      '<foreignObject x="0" y="0" width="' + w + '" height="' + h + '">' +
      '<div xmlns="http://www.w3.org/1999/xhtml" style="width:' + w + 'px;' + bodyStyle + '">' +
      '<style>' + escXml(parts.css) + '[data-jm]{animation:none!important}</style>' + asXhtml(parts.bodyHtml) + '</div>' +
      '</foreignObject></svg>';
  }

  /* ---------------------------------------------- 位图 */
  function measureHeight(doc, width) {
    return new Promise((resolve) => {
      const f = document.createElement('iframe');
      f.setAttribute('aria-hidden', 'true');
      f.style.cssText = 'position:fixed;left:-20000px;top:0;border:0;width:' + width + 'px;height:900px';
      f.srcdoc = doc;
      f.onload = () => {
        let h = 900;
        try { h = Math.max(320, f.contentDocument.documentElement.scrollHeight); } catch (e) { /* ignore */ }
        setTimeout(() => f.remove(), 80);
        resolve(h);
      };
      document.body.appendChild(f);
    });
  }

  function rasterFromHtml(html, w, h, scale, bg) {
    return new Promise((resolve, reject) => {
      const svg = svgMarkup(html, w, h, scale);
      const img = new Image();
      img.onload = () => {
        const cw = Math.round(w * scale);
        const ch = Math.round(h * scale);
        const cv = document.createElement('canvas');
        cv.width = cw;
        cv.height = ch;
        const ctx = cv.getContext('2d');
        if (bg) {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, cw, ch);
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve(cv);
      };
      img.onerror = () => reject(new Error('光栅化失败（浏览器可能不支持 foreignObject）'));
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }

  /* 渲染当前设计 → canvas */
  async function pageCanvas(state, opts) {
    opts = opts || {};
    const width = opts.width || PAGE_W;
    let doc = Render.pageHtml(state,{static:true});
    const h = await measureHeight(doc, width);

    let scale = opts.scale || 1;
    if (width * h * scale * scale > MAX_PX) scale = Math.sqrt(MAX_PX / (width * h));

    const bgChoice = opts.background || 'theme';
    if (bgChoice === 'none') {
      doc = doc.replace(/<body([^>]*)style="([^"]*)"/i, (m, pre, st) =>
        '<body' + pre + 'style="' + st.replace(/background:[^;]*;?/i, '') + '"');
    }
    const bg = bgChoice === 'white' ? '#FFFFFF' : null;

    const canvas = await rasterFromHtml(doc, width, h, scale, bg);
    return { canvas, width, height: h, doc, scale };
  }

  /* ---------------------------------------------- PDF */
  /* images: [{ bytes, h }]，页面宽度一致；A4 595×842pt */
  function pdfFromImages(images, imgW, sliceH) {
    const Wpt = 595;
    const Hpt = 842;
    const out = [];
    let offset = 0;
    const write = (data) => {
      const bytes = typeof data === 'string' ? enc.encode(data) : data;
      out.push(bytes);
      offset += bytes.length;
      return offset;
    };
    const offsets = {};
    const begin = (n) => { offsets[n] = offset; write(n + ' 0 obj\n'); };
    const end = () => write('endobj\n');

    write('%PDF-1.4\n');

    begin(1);
    write('<< /Type /Catalog /Pages 2 0 R >>\n');
    end();

    const n = images.length;
    const kids = [];
    for (let i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    begin(2);
    write('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>\n');
    end();

    for (let i = 0; i < n; i++) {
      const pageId = 3 + i * 3;
      const imgId = pageId + 1;
      const contId = pageId + 2;
      const img = images[i];
      // 最后一张按实际高度裁页，避免 A4 下半页大片空白
      const pageH = Hpt * (img.h / sliceH);

      begin(pageId);
      write('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + Wpt + ' ' + pageH.toFixed(2) + ']' +
        ' /Resources << /XObject << /Im0 ' + imgId + ' 0 R >> >>' +
        ' /Contents ' + contId + ' 0 R >>\n');
      end();

      begin(imgId);
      write('<< /Type /XObject /Subtype /Image /Width ' + imgW + ' /Height ' + img.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
        img.bytes.length + ' >>\nstream\n');
      write(img.bytes);
      write('\nendstream\n');
      end();

      const content = 'q\n' + Wpt + ' 0 0 ' + pageH.toFixed(2) + ' 0 0 cm\n/Im0 Do\nQ\n';
      begin(contId);
      write('<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream\n');
      end();
    }

    const total = 2 + n * 3;
    const xrefPos = offset;
    write('xref\n0 ' + (total + 1) + '\n');
    write('0000000000 65535 f \n');
    for (let i = 1; i <= total; i++) {
      write(String(offsets[i] || 0).padStart(10, '0') + ' 00000 n \n');
    }
    write('trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n');

    return new Blob(out, { type: 'application/pdf' });
  }

  async function pdfBlob(state, opts) {
    const shot = await pageCanvas(state, {
      scale: Math.min(1.5, opts.scale || 1),
      background: 'white',
      width: opts.width
    });
    const cv = shot.canvas;
    const sliceH = Math.round(cv.width * (842 / 595));
    const images = [];
    for (let y = 0; y < cv.height; y += sliceH) {
      const ph = Math.min(sliceH, cv.height - y);
      const c = document.createElement('canvas');
      c.width = cv.width;
      c.height = ph;
      const cx = c.getContext('2d');
      cx.fillStyle = '#FFFFFF';
      cx.fillRect(0, 0, c.width, c.height);
      cx.drawImage(cv, 0, y, cv.width, ph, 0, 0, cv.width, ph);
      images.push({ bytes: b64ToBytes(c.toDataURL('image/jpeg', 0.9).split(',')[1]), h: ph });
    }
    return pdfFromImages(images, cv.width, sliceH);
  }

  /* ---------------------------------------------- ZIP */
  function makeZip(files) {
    const chunks = [];
    let offset = 0;
    const central = [];
    const now = new Date();
    const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
    const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;

    files.forEach(f => {
      const nameBytes = enc.encode(f.name);
      const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const start = offset;

      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true);          // UTF-8 名称
      local.setUint16(8, 0, true);               // store
      local.setUint16(10, dosTime, true);
      local.setUint16(12, dosDate, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, nameBytes.length, true);
      local.setUint16(28, 0, true);
      chunks.push(new Uint8Array(local.buffer), nameBytes, data);
      offset += 30 + nameBytes.length + data.length;

      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint16(10, 0, true);
      cen.setUint16(12, dosTime, true);
      cen.setUint16(14, dosDate, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, data.length, true);
      cen.setUint32(24, data.length, true);
      cen.setUint16(28, nameBytes.length, true);
      cen.setUint16(30, 0, true);
      cen.setUint16(32, 0, true);
      cen.setUint16(34, 0, true);
      cen.setUint16(36, 0, true);
      cen.setUint32(38, 0, true);
      cen.setUint32(42, start, true);
      central.push(new Uint8Array(cen.buffer), nameBytes);
    });

    const cenStart = offset;
    central.forEach(c => { chunks.push(c); offset += c.length; });
    const cenSize = offset - cenStart;

    const eocd = new DataView(new ArrayBuffer(22));
    eocd.setUint32(0, 0x06054b50, true);
    eocd.setUint16(4, 0, true);
    eocd.setUint16(6, 0, true);
    eocd.setUint16(8, files.length, true);
    eocd.setUint16(10, files.length, true);
    eocd.setUint32(12, cenSize, true);
    eocd.setUint32(16, cenStart, true);
    eocd.setUint16(20, 0, true);
    chunks.push(new Uint8Array(eocd.buffer));

    return new Blob(chunks, { type: 'application/zip' });
  }

  /* ---------------------------------------------- 规格文档 */
  function summaryOf(node, def) {
    try {
      const chips = (def.chips ? def.chips(node.params || {}) : []).filter(Boolean);
      return chips.length ? '（' + chips.join(' · ') + '）' : '';
    } catch (e) { return ''; }
  }

  function specMarkdown(state) {
    const theme = Render.themeOf(state);
    const built = Render.build(state);
    const lines = [];
    const page = (state.nodes || []).filter(n => n.type === 'page')[0];

    lines.push('# 设计规格 · ' + ((state.meta && state.meta.title) || '未命名页面'));
    lines.push('');
    lines.push('- 导出时间：' + new Date().toLocaleString('zh-CN'));
    lines.push('- 主题：' + theme.name + '（强调色 ' + theme.accent + ' · 圆角 ' + theme.radius + 'px）');
    lines.push('- 规模：' + state.nodes.length + ' 个模块 / ' + state.edges.length + ' 条连线');
    lines.push('');
    lines.push('## 一、结构树');
    lines.push('');

    const seen = new Set();
    function walk(id, depth) {
      if (!id || seen.has(id)) return;
      seen.add(id);
      const n = root.Store.node(id);
      if (!n) return;
      const def = UI.get(n.type) || { label: n.type };
      lines.push(new Array(depth + 1).join('  ') + '- ' + def.label + summaryOf(n, def));
      root.Store.childrenOf(id).forEach(c => walk(c.id, depth + 1));
    }
    if (page) walk(page.id, 0);
    else state.nodes.forEach(n => walk(n.id, 0));

    lines.push('');
    lines.push('## 二、模块参数');
    lines.push('');
    state.nodes.forEach(n => {
      const def = UI.get(n.type);
      if (!def || !def.fields.length) return;
      lines.push('### ' + def.label + '（`' + n.type + '`）');
      lines.push('');
      lines.push('| 参数 | 值 |');
      lines.push('| --- | --- |');
      def.fields.forEach(f => {
        let v = n.params[f.k];
        if (Array.isArray(v)) v = v.join(' / ');
        v = String(v == null ? '' : v).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
        lines.push('| ' + f.label + ' | ' + v + ' |');
      });
      lines.push('');
    });

    lines.push('## 三、设计令牌');
    lines.push('');
    lines.push('| 令牌 | 值 |');
    lines.push('| --- | --- |');
    lines.push('| 强调色 | `' + built.base.accent + '` |');
    lines.push('| 表面色 | `' + built.base.surface + '` |');
    lines.push('| 文字色 | `' + built.base.ink + '` |');
    lines.push('| 页面底色 | `' + built.pageBg + '` |');
    lines.push('| 圆角 | ' + built.base.radius + 'px |');
    lines.push('| 基础间距 | ' + built.base.gap + 'px |');
    lines.push('');
    lines.push('## 四、功能连接');
    lines.push('');
    const report=root.JimuLogic.report(state);
    if (!state.bindings?.length) lines.push('当前页面没有额外的交互规则。');
    for (const b of state.bindings||[]) {
      lines.push('- '+root.JimuLogic.describe(b,state).replace(/[\r\n<>]/g,' ')+'（'+b.id+'）');
    }
    for (const r of report.errors) lines.push('- 待修复 '+r.binding.id+' · '+r.message);
    lines.push('', '## 五、交付说明','');
    lines.push('- 解压整个 ZIP 后打开 index.html。CSS 和脚本依赖 assets 目录。');
    lines.push('- assets/actions.js 包含运行代码和按顺序执行的 Jimu.on 绑定。单页 HTML 已将它们全部内嵌。');
    lines.push('- 在 assets/custom.js 注册自定义函数。Jimu.get(id) 获取模块，Jimu.value(id) 读取当前值。');
    lines.push('- 表单 POST 以字段名发送 JSON。忽略密码、隐藏和文件字段，不附加登录凭据。');
    lines.push('- 访问 API 需要已部署的服务。直接打开文件时应使用完整地址，服务端须允许网页来源。');
    lines.push('- 工程文件只保存结构、样式与功能连接。重新导入不会执行外部 JavaScript。');
    lines.push('- `assets/styles.css`：页面样式表（`.pv-*` 组件样式 + 设计令牌）。');
    lines.push('- `design.json`：工程文件，可在积木 UI 中「导入」继续编辑。');
    lines.push('- `preview.png`：整页预览图。');
    lines.push('');
    lines.push('> 由积木 UI 生成。页面为流式布局，760px 以下自动切换为移动端排版。');
    return lines.join('\n');
  }

  /* ---------------------------------------------- 样式表 */
  function tokenCss(state) {
    const t = Render.themeOf(state);
    const b = Render.build(state).base;
    return '/* 积木 UI · 设计令牌 */\n:root {\n' +
      '  --accent: ' + b.accent + ';\n' +
      '  --surface: ' + b.surface + ';\n' +
      '  --ink: ' + b.ink + ';\n' +
      '  --muted: ' + b.muted + ';\n' +
      '  --line: ' + b.line + ';\n' +
      '  --radius: ' + b.radius + 'px;\n' +
      '  --gap: ' + b.gap + 'px;\n' +
      '  --tint: ' + b.tint + ';\n' +
      '  --deep: ' + b.deep + ';\n' +
      '  --page-bg: ' + t.bg + ';\n' +
      '}\n';
  }

  function splitHtml(state) {
    const doc = Render.pageHtml(state,{package:true});
    const html = doc.replace(/<style>[\s\S]*?<\/style>/,
      '<link rel="stylesheet" href="assets/styles.css">');
    return { html, css: Render.cssFor(state) };
  }

  /* ---------------------------------------------- 打印版 PDF（矢量） */
  const PRINT_CSS = [
    '@page{size:A4 landscape;margin:10mm}',
    '@media print{',
    'body{background:#fff!important}',
    '.pv-page{max-width:100%!important;padding-left:0!important;padding-right:0!important}',
    '.pv-nav.is-sticky{position:static!important}',
    '.pv-card,.pv-stat,.pv-form,.pv-quote,.pv-footer,.pv-hero{break-inside:avoid}',
    '}'
  ].join('');

  function printDoc(state) {
    return Render.pageHtml(state,{static:true}).replace('</style>', PRINT_CSS + '\n</style>');
  }

  /* 走系统打印：用户选「另存为 PDF」即可得到可选中的矢量 PDF */
  function printPdf(state) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;left:-200vw;top:0;width:1440px;height:900px;border:0';
    frame.onload = async () => {
      const win = frame.contentWindow;
      await win.document.fonts.ready;
      win.onafterprint = () => frame.remove();
      win.print();
    };
    frame.srcdoc = printDoc(state);
    document.body.appendChild(frame);
    return true;
  }

  /* ---------------------------------------------- 矢量 SVG（真实图元） */
  function escXml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  function f1(n) { return (Math.round(n * 10) / 10); }

  function paintOf(c) {
    const m = /rgba?\(([^)]+)\)/.exec(c || '');
    if (!m) return { color: c || '#000000', opacity: 1 };
    const p = m[1].split(',').map(Number);
    const a = p.length > 3 ? p[3] : 1;
    return { color: 'rgb(' + p[0] + ',' + p[1] + ',' + p[2] + ')', opacity: a };
  }

  function rectEl(r, fill, radius) {
    return '<rect x="' + f1(r.left) + '" y="' + f1(r.top) + '" width="' + f1(r.width) +
      '" height="' + f1(r.height) + '"' + (radius ? ' rx="' + f1(radius) + '"' : '') +
      ' fill="' + fill.color + '"' +
      (fill.opacity < 1 ? ' fill-opacity="' + fill.opacity + '"' : '') + '/>';
  }

  function openFrame(doc, width) {
    return new Promise((resolve) => {
      const fr = document.createElement('iframe');
      fr.setAttribute('aria-hidden', 'true');
      fr.style.cssText = 'position:fixed;left:-20000px;top:0;border:0;width:' + width + 'px;height:1200px';
      fr.srcdoc = doc;
      fr.onload = () => resolve(fr);
      document.body.appendChild(fr);
    });
  }

  function textLine(text, x, cy, fs, family, color, weight) {
    const size = parseFloat(fs) || 14;
    return '<text x="' + f1(x) + '" y="' + f1(cy + size * 0.35) + '" font-family="' +
      escXml(String(family || '').replace(/"/g, "'")) + '" font-size="' + size +
      '" font-weight="' + (weight || 400) + '" fill="' + color + '">' + escXml(text) + '</text>';
  }

  /* 把一个文本节点按行拆成多个 <text>（SVG 不会自动换行） */
  function textToSvg(node, cs, out) {
    const raw = node.nodeValue;
    if (!raw || !raw.trim()) return;
    const text = cs.textTransform === 'uppercase' ? raw.toUpperCase() : raw;
    const fs = parseFloat(cs.fontSize) || 14;
    const family = String(cs.fontFamily || '').replace(/"/g, "'");
    const color = paintOf(cs.color);
    const weight = cs.fontWeight || '400';
    const ls = parseFloat(cs.letterSpacing) || 0;
    const doc = node.ownerDocument;
    const range = doc.createRange();
    const lines = [];
    let cur = null;

    for (let i = 0; i < text.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rr = range.getBoundingClientRect();
      if (!rr.width && !rr.height) continue;
      if (!cur || Math.abs(rr.top - cur.top) > Math.max(2, fs * 0.6)) {
        cur = { top: rr.top, left: rr.left, height: rr.height, text: '' };
        lines.push(cur);
      }
      cur.text += text.charAt(i);
      if (rr.left < cur.left) cur.left = rr.left;
    }

    lines.forEach(l => {
      const t = l.text.replace(/\s+$/, '');
      if (!t.trim()) return;
      const y = l.top + (l.height - fs) / 2 + fs * 0.8;
      out.push('<text x="' + f1(l.left) + '" y="' + f1(y) + '" font-family="' + escXml(family) +
        '" font-size="' + fs + '" font-weight="' + weight + '" fill="' + color.color + '"' +
        (color.opacity < 1 ? ' fill-opacity="' + color.opacity + '"' : '') +
        (ls ? ' letter-spacing="' + ls + '"' : '') + '>' + escXml(t) + '</text>');
    });
  }

  function walkEl(el, out, depth) {
    if (!el || depth > 60) return;
    const tag = el.tagName ? el.tagName.toLowerCase() : '';
    if (tag === 'script' || tag === 'style' || tag === 'link' || tag === 'meta' || tag === 'head') return;

    const win = el.ownerDocument.defaultView;
    const cs = win.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;

    // display:contents 的包裹层（样式令牌作用域）自身没有盒子，不能按尺寸跳过
    if (cs.display === 'contents') {
      for (let i = 0; i < el.children.length; i++) walkEl(el.children[i], out, depth + 1);
      return;
    }

    const r = el.getBoundingClientRect();
    if (r.width < 0.5 || r.height < 0.5) return;
    // 保留首屏图形的渐变和路径，让矢量导出与画板一致。
    if (tag === 'svg' && el.classList.contains('pv-block-art')) {
      const art = el.cloneNode(true);
      for (const [key,value] of Object.entries({x:r.left,y:r.top,width:r.width,height:r.height}))
        art.setAttribute(key, f1(value));
      out.push(new XMLSerializer().serializeToString(art));
      return;
    }
    if (el.hasAttribute('data-galaxy')) {
      const clone = el.cloneNode(true);
      clone.style.width = r.width + 'px';
      out.push('<foreignObject x="' + f1(r.left) + '" y="' + f1(r.top) + '" width="' + f1(r.width) +
        '" height="' + f1(r.height) + '">' + new XMLSerializer().serializeToString(clone) + '</foreignObject>');
      return;
    }
    const radius = Math.max(0, parseFloat(cs.borderTopLeftRadius) || 0);
    const bg = paintOf(cs.backgroundColor);
    if (bg.opacity > 0.01) out.push(rectEl(r, bg, radius));
    else if (cs.backgroundImage && cs.backgroundImage !== 'none') {
      out.push(rectEl(r, { color: '#EEF5FF', opacity: 1 }, radius));   // 渐变用近似纯色
    }

    ['Top', 'Right', 'Bottom', 'Left'].forEach(side => {
      const w = parseFloat(cs['border' + side + 'Width']) || 0;
      const style = cs['border' + side + 'Style'];
      if (w <= 0 || style === 'none' || style === 'hidden') return;
      const col = paintOf(cs['border' + side + 'Color']);
      if (col.opacity <= 0.01) return;
      let x1, y1, x2, y2;
      if (side === 'Top') { x1 = r.left; y1 = r.top + w / 2; x2 = r.right; y2 = y1; }
      else if (side === 'Bottom') { x1 = r.left; y1 = r.bottom - w / 2; x2 = r.right; y2 = y1; }
      else if (side === 'Left') { x1 = r.left + w / 2; y1 = r.top; x2 = x1; y2 = r.bottom; }
      else { x1 = r.right - w / 2; y1 = r.top; x2 = x1; y2 = r.bottom; }
      const dash = style === 'dashed' ? ' stroke-dasharray="4 3"'
        : (style === 'dotted' ? ' stroke-dasharray="1 3"' : '');
      out.push('<line x1="' + f1(x1) + '" y1="' + f1(y1) + '" x2="' + f1(x2) + '" y2="' + f1(y2) +
        '" stroke="' + col.color + '" stroke-opacity="' + col.opacity + '" stroke-width="' + w + '"' + dash + '/>');
    });

    for (let i = 0; i < el.childNodes.length; i++) {
      if (el.childNodes[i].nodeType === 3) textToSvg(el.childNodes[i], cs, out);
    }

    if (tag === 'input') {
      const ph = el.getAttribute('placeholder') || '';
      if (ph) out.push(textLine(ph, r.left + 11, r.top + r.height / 2, cs.fontSize, cs.fontFamily, '#9FB2C6', 400));
    } else if (tag === 'select') {
      const opt = el.options && el.options[0] ? el.options[0].text : '';
      if (opt) out.push(textLine(opt, r.left + 11, r.top + r.height / 2, cs.fontSize, cs.fontFamily, '#879CB4', 400));
    } else if (el.classList && el.classList.contains('pv-toggle')) {
      const on = el.classList.contains('is-on');
      out.push('<circle cx="' + f1(on ? r.right - 10 : r.left + 10) + '" cy="' + f1(r.top + r.height / 2) +
        '" r="8" fill="#FFFFFF"/>');
    }

    for (let i = 0; i < el.children.length; i++) walkEl(el.children[i], out, depth + 1);
  }

  async function svgVector(state) {
    const width = PAGE_W;
    const frame = await openFrame(Render.pageHtml(state,{static:true}), width);
    let svg = '';
    try {
      const d = frame.contentDocument;
      const h = Math.max(320, Math.ceil(d.body.getBoundingClientRect().height));
      frame.style.height = h + 'px';
      void d.body.offsetHeight;   // 强制一次布局
      const out = [];
      walkEl(d.body, out, 0);
      svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + h +
        '" viewBox="0 0 ' + width + ' ' + h + '">' +
        '<title>' + escXml((state.meta && state.meta.title) || '积木 UI 页面') + '</title>' +
        out.join('') + '</svg>';
    } finally {
      frame.remove();
    }
    return svg;
  }

  /* ---------------------------------------------- 格式清单 */

  const FORMATS = [
    { key: 'png', group: 'image', name: 'PNG 长图', ext: '.png', desc: '整页位图，适合分享与预览' },
    { key: 'jpg', group: 'image', name: 'JPG 长图', ext: '.jpg', desc: '体积更小，适合发群里看' },
    { key: 'svg', group: 'image', name: 'SVG 矢量', ext: '.svg', desc: '真矢量图元，文字可编辑' },
    { key: 'pdf', group: 'image', name: 'PDF（打印）', ext: '.pdf', desc: '系统打印，另存为 PDF 可选中文字' },
    { key: 'html', group: 'doc', name: 'HTML 单页', ext: '.html', desc: '内置交互代码，双击即用' },
    { key: 'zip', group: 'doc', name: '交付包', ext: '.zip', desc: 'HTML + CSS + JS + 工程' },
    { key: 'css', group: 'doc', name: '样式表', ext: '.css', desc: '设计系统 CSS，交给开发' },
    { key: 'md', group: 'doc', name: '规格说明', ext: '.md', desc: '结构树 + 参数 + 令牌' },
    { key: 'json', group: 'proj', name: '工程文件', ext: '.json', desc: '可重新导入继续编辑' }
  ];

  /* ---------------------------------------------- 执行 */
  async function run(key, opts) {
    opts = opts || {};
    const state = root.Store.state;
    const base = safeName(state.meta && state.meta.title);

    if (key==='html' || key==='zip') {
      const report=root.JimuLogic.report(state);
      if (report.errors.length) throw new Error('有 '+report.errors.length+' 条无效连接，请在构图终端修复或停用');
    }

    if (key === 'json') {
      saveBlob(new Blob([root.Store.exportJSON()], { type: 'application/json;charset=utf-8' }),
        base + '.modui.json');
      return base + '.modui.json';
    }

    if (key === 'html') {
      const doc = Render.pageHtml(state);
      saveBlob(new Blob([doc], { type: 'text/html;charset=utf-8' }), base + '.html');
      return base + '.html';
    }

    if (key === 'css') {
      const componentCss = state.nodes.map(n => UI.get(n.type)?.catalog?.cssFor(n.id) || '').join('\n');
      saveBlob(new Blob([tokenCss(state) + '\n' + Render.cssFor(state) + '\n' + componentCss], { type: 'text/css;charset=utf-8' }),
        base + '.css');
      return base + '.css';
    }

    if (key === 'md') {
      saveBlob(new Blob([specMarkdown(state)], { type: 'text/markdown;charset=utf-8' }), base + '-规格.md');
      return base + '-规格.md';
    }

    if (key === 'svg') {
      const svg = await svgVector(state);
      saveBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), base + '.svg');
      return base + '.svg';
    }

    if (key === 'png' || key === 'jpg') {
      const shot = await pageCanvas(state, opts);
      const name = base + '.' + key;
      await saveCanvas(shot.canvas, name, key === 'png' ? 'image/png' : 'image/jpeg',
        key === 'jpg' ? 0.92 : undefined);
      return name;
    }

    if (key === 'pdf') {
      if (printPdf(state)) {
        return { mode: 'print', note: '打印窗口已打开：目标选「另存为 PDF」' };
      }
      const blob = await pdfBlob(state, opts);
      saveBlob(blob, base + '.pdf');
      return { mode: 'file', note: '打印窗口被拦截，已导出位图 PDF' };
    }

    if (key === 'zip') {
      const split = splitHtml(state);
      const shot = await pageCanvas(state, { scale: 1, background: 'white' });
      const png = b64ToBytes(shot.canvas.toDataURL('image/png').split(',')[1]);
      const blob = makeZip([
        { name: 'index.html', data: split.html },
        { name: 'assets/styles.css', data: split.css },
        { name: 'assets/actions.js', data: root.JimuLogic.script(state) },
        { name: 'assets/custom.js', data: [
          '// 在这里使用导出网页的 Jimu 对象接入自己的业务。以下代码仅为示例。',
          '// Jimu.on("模块 ID", "click", ({source, value}) => {',
          '//   Jimu.notify("按钮已点击");',
          '// });',
          '// document.addEventListener("jimu:cart:add", event => console.log(event.detail.id));',
          '// 可调用 Jimu.get(id)、Jimu.value(id)、Jimu.form(id) 和 Jimu.trigger(id, event)。',''
        ].join('\n') },
        { name: 'assets/tokens.css', data: tokenCss(state) },
        { name: 'design.json', data: root.Store.exportJSON() },
        { name: 'SPEC.md', data: specMarkdown(state) },
        { name: 'preview.png', data: png }
      ]);
      saveBlob(blob, base + '-交付包.zip');
      return base + '-交付包.zip';
    }

    throw new Error('未知格式');
  }

  // 交付包由 makeZip 生成，仅读取根目录工程，其他文件不会解包或执行。
  function readProjectZip(buffer) {
    const view = new DataView(buffer), bytes = new Uint8Array(buffer);
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let offset = 0;
    while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
      const flags = view.getUint16(offset + 6, true);
      const size = view.getUint32(offset + 18, true);
      const nameEnd = offset + 30 + view.getUint16(offset + 26, true);
      const start = nameEnd + view.getUint16(offset + 28, true);
      if (flags & 9 || start + size > bytes.length) break;
      const name = decoder.decode(bytes.subarray(offset + 30, nameEnd));
      if (name === 'design.json') {
        if (view.getUint16(offset + 8, true) !== 0 || size > 12 * 1024 * 1024) break;
        const project = bytes.subarray(start, start + size);
        if (crc32(project) !== view.getUint32(offset + 14, true)) break;
        return decoder.decode(project);
      }
      offset = start + size;
    }
    throw new Error('请选择积木 UI 导出的交付 ZIP，或单独打开 design.json');
  }

  root.Export = {
    readProjectZip,
    FORMATS,
    run,
    pageCanvas,
    rasterFromHtml,
    saveCanvas,
    saveBlob,
    specMarkdown,
    tokenCss,
    splitHtml,
    svgVector,
    printDoc,
    printPdf,
    /* 供自检使用 */
    _makeZip: makeZip,
    _pdfFromImages: pdfFromImages
  };
})(typeof window !== 'undefined' ? window : globalThis);






