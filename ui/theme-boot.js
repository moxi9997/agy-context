    (function () {
      var root = document.documentElement;

      function resolveWideState(paneW) {
        var w = Math.round(Number(paneW) || 0);
        if (w <= 0) return { wide: false, ratio: 0, workspaceW: 0, source: 'none' };

        var MIN_WIDE_W = 620;
        var FALLBACK_WIDE_W = 960;
        var WIDE_RATIO = 0.50;

        var workspaceW = 0;
        var source = 'fallback';
        var splitEl = null;

        // 1) Exact DOM split-container measurement when same-origin iframe (the literal Conversation + AuxPane workspace box)
        try {
          var fe = window.frameElement;
          if (fe && fe.parentElement) {
            var cur = fe.parentElement;
            var bestFallback = 0;
            var bestEl = null;
            while (cur && cur !== cur.ownerDocument.documentElement) {
              var cw = Math.round(cur.clientWidth || 0);
              if (cw >= w) {
                var paneSibs = 0;
                for (var i = 0; i < cur.children.length; i++) {
                  var ch = cur.children[i];
                  if (ch.offsetWidth >= 100 && ch.offsetHeight >= 200) paneSibs++;
                }
                if (paneSibs === 2 && cw > w + 20) {
                  workspaceW = cw;
                  splitEl = cur;
                  source = 'dom-split';
                  break;
                }
                if (!bestFallback && cw > w + 40 && paneSibs >= 2) {
                  bestFallback = cw;
                  bestEl = cur;
                }
              }
              cur = cur.parentElement;
            }
            if (!workspaceW && bestFallback > 0) {
              workspaceW = bestFallback;
              splitEl = bestEl;
              source = 'dom-ancestor';
            }
          }
        } catch (_) {}

        // 2) Cross-origin Electron iframe: window.outerWidth is the top-level Antigravity window width (CSS px).
        //    Subtract Antigravity's left navigation sidebar (~220-240px) to get the Conversation + AuxPane area width.
        if (!workspaceW) {
          var outerW = Math.round(window.outerWidth || 0);
          if (outerW > w + 30) {
            var leftSidebarEst = outerW >= 1000 ? Math.min(240, Math.round(outerW * 0.14)) : (outerW >= 760 ? 180 : 0);
            workspaceW = Math.max(w, outerW - leftSidebarEst);
            source = 'outer-width';
          } else if (window.sidecar && window.screen && window.screen.availWidth > 0) {
            // Isolated guest <webview> where outerWidth mirrors innerWidth: use screen.availWidth minus left sidebar
            var availW = Math.round(window.screen.availWidth);
            var sbEst = availW >= 1000 ? Math.min(240, Math.round(availW * 0.14)) : 0;
            workspaceW = Math.max(w, availW - sbEst);
            source = 'screen-avail';
          }
        }

        if (workspaceW > 0) {
          var ratio = w / workspaceW;
          var wide = w >= MIN_WIDE_W && ratio > WIDE_RATIO;
          return { wide: wide, ratio: ratio, workspaceW: workspaceW, source: source, splitEl: splitEl };
        }

        return { wide: w >= FALLBACK_WIDE_W, ratio: 1, workspaceW: w, source: 'fallback', splitEl: null };
      }

      window.__agyResolveWideState = resolveWideState;
      var w = root.clientWidth || window.innerWidth || 0;
      var initLayout = resolveWideState(w);
      if (initLayout.wide) root.classList.add('layout-wide');
      root.dataset.layoutRatio = String(Math.round(initLayout.ratio * 100));
      root.dataset.layoutSource = initLayout.source;

      function detectHostTheme() {
        var inlineBg = (root.style && (root.style.getPropertyValue('--background') || root.style.getPropertyValue('--bg'))) || '';
        var comp = getComputedStyle(root);
        var hostVar = inlineBg.trim() || comp.getPropertyValue('--background').trim() || comp.getPropertyValue('--bg').trim();
        if (hostVar) {
          var probe = document.createElement('span');
          probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;color:' + hostVar;
          root.appendChild(probe);
          var c = getComputedStyle(probe).color;
          probe.remove();
          var nums = (c.match(/[\d.]+/g) || []).map(Number);
          if (nums.length >= 3) {
            var scale = c.indexOf('color(') === 0 ? 1 : 255;
            var r = nums[0] / scale, g = nums[1] / scale, b = nums[2] / scale;
            var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            return lum < 0.5 ? 'dark' : 'light';
          }
        }
        var dt = root.getAttribute('data-theme');
        if (dt === 'light' || dt === 'dark') return dt;
        if (root.classList.contains('light')) return 'light';
        if (root.classList.contains('dark')) return 'dark';
        if (window.matchMedia) {
          return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
        }
        return 'dark';
      }

      var THEME_PREF_KEY = 'agy_ctx_theme_pref';
      function getThemePref() {
        try {
          var v = localStorage.getItem(THEME_PREF_KEY);
          return (v === 'dark' || v === 'light') ? v : 'auto';
        } catch (_) {
          return 'auto';
        }
      }

      function syncTheme() {
        var pref = getThemePref();
        var next = (pref === 'dark' || pref === 'light') ? pref : detectHostTheme();
        if (root.dataset.agyTheme !== next) {
          root.dataset.agyTheme = next;
        }
        root.dataset.agyThemePref = pref;
      }

      window.__agySyncTheme = syncTheme;
      window.__agyGetThemePref = getThemePref;
      window.__agySetThemePref = function (pref) {
        var norm = (pref === 'dark' || pref === 'light') ? pref : 'auto';
        try { localStorage.setItem(THEME_PREF_KEY, norm); } catch (_) {}
        syncTheme();
        return norm;
      };
      syncTheme();

      if (typeof MutationObserver === 'function') {
        new MutationObserver(syncTheme).observe(root, {
          attributes: true,
          attributeFilter: ['style', 'class', 'data-theme'],
        });
        if (document.head) {
          new MutationObserver(syncTheme).observe(document.head, { childList: true });
        }
      }
      if (window.matchMedia) {
        var mq = window.matchMedia('(prefers-color-scheme: light)');
        if (mq.addEventListener) mq.addEventListener('change', syncTheme);
        else if (mq.addListener) mq.addListener(syncTheme);
      }
      document.addEventListener('DOMContentLoaded', syncTheme);
      window.addEventListener('load', syncTheme);
    })();
