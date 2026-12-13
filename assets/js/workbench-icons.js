/* 工作台图标只作用于操作界面，画布内容继续使用模块自带的图标。 */
(function(root) {
  'use strict';
  const paths={
    terminal:'<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="m6.5 9 3 3-3 3M12 15h5"/>',
    link:'<path d="M10 14a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.4 1.4M14 10a5 5 0 0 0-7.1 0l-3 3a5 5 0 1 0 7.1 7.1l1.4-1.4"/>',
    code:'<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
    check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    return:'<path d="M20 5v7a2 2 0 0 1-2 2H4m5-5-5 5 5 5"/>',
    arrow:'<path d="M6 9l6 6 6-6"/>',
    undo:'<path d="M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v2"/>',
    redo:'<path d="m15 5 5 5-5 5M20 10H10a6 6 0 0 0-6 6v2"/>',
    leftPanel:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
    rightPanel:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M15 4v16"/>',
    graph:'<rect x="3" y="9" width="6" height="6" rx="1.5"/><rect x="15" y="3" width="6" height="6" rx="1.5"/><rect x="15" y="15" width="6" height="6" rx="1.5"/><path d="M9 12h1a2 2 0 0 0 2-2V8a2 2 0 0 1 2-2h1M9 12h1a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h1"/>',
    split:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 4v16"/>',
    board:'<path d="M7 3v18M17 3v18M3 7h18M3 17h18"/>',
    templates:'<rect x="3" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="14" y="3" width="7" height="12" rx="1.8"/><rect x="3" y="14" width="7.5" height="7" rx="1.8"/><path d="M14 19.5h7"/>',
    ai:'<path d="M10 4c1.6 6.5 2.5 7.4 9 9-6.5 1.6-7.4 2.5-9 9-1.6-6.5-2.5-7.4-9-9 6.5-1.6 7.4-2.5 9-9Z"/><path d="M19 2v6m-3-3h6"/>',
    download:'<path d="M12 3v12m-4.5-4.5L12 15l4.5-4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    preview:'<path d="M6 5.6a1.6 1.6 0 0 1 2.4-1.4l11 6.4a1.6 1.6 0 0 1 0 2.8l-11 6.4A1.6 1.6 0 0 1 6 18.4z"/>',
    profile:'<circle cx="12" cy="8" r="3.4"/><path d="M5 20a7 6 0 0 1 14 0"/>',
    shape:'<rect x="3" y="3" width="11.5" height="11.5" rx="2.2"/><circle cx="15.5" cy="15.5" r="5.7" fill="var(--icon-fill,white)"/>',
    asset:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><circle cx="17.5" cy="6.5" r="3.5"/><path d="M6.5 13 11 21H2zM17.5 13l4.5 4.5-4.5 4.5-4.5-4.5z"/>',
    motion:'<path d="m10 4 10.5 6.9a1.3 1.3 0 0 1 0 2.2L10 20V4Z"/><path d="M2 12h5M4 8h3M4 16h3"/>',
    type:'<path d="M4 7V4h16v3M12 4v16m-4 0h8"/>',
    model:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/>',
    emoji:'<circle cx="12" cy="12" r="9.5"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
    layout:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M10 9v12"/>',
    desktop:'<rect x="2" y="3.5" width="20" height="14" rx="2"/><path d="M12 17.5V21M8 21h8"/>',
    tablet:'<rect x="4" y="2" width="16" height="20" rx="2.5"/><path d="M11 19h2"/>',
    phone:'<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 19h2"/>',
    fit:'<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3"/><rect x="8" y="8" width="8" height="8" rx="1.5"/>',
    image:'<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 3 3 5-5 5 5"/>',
    external:'<path d="M12 5h7v7M5 19 19 5"/>',
    plus:'<path d="M5 12h14M12 5v14"/>',
    back:'<path d="m14.5 6-6 6 6 6"/>',
    next:'<path d="m9.5 6 6 6-6 6"/>',
    search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    filter:'<path d="M3 7h10m5 0h3M3 17h3m5 0h10"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
    minus:'<path d="M5 12h14"/>'
  };
  function icon(key,size=18) {
    return '<svg class="ui-icon" aria-hidden="true" viewBox="0 0 24 24" width="'+size+'" height="'+size+'" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+paths[key]+'</svg>';
  }
  for(const el of document.querySelectorAll('[data-symbol]')) {
    el.insertAdjacentHTML('afterbegin',icon(el.dataset.symbol,el.dataset.size||18));
  }
  root.JimuIcon=icon;
})(window);
