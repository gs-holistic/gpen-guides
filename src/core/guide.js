/* G Pen Core — guide page behavior.
   One copy, shared by every guide page (build.py inlines it before </body>, after the
   i18n runtime, so offline.html keeps working from file://). Every block looks up its
   own elements and quietly does nothing when a page doesn't have them: the Grinder has
   no videos, the index page has no sections or sheet.

   Owns: sticky header state, section scroll-spy (top pills + mobile bottom nav), the
   language menu, the store region (?store=), the product-switcher sheet and the video
   player. Those last two are native <dialog>s: the browser keeps focus inside, makes the
   page behind unreachable, and closes them on Escape and on Android's Back. */
(function(){
  var d = document;
  function $(id){ return d.getElementById(id); }
  function arr(list){ return Array.prototype.slice.call(list); }

  /* ---------- shared by the two dialogs ---------- */
  /* Safari doesn't yet contain a swipe that starts beside a dialog, so the page behind is
     held still here; the gutter keeps a desktop scrollbar's width, so nothing shifts. */
  var locks = 0, root = d.documentElement;
  function hold(on){
    locks += on ? 1 : -1;
    d.body.style.overflow = locks > 0 ? 'hidden' : '';
    root.style.scrollbarGutter = locks > 0 && window.innerWidth > root.clientWidth ? 'stable' : '';
  }
  /* open(from): shows dlg, and gives focus back to `from` when it closes, however it closes
     (Safari doesn't focus a clicked button or link, so the browser can't know). A press and
     release outside `box` closes it too. */
  function modal(dlg, box, onClose){
    var from = null, openedAt = 0, down = false;
    var outside = function(e){
      if (e.target !== dlg) return false;
      var r = box.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    dlg.addEventListener('pointerdown', function(e){ down = outside(e); });
    dlg.addEventListener('click', function(e){
      /* the second tap of a double tap on the opener lands out here: ignore it */
      if (down && outside(e) && Date.now() - openedAt > 400) dlg.close();
      down = false;
    });
    dlg.addEventListener('close', function(){ hold(false); onClose(); refocus(from); });
    return function(opener){
      if (dlg.open) return;
      from = opener; openedAt = Date.now(); down = false;
      dlg.showModal(); hold(true);
    };
  }
  function shut(dlg){ if (dlg && dlg.open) dlg.close(); }
  function refocus(el){ if (el && el.focus && d.contains(el)) { try { el.focus({ preventScroll: true }); } catch (x) { el.focus(); } } }

  /* ---------- sticky header ---------- */
  var bar = $('bar');
  if (bar){
    var onScroll = function(){ bar.classList.toggle('stuck', window.scrollY > 12); };
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- scroll spy: the bottom nav's own links define the sections ---------- */
  var bottomLinks = arr(d.querySelectorAll('.bottom-nav a[href^="#"]'));
  if (bottomLinks.length){
    var hrefs   = bottomLinks.map(function(a){ return a.getAttribute('href'); });
    var topLinks = hrefs.map(function(h){ return d.querySelector('nav.jump a[href="' + h + '"]'); });
    var targets = hrefs.map(function(h){ return d.querySelector(h); });
    var current = -1, ticking = false, pinned = -1;
    var navH = function(){ return bar ? bar.getBoundingClientRect().height : 52; };

    var setActive = function(i){
      if (i === current) return; current = i;
      [topLinks, bottomLinks].forEach(function(group){
        group.forEach(function(a, j){
          if (!a) return;
          if (j === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
      });
    };
    /* The last section whose top has crossed the sticky header wins. More reliable than
       IntersectionObserver when two short sections are on screen at once. At the very
       bottom of the page the last section wins outright: it may be too short to ever reach
       the header. (This replaces an invisible spacer that padded the page so it could,
       which left up to ~450px of empty space under the footer.) */
    var spy = function(){
      ticking = false;
      if (pinned >= 0){ setActive(pinned); return; }
      var active = 0;
      for (var i = 0; i < targets.length; i++){
        if (targets[i] && targets[i].getBoundingClientRect().top <= navH() + 24) active = i;
      }
      var root = d.documentElement;
      if (window.scrollY > 0 && window.innerHeight + window.scrollY >= root.scrollHeight - 2) active = targets.length - 1;
      setActive(active);
    };
    spy();
    var queue = function(){ if (!ticking){ ticking = true; requestAnimationFrame(spy); } };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    /* A tapped nav item is the reader's stated intent: keep it active through the smooth
       scroll it starts (and after, even if its section is too short to reach the header),
       until the reader scrolls on their own again. */
    bottomLinks.concat(topLinks).forEach(function(a){
      if (!a) return;
      a.addEventListener('click', function(e){
        var href = a.getAttribute('href'), i = hrefs.indexOf(href), target = targets[i];
        if (i < 0 || !target) return;
        e.preventDefault();
        pinned = i; setActive(i);
        /* take the reading position along, as a plain #link would */
        var head = target.querySelector('h2') || target;
        head.setAttribute('tabindex', '-1');
        try { head.focus({ preventScroll: true }); } catch (x) {}
        var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
        try { history.replaceState(history.state, '', href); } catch (x) {}
      });
    });
    ['wheel', 'touchstart', 'keydown'].forEach(function(type){
      window.addEventListener(type, function(){ if (pinned >= 0){ pinned = -1; queue(); } }, { passive: true });
    });
  }

  /* ---------- language menu: a button that shows a list of links ---------- */
  var langBtn = $('lang-btn'), drop = $('lang-drop');
  var closeDrop = function(){};
  if (langBtn && drop){
    var opts = arr(drop.querySelectorAll('.lang-opt'));
    /* opened in a new tab, the English page would send this visitor back to their language */
    if (root.lang !== 'en') opts[0].search = '?lang=en';
    var openDrop = function(focusList){
      drop.hidden = false; langBtn.setAttribute('aria-expanded', 'true');
      if (focusList) (drop.querySelector('.lang-opt.active') || opts[0]).focus();
    };
    closeDrop = function(returnFocus){
      if (drop.hidden) return;
      drop.hidden = true; langBtn.setAttribute('aria-expanded', 'false');
      if (returnFocus) langBtn.focus();
    };
    langBtn.addEventListener('click', function(e){
      e.stopPropagation();
      /* detail 0 = activated from the keyboard: move focus into the list */
      if (drop.hidden) openDrop(e.detail === 0); else closeDrop(false);
    });
    langBtn.addEventListener('keydown', function(e){
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); openDrop(true); }
    });
    drop.addEventListener('click', function(e){
      var o = e.target.closest('.lang-opt');
      if (!o || !window._i18n || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      /* _i18n remembers the choice, keeps the #section, and translates in place where there
         is no page to go to (404, offline copies) */
      e.preventDefault(); e.stopPropagation();
      window._i18n(o.getAttribute('data-lang'));
      closeDrop(true);
    });
    drop.addEventListener('keydown', function(e){
      var i = opts.indexOf(d.activeElement), n = opts.length;
      if (e.key === 'ArrowDown'){ e.preventDefault(); opts[(i + 1) % n].focus(); }
      else if (e.key === 'ArrowUp'){ e.preventDefault(); opts[(i - 1 + n) % n].focus(); }
      else if (e.key === 'Home'){ e.preventDefault(); opts[0].focus(); }
      else if (e.key === 'End'){ e.preventDefault(); opts[n - 1].focus(); }
      /* tabbing out of either end closes it; hidden a moment later, so the browser first
         moves focus on from where it was */
      else if (e.key === 'Tab' && i === (e.shiftKey ? 0 : n - 1)) setTimeout(function(){ closeDrop(false); }, 0);
    });
    var outside = function(e){ if (!drop.hidden && !drop.contains(e.target) && !langBtn.contains(e.target)) closeDrop(false); };
    d.addEventListener('click', outside);
    d.addEventListener('pointerdown', outside);   /* iOS: taps on plain text fire no click */
    d.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && !drop.hidden){ e.preventDefault(); closeDrop(true); }
    });
  }

  /* ---------- product switcher sheet ---------- */
  var guidesBtn = $('guides-btn'), sheet = $('product-sheet');
  if (guidesBtn && sheet && !sheet.showModal){
    guidesBtn.addEventListener('click', function(){ location.href = d.querySelector('.glyph').href; });
  } else if (guidesBtn && sheet){
    var sheetBody = sheet.querySelector('.sheet-body');
    var openSheet = modal(sheet, sheet, function(){ guidesBtn.setAttribute('aria-expanded', 'false'); });
    guidesBtn.addEventListener('click', function(){
      openSheet(guidesBtn);
      guidesBtn.setAttribute('aria-expanded', 'true');
      /* the current product's card is often below the fold of the sheet */
      var cur = sheet.querySelector('[aria-current="true"]');
      if (cur){
        var off = cur.getBoundingClientRect().top - sheetBody.getBoundingClientRect().top + sheetBody.scrollTop;
        sheetBody.scrollTop = Math.max(0, off - (sheetBody.clientHeight - cur.offsetHeight) / 2);
      }
    });
    $('sheet-close').addEventListener('click', function(){ sheet.close(); });

    /* Swipe down to close, only when the list is scrolled to its top, so scrolling the
       product list back up doesn't dismiss the sheet. */
    var startY = 0, startTop = 0, fromHead = false;
    sheet.addEventListener('touchstart', function(e){
      startY = e.touches[0].clientY; startTop = sheetBody.scrollTop;
      /* a swipe that starts on the handle or the title bar closes it wherever the list is
         scrolled; one that starts beside the sheet (the target is the dialog itself) doesn't */
      fromHead = e.target !== sheet && !sheetBody.contains(e.target);
    }, { passive: true });
    sheet.addEventListener('touchend', function(e){
      if (e.changedTouches[0].clientY - startY > 60 && (fromHead || startTop <= 0)) shut(sheet);
    }, { passive: true });
  }

  /* ---------- video player (Vimeo) ---------- */
  var vm = $('vm'), vmFrame = $('vm-iframe');
  if (vm && vmFrame && vm.showModal){
    /* A new frame each time, with its address set before it goes in. Changing the address of
       the one on the page adds a step to the browser history, and Back seems to do nothing. */
    var setFrame = function(src){
      var fresh = vmFrame.cloneNode(false);
      fresh.setAttribute('src', src);
      vmFrame.parentNode.replaceChild(fresh, vmFrame); vmFrame = fresh;
    };
    var openVideo = modal(vm, vm.querySelector('.vm-frame'), function(){ setFrame('about:blank'); });   /* stops playback */
    arr(d.querySelectorAll('.vid[data-vimeo]')).forEach(function(card){ card.setAttribute('aria-haspopup', 'dialog'); });
    d.addEventListener('click', function(e){
      var card = e.target.closest && e.target.closest('.vid[data-vimeo]');
      /* the card links to the video itself: "open in new tab" still does that */
      if (!card || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      var hash = card.getAttribute('data-vimeo-hash');
      setFrame('https://player.vimeo.com/video/' + encodeURIComponent(card.getAttribute('data-vimeo')) +
               '?autoplay=1&dnt=1' + (hash ? '&h=' + encodeURIComponent(hash) : ''));
      var title = card.querySelector('.vid-title');
      vmFrame.title = title ? title.textContent.trim() : 'Video';
      openVideo(card);
    });
    $('vm-close').addEventListener('click', function(){ vm.close(); });
  }

  /* ---------- store region: which G Pen store the store links go to ---------- */
  /* The static pages link to the US store. A visitor who belongs to another store gets that
     store instead, decided in this order: ?store= in the link, the store site they just came
     from, the store saved from last time, then the US. Nothing is guessed from a time zone or IP.
     To add a store: one entry here, a line in core.css, and build.py's accessories_html. base
     replaces https://gpen.com on every store link; register is the name of its Register page;
     langPrefix puts a language folder in front of the path; slash ends paths the way that
     store's own links do (saves a redirect). Where a store sells something under another
     address, the link carries data-<store>-href (the US-style address of that store's
     product), or data-<store>-href="" where that store doesn't sell it: core.css hides it. */
  var STORES = {
    us: { base: 'https://gpen.com' },
    ca: { base: 'https://ca.gpen.com', register: 'register', langPrefix: { fr: '/fr' }, slash: true },
    eu: { base: 'https://eu.gpen.com', register: 'register', slash: true,
          langPrefix: { de: '/de', es: '/es', fr: '/fr', it: '/it', pl: '/pl', pt: '/pt' } }
  };
  var STORE_LINK = /^https?:\/\/(?:www\.)?gpen\.com(?=[\/?#]|$)/i;
  /* no "/register/" written out in here: Google reads paths out of scripts, and listed
     help.gpen.com/register/ as a missing page */
  var REGISTER = /^.pages.register\/?(?=[?#]|$)/;
  var store;
  var from = d.referrer.match(/^https:\/\/(?:(ca|eu|www)\.)?gpen\.com(?:\/|$)/i);
  var chosen = ((location.search.match(/[?&]store=([a-z]{2})\b/i) || [])[1] || '').toLowerCase();
  if (!STORES[chosen]) chosen = from ? (STORES[from[1]] ? from[1] : 'us') : '';
  try {
    if (chosen) localStorage.setItem('gpen-store', chosen);
    else { var saved = localStorage.getItem('gpen-store'); if (STORES[saved]) chosen = saved; }
  } catch (x) {}
  store = chosen || 'us';
  function applyStore(){
    /* core.css hides anything this store doesn't sell */
    d.documentElement.setAttribute('data-store', store);
    if (store === 'us') return;
    var cfg = STORES[store];
    var prefix = (cfg.langPrefix || {})[(d.documentElement.lang || 'en').slice(0, 2).toLowerCase()] || '';
    arr(d.querySelectorAll('a[href]')).forEach(function(a){
      /* the US address is the source of truth: a language switch re-renders some links */
      var us = a.getAttribute('data-src-href') || a.getAttribute('href');
      if (!STORE_LINK.test(us)) return;
      a.setAttribute('data-src-href', us);
      var path = (a.getAttribute('data-' + store + '-href') || us).replace(STORE_LINK, '') || '/';
      if (REGISTER.test(path)) path = path.replace(REGISTER, '/' + cfg.register + '/');
      if (cfg.slash) path = path.replace(/^([^?#]*[^\/?#])(?=[?#]|$)/, '$1/');
      a.setAttribute('href', cfg.base + prefix + path);
    });
  }
  applyStore();
  /* a language change re-renders translated blocks and can move a Canadian visitor to the
     French store pages, so the links are worked out again after it */
  var langChange = window._i18n;
  if (langChange) window._i18n = function(lang){ langChange(lang); applyStore(); };

  /* ---------- deep links: /micro-ii/#faq-2 opens that answer, #help the question list ----------
     Support sends links like these; a target inside a closed <details> would land on a
     collapsed accordion, so every <details> around it opens first, then it scrolls into view. */
  function openTarget(){
    var id = location.hash.slice(1);
    try { id = decodeURIComponent(id); } catch (x) {}   /* "#50%" */
    var el = id && d.getElementById(id);
    if (!el) return;
    var opened = false;
    if (id === 'help'){ var faq = el.querySelector('details.collapsible'); if (faq && !faq.open){ faq.open = true; opened = true; } }
    for (var p = el; p; p = p.parentElement){
      if (p.tagName === 'DETAILS' && !p.open){ p.open = true; opened = true; }
    }
    if (opened) el.scrollIntoView({ block: 'start' });
  }
  openTarget();
  window.addEventListener('hashchange', openTarget);

  /* ---------- back/forward cache: restore the page with nothing left open ---------- */
  window.addEventListener('pageshow', function(e){
    if (!e.persisted) return;
    closeDrop(false); shut(vm); shut(sheet);
  });

  /* ---------- printing: the specs and answers print open ---------- */
  var opened = [];
  window.addEventListener('beforeprint', function(){
    opened = [].slice.call(d.querySelectorAll('main details:not([open])'));
    opened.forEach(function(x){ x.open = true; });
  });
  window.addEventListener('afterprint', function(){
    opened.forEach(function(x){ x.open = false; }); opened = [];
  });
})();
