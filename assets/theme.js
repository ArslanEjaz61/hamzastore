/* Mushoor theme scripts — no dependencies. */
(function () {
  'use strict';

  var T = window.theme || {};
  var S = T.strings || {};

  /* ---------- helpers ---------- */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function formatMoney(cents) {
    var format = T.moneyFormat || 'Rs.{{amount}}';
    cents = Number(cents) || 0;
    function withDelimiters(num, precision, thousands, decimal) {
      var parts = (num / 100).toFixed(precision).split('.');
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
      return parts[1] ? parts[0] + decimal + parts[1] : parts[0];
    }
    return format.replace(/\{\{\s*(\w+)\s*\}\}/, function (_, key) {
      switch (key) {
        case 'amount_no_decimals': return withDelimiters(cents, 0, ',', '.');
        case 'amount_with_comma_separator': return withDelimiters(cents, 2, '.', ',');
        case 'amount_no_decimals_with_comma_separator': return withDelimiters(cents, 0, '.', ',');
        case 'amount_with_apostrophe_separator': return withDelimiters(cents, 2, "'", '.');
        default: return withDelimiters(cents, 2, ',', '.');
      }
    });
  }

  function imageUrl(src, width) {
    if (!src) return '';
    try {
      var url = new URL(src, window.location.origin);
      url.searchParams.set('width', width);
      return url.toString();
    } catch (e) { return src; }
  }

  /* ---------- drawers (cart, menu, filters) ---------- */
  var lastFocus = null;

  function openDrawer(drawer) {
    if (!drawer) return;
    lastFocus = document.activeElement;
    drawer.hidden = false;
    document.body.classList.add('is-locked');
    // next frame so the transition runs
    requestAnimationFrame(function () {
      drawer.classList.add('is-open');
      var panel = $('.drawer__panel', drawer);
      if (panel) panel.focus();
    });
    $$('[aria-controls="' + drawer.id + '"]').forEach(function (b) { b.setAttribute('aria-expanded', 'true'); });
  }

  function closeDrawer(drawer) {
    if (!drawer || drawer.hidden) return;
    drawer.classList.remove('is-open');
    document.body.classList.remove('is-locked');
    $$('[aria-controls="' + drawer.id + '"]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
    setTimeout(function () { drawer.hidden = true; }, 300);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener('click', function (e) {
    var closer = e.target.closest('[data-drawer-close]');
    if (closer) { closeDrawer(closer.closest('.drawer')); return; }

    if (e.target.closest('[data-menu-open]')) { openDrawer($('[data-menu-drawer]')); return; }
    if (e.target.closest('[data-filter-open]')) { openDrawer($('[data-filter-drawer]')); return; }

    var cartOpen = e.target.closest('[data-cart-open]');
    if (cartOpen && $('[data-cart-drawer]') && !document.body.classList.contains('template-cart')) {
      e.preventDefault();
      refreshCart().then(function () { openDrawer($('[data-cart-drawer]')); });
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') $$('.drawer.is-open').forEach(closeDrawer);
  });

  /* ---------- cart ---------- */
  function renderCart(cart) {
    var count = cart.item_count;
    $$('[data-cart-count]').forEach(function (el) { el.textContent = count; el.hidden = count === 0; });
    $$('[data-cart-count-label]').forEach(function (el) { el.textContent = '(' + count + ')'; });
    $$('[data-cart-subtotal]').forEach(function (el) { el.textContent = formatMoney(cart.total_price); });

    var list = $('[data-cart-items]');
    var footer = $('[data-cart-footer]');
    if (!list) return;

    if (count === 0) {
      list.innerHTML =
        '<div class="cart-empty"><p>' + escapeHtml(S.cartEmpty) + '</p>' +
        '<a class="btn" href="/collections/all">Start shopping</a></div>';
      if (footer) footer.hidden = true;
    } else {
      if (footer) footer.hidden = false;
      list.innerHTML = cart.items.map(function (item, i) {
        var line = i + 1;
        var variant = item.variant_title && item.variant_title !== 'Default Title' ? '<p class="cart-item__variant">' + escapeHtml(item.variant_title) + '</p>' : '';
        var img = item.image ? '<img src="' + escapeHtml(imageUrl(item.image, 200)) + '" alt="" width="84" height="84" loading="lazy">' : '';
        return (
          '<div class="cart-item">' +
            '<a class="cart-item__img" href="' + escapeHtml(item.url) + '">' + img + '</a>' +
            '<div>' +
              '<a class="cart-item__title" href="' + escapeHtml(item.url) + '">' + escapeHtml(item.product_title) + '</a>' +
              variant +
              '<div class="cart-item__row">' +
                '<div class="qty qty--sm">' +
                  '<button type="button" class="qty__btn" data-line="' + line + '" data-qty-change="' + (item.quantity - 1) + '" aria-label="Decrease quantity">&minus;</button>' +
                  '<span class="qty__input tabular" style="display:grid;place-items:center">' + item.quantity + '</span>' +
                  '<button type="button" class="qty__btn" data-line="' + line + '" data-qty-change="' + (item.quantity + 1) + '" aria-label="Increase quantity">+</button>' +
                '</div>' +
                '<span class="cart-item__price tabular">' + formatMoney(item.final_line_price) + '</span>' +
              '</div>' +
              '<button type="button" class="cart-item__remove" data-line="' + line + '" data-qty-change="0">' + escapeHtml(S.remove) + '</button>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }
    renderShippingBar(cart.total_price);
  }

  function renderShippingBar(total) {
    var bar = $('[data-shipping-bar]');
    var threshold = Number(T.freeShippingThreshold) || 0;
    if (!bar || threshold <= 0) return;
    bar.hidden = false;
    var left = threshold - total;
    var pct = Math.min(100, Math.round((total / threshold) * 100));
    $('[data-shipping-fill]', bar).style.width = pct + '%';
    $('[data-shipping-text]', bar).textContent = left > 0
      ? (S.freeShippingLeft || '').replace('[amount]', formatMoney(left))
      : S.freeShippingDone;
  }

  function refreshCart() {
    return fetch(T.routes.cartJs, { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (cart) { renderCart(cart); return cart; })
      .catch(function () {});
  }

  function changeLine(line, quantity) {
    return fetch(T.routes.cartChange, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ line: Number(line), quantity: Math.max(0, Number(quantity)) })
    })
      .then(function (r) { return r.json(); })
      .then(renderCart);
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-qty-change]');
    if (!btn || !btn.closest('[data-cart-drawer]')) return;
    btn.disabled = true;
    changeLine(btn.getAttribute('data-line'), btn.getAttribute('data-qty-change'));
  });

  /* AJAX add to cart for every .js-product-form */
  document.addEventListener('submit', function (e) {
    var form = e.target.closest('.js-product-form');
    if (!form || !T.cartDrawer || !window.fetch) return;
    // Cash on Delivery / checkout button: let the browser post the form and go to checkout.
    if (e.submitter && e.submitter.name === 'checkout') return;
    e.preventDefault();

    var button = $('[type="submit"]', form);
    var errorEl = $('[data-form-error]', form);
    var label = button ? button.innerHTML : '';
    if (button) { button.disabled = true; button.textContent = S.adding; }
    if (errorEl) errorEl.hidden = true;

    fetch(T.routes.cartAdd, {
      method: 'POST',
      headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: new FormData(form)
    })
      .then(function (r) {
        return r.json().then(function (data) {
          if (!r.ok) throw new Error(data.description || data.message || S.addError);
          return data;
        });
      })
      .then(function () { return refreshCart(); })
      .then(function () { openDrawer($('[data-cart-drawer]')); })
      .catch(function (err) {
        if (errorEl) { errorEl.textContent = err.message || S.addError; errorEl.hidden = false; }
        else { window.alert(err.message || S.addError); }
      })
      .finally(function () {
        if (button) { button.disabled = false; button.innerHTML = label; }
      });
  });

  /* ---------- announcement rotation ---------- */
  $$('[data-announcement]').forEach(function (bar) {
    var items = $$('.announcement__item', bar);
    if (items.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var i = 0;
    setInterval(function () {
      items[i].classList.remove('is-active');
      i = (i + 1) % items.length;
      items[i].classList.add('is-active');
    }, 4000);
  });

  /* ---------- slideshow ---------- */
  $$('[data-slideshow]').forEach(function (root) {
    var slides = $$('.slide', root);
    var dots = $$('[data-slide-to]', root);
    if (slides.length < 2) return;
    var index = 0;
    var timer = null;
    var autoplay = root.getAttribute('data-autoplay') === 'true' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var speed = Number(root.getAttribute('data-speed')) || 6000;

    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function videoOf(i) { return slides[i].querySelector('video'); }
    function playActive() {
      slides.forEach(function (s, i) {
        var v = videoOf(i);
        if (!v) return;
        if (i === index && !reduce) { v.currentTime = 0; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
        else v.pause();
      });
    }
    function go(n) {
      slides[index].classList.remove('is-active');
      slides[index].setAttribute('aria-hidden', 'true');
      if (dots[index]) dots[index].classList.remove('is-active');
      index = (n + slides.length) % slides.length;
      slides[index].classList.add('is-active');
      slides[index].removeAttribute('aria-hidden');
      if (dots[index]) dots[index].classList.add('is-active');
      playActive();
      start();
    }
    function stop() { if (timer) clearInterval(timer); timer = null; }
    // A video slide plays to its end, then the next slide shows; other slides use the timer.
    function start() {
      stop();
      if (!autoplay || videoOf(index)) return;
      timer = setInterval(function () { go(index + 1); }, speed);
    }
    slides.forEach(function (s, i) {
      var v = videoOf(i);
      if (v) v.addEventListener('ended', function () { if (autoplay && i === index) go(index + 1); });
    });

    var prev = $('[data-slide-prev]', root);
    var next = $('[data-slide-next]', root);
    if (prev) prev.addEventListener('click', function () { go(index - 1); });
    if (next) next.addEventListener('click', function () { go(index + 1); });
    dots.forEach(function (d) { d.addEventListener('click', function () { go(Number(d.getAttribute('data-slide-to'))); }); });

    // swipe
    var x0 = null;
    root.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) { go(dx < 0 ? index + 1 : index - 1); }
      x0 = null;
    });

    root.addEventListener('mouseenter', stop);
    root.addEventListener('mouseleave', start);
    root.addEventListener('focusin', stop);
    start();
  });

  /* ---------- product carousel ---------- */
  $$('[data-carousel]').forEach(function (root) {
    var track = $('[data-carousel-track]', root);
    var prev = $('[data-carousel-prev]', root);
    var next = $('[data-carousel-next]', root);
    if (!track) return;
    function step() { var item = track.firstElementChild; return item ? item.getBoundingClientRect().width + 16 : 300; }
    function update() {
      if (prev) prev.disabled = track.scrollLeft <= 4;
      if (next) next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    }
    if (prev) prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'smooth' }); });
    if (next) next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'smooth' }); });
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });

  /* ---------- quantity steppers (product page) ---------- */
  document.addEventListener('click', function (e) {
    var minus = e.target.closest('[data-qty-minus]');
    var plus = e.target.closest('[data-qty-plus]');
    if (!minus && !plus) return;
    var input = $('input', (minus || plus).closest('[data-qty]'));
    var v = Number(input.value) || 1;
    input.value = Math.max(1, v + (plus ? 1 : -1));
  });

  /* ---------- product page: gallery + variants ---------- */
  $$('[data-product-section]').forEach(function (section) {
    var jsonEl = $('[data-product-json]', section);
    var product = null;
    try { product = jsonEl ? JSON.parse(jsonEl.textContent) : null; } catch (e) { product = null; }

    var slides = $$('.gallery__slide', section);
    var thumbs = $$('[data-thumb]', section);

    function showMedia(id) {
      if (!id) return;
      slides.forEach(function (s) { s.classList.toggle('is-active', s.getAttribute('data-media-id') === String(id)); });
      thumbs.forEach(function (t) { t.classList.toggle('is-active', t.getAttribute('data-thumb') === String(id)); });
    }
    thumbs.forEach(function (t) { t.addEventListener('click', function () { showMedia(t.getAttribute('data-thumb')); }); });

    /* "Order on WhatsApp": build the message from the chosen variant + quantity */
    var wa = $('[data-wa-order]', section);
    if (wa && T.whatsapp) {
      wa.addEventListener('click', function () {
        var form = $('.js-product-form', section);
        var idEl = form && $('[data-variant-id]', form);
        var qtyEl = form && $('input[name="quantity"]', form);
        var variant = product && product.variants.filter(function (v) { return String(v.id) === (idEl && idEl.value); })[0];
        var lines = [T.whatsappMessage || 'Hello!', product ? product.title : document.title];
        if (variant && variant.title && variant.title !== 'Default Title') lines.push('Option: ' + variant.title);
        lines.push('Quantity: ' + ((qtyEl && qtyEl.value) || 1));
        if (variant) lines.push('Price: ' + formatMoney(variant.price));
        lines.push(window.location.origin + (product ? '/products/' + product.handle : window.location.pathname));
        wa.href = 'https://wa.me/' + T.whatsapp + '?text=' + encodeURIComponent(lines.join('\n'));
      });
    }

    if (!product || !product.variants || product.variants.length < 2) return;

    var form = $('.js-product-form', section);
    var idInput = $('[data-variant-id]', section);
    var addBtn = $('[data-add-button]', section);
    var codBtn = $('[data-cod-button]', section);
    var priceCurrent = $('[data-price-current]', section);
    var priceCompare = $('[data-price-compare]', section);
    var priceWrap = $('[data-price]', section);
    var badge = $('[data-sale-badge]', section);

    function selectedOptions() {
      return $$('fieldset[data-option-index]', form).map(function (fs) {
        var checked = $('input:checked', fs);
        return checked ? checked.value : null;
      });
    }

    function onChange() {
      var opts = selectedOptions();
      $$('fieldset[data-option-index]', form).forEach(function (fs, i) {
        var label = $('[data-option-value]', fs);
        if (label) label.textContent = opts[i] || '';
      });
      var variant = product.variants.find(function (v) {
        return v.options.every(function (o, i) { return o === opts[i]; });
      });

      if (!variant) {
        addBtn.disabled = true;
        if (codBtn) codBtn.disabled = true;
        addBtn.textContent = S.unavailable;
        return;
      }

      idInput.value = variant.id;
      addBtn.disabled = !variant.available;
      if (codBtn) codBtn.disabled = !variant.available;
      addBtn.textContent = variant.available ? S.addToCart : S.soldOut;

      priceCurrent.textContent = formatMoney(variant.price);
      var onSale = variant.compare_at_price && variant.compare_at_price > variant.price;
      priceWrap.classList.toggle('price--on-sale', !!onSale);
      priceCompare.hidden = !onSale;
      priceCompare.textContent = onSale ? formatMoney(variant.compare_at_price) : '';
      if (badge) {
        badge.hidden = !onSale;
        if (onSale) badge.textContent = '-' + Math.round(((variant.compare_at_price - variant.price) * 100) / variant.compare_at_price) + '%';
      }

      if (variant.featured_media) showMedia(variant.featured_media.id);

      var url = new URL(window.location.href);
      url.searchParams.set('variant', variant.id);
      window.history.replaceState({}, '', url.toString());
    }

    $$('[data-option-input]', form).forEach(function (input) { input.addEventListener('change', onChange); });
  });

  /* ---------- product recommendations ---------- */
  $$('[data-recommendations]').forEach(function (el) {
    var url = el.getAttribute('data-url');
    if (!url || el.children.length) return;
    fetch(url)
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var tmp = document.createElement('div');
        tmp.innerHTML = html;
        var fresh = tmp.querySelector('[data-recommendations]');
        if (fresh && fresh.innerHTML.trim()) el.innerHTML = fresh.innerHTML;
        else el.hidden = true;
      })
      .catch(function () { el.hidden = true; });
  });

  /* ---------- collection sort ---------- */
  $$('[data-sort-select]').forEach(function (select) {
    select.addEventListener('change', function () { select.form.submit(); });
  });
})();
