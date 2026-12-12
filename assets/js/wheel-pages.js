(function(root){
  'use strict';
  const bindings = new WeakMap();
  function bind(area, pager, {viewport = area, enabled = () => true} = {}) {
    bindings.get(area)?.abort();
    const controller = new AbortController();
    bindings.set(area, controller);
    const opts = {passive:false, signal:controller.signal};
    const hint = '在页码上滚动可翻页：向下下一页，向上上一页';
    pager.title = hint;
    let last = -Infinity, direction = 0, distance = 0, turned = false;
    function wheel(e) {
      if (!pager.isConnected || !enabled() || e.defaultPrevented || !e.cancelable ||
          e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const path = e.composedPath();
      const direct = path.includes(pager);
      if (!direct && path.some(n => n.matches?.('input,select,textarea,[contenteditable="true"]'))) return;
      const step = Math.sign(e.deltaY), time = performance.now();
      if (time - last > 180 || direction !== step) { distance = 0; turned = false; }
      last = time; direction = step;
      if (turned) { e.preventDefault(); return; }
      const buttons = pager.querySelectorAll('button');
      const button = buttons[step > 0 ? buttons.length - 1 : 0];
      if (!button || button.disabled) { distance = 0; return; }
      if (!direct) {
        for (const n of path) {
          if (n === area) break;
          if (n.nodeType === 1 && n.scrollHeight > n.clientHeight + 2 && /^(auto|scroll)$/.test(getComputedStyle(n).overflowY) &&
              (step > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 2 : n.scrollTop > 2)) return;
        }
        const bounds = area.getBoundingClientRect();
        const atEdge = viewport === document.scrollingElement ?
          (step > 0 ? bounds.bottom <= innerHeight + 2 : bounds.top >= -2) :
          (step > 0 ? viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 2 : viewport.scrollTop <= 2);
        if (!atEdge) { distance = 0; return; }
      }
      e.preventDefault();
      distance += Math.abs(e.deltaY) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
      if (distance < 32) return;
      turned = true;
      button.click();
      if (!direct) {
        if (viewport === document.scrollingElement) area.scrollIntoView({block:step > 0 ? 'start' : 'end',behavior:'instant'});
        else viewport.scrollTop = step > 0 ? 0 : viewport.scrollHeight;
      }
    }
    area.addEventListener('wheel', wheel, opts);
    // A pager can be outside the scroller, or inside its shadow tree.
    if (!area.contains(pager) && pager.getRootNode().host !== area && !area.contains(pager.getRootNode().host || null)) {
      pager.addEventListener('wheel', wheel, opts);
    }
  }
  root.WheelPages = {bind};
})(window);
