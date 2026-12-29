(() => {
  'use strict';
  const P = window.Prism,
    S = window.Studio;
  const $ = (id) => document.getElementById(id);
  const map = $('map'),
    channels = [$('r'), $('g'), $('b')],
    zoomButtons = [...document.querySelectorAll('[data-z]')];
  const key = 'prismwalk.palette.v1';
  let colors = ['1C2041', '7665F5', 'E989CC', 'FFA15E', 'FFEBAB'];
  try {
    const list = localStorage.getItem(key);
    if (list !== null) colors = S.palette(JSON.parse(list));
  } catch {}
  let i = P.fromRGB(255, 131, 101),
    zoom = 1,
    tile,
    tracing = false,
    timer,
    notice;
  let hex, block;
  function tell(text) {
    clearTimeout(notice);
    $('notice').textContent = text;
    $('notice').hidden = false;
    notice = setTimeout(() => ($('notice').hidden = true), 3500);
  }
  function outline() {
    const ctx = $('trace').getContext('2d');
    ctx.clearRect(0, 0, 1024, 1024);
    if (!tracing) return;
    ctx.beginPath();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    S.trace(tile).forEach(([x, y], j) => (j ? ctx.lineTo(x * 32, y * 32) : ctx.moveTo(x * 32, y * 32)));
    ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  function updateTile() {
    const next = S.view(i, zoom);
    if (next.key === tile?.key) return;
    tile = next;
    map.width = map.height = tile.samples;
    const ctx = map.getContext('2d');
    const pixels = ctx.createImageData(tile.samples, tile.samples);
    S.raster(tile, pixels.data);
    ctx.putImageData(pixels, 0, 0);
    outline();
    $('hover').hidden = true;
  }
  function refreshPalette() {
    const saved = colors.includes(hex);
    $('save').textContent = saved
      ? 'Added to palette'
      : colors.length >= 8
        ? 'Palette full · remove a color'
        : '+ Add to palette';
    $('save').disabled = saved || colors.length >= 8;
    $('export').disabled = colors.length === 0;
    $('paletteCount').textContent = colors.length + ' / 8';
    if (!colors.length) {
      $('contrast').textContent = '';
      return;
    }
    const ratio = S.contrast(hex, colors[0]);
    $('contrast').textContent =
      `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1 against #${colors[0]} · ${ratio >= 4.5 ? 'Meets' : 'Below'} AA for normal text`;
  }
  function renderColors() {
    $('colors').replaceChildren();
    if (!colors.length) {
      const empty = document.createElement('p');
      empty.textContent = 'Pick a color and add it here.';
      $('colors').append(empty);
    }
    colors.forEach((c, j) => {
      const slot = document.createElement('div');
      slot.className = 'chip';
      const select = document.createElement('button'),
        remove = document.createElement('button');
      slot.style.setProperty('--chip', '#' + c);
      slot.style.setProperty('--text', S.ink(c));
      select.className = 'pick';
      select.title = 'Select #' + c;
      select.setAttribute('aria-label', select.title);
      select.onclick = () => choose(P.fromRGB(...P.parseHex(c)));
      remove.className = 'remove';
      remove.title = 'Remove #' + c;
      remove.setAttribute('aria-label', remove.title);
      remove.textContent = '×';
      remove.onclick = () => {
        colors.splice(j, 1);
        storePalette();
      };
      slot.append(select, remove);
      $('colors').append(slot);
    });
  }
  function storePalette() {
    try {
      localStorage.setItem(key, JSON.stringify(colors));
    } catch {
      tell('Palette available for this session only');
    }
    renderColors();
    refreshPalette();
  }
  function render() {
    updateTile();
    const rgb = P.color(i),
      [x, y] = P.position(i);
    hex = P.hex(rgb);
    block = Math.floor(i / P.BLOCK);
    document.body.style.setProperty('--color', '#' + hex);
    document.body.style.setProperty('--ink', S.ink(hex));
    $('target').style.left = ((x + 0.5 - tile.left) / tile.size) * 100 + '%';
    $('target').style.top = ((y + 0.5 - tile.top) / tile.size) * 100 + '%';
    $('coords').textContent = `X ${x}  ·  Y ${y}`;
    $('hex').value = '#' + hex;
    channels.forEach((el, d) => {
      el.value = rgb[d];
      el.nextElementSibling.value = rgb[d];
      const low = [...rgb],
        high = [...rgb];
      low[d] = 0;
      high[d] = 255;
      el.style.background = `linear-gradient(90deg,#${P.hex(low)},#${P.hex(high)})`;
    });
    $('line').innerHTML = `<em>paint</em>(${x}, ${y}, 0x${hex});`;
    $('number').value = (i + 1).toLocaleString('en-US');
    $('step').value = i + 1;
    const pct = (i / (P.COUNT - 1)) * 100;
    $('step').style.background = `linear-gradient(to right,#b5bac3 ${pct}%,#393b41 ${pct}%)`;
    $('prev').disabled = i === 0;
    $('next').disabled = i === P.COUNT - 1;
    $('blockNum').textContent = String(block + 1).padStart(3, '0');
    zoomButtons.forEach((btn) => btn.setAttribute('aria-pressed', Number(btn.dataset.z) === zoom));
    refreshPalette();
  }
  function pause() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
    $('playIcon').setAttribute('d', 'M7 4 20 12 7 20Z');
    $('play').setAttribute('aria-label', 'Play color tour');
    $('play').title = 'Play a sampled tour';
  }
  function choose(n) {
    pause();
    i = Math.min(P.COUNT - 1, Math.max(0, n));
    render();
  }
  $('play').onclick = () => {
    if (timer) return pause();
    if (i === P.COUNT - 1) i = 0;
    $('playIcon').setAttribute('d', 'M6 4h4v16H6zM14 4h4v16h-4z');
    $('play').setAttribute('aria-label', 'Pause color tour');
    $('play').title = 'Pause';
    const stride = Math.max(1, Math.floor(tile.size ** 2 / 1024));
    timer = setInterval(() => {
      i = Math.min(i + stride, P.COUNT - 1);
      render();
      if (i === P.COUNT - 1) pause();
    }, 85);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  $('prev').onclick = () => choose(i - 1);
  $('next').onclick = () => choose(i + 1);
  $('step').oninput = (e) => choose(Number(e.target.value) - 1);
  $('random').onclick = () => choose(Math.floor(Math.random() * P.COUNT));
  $('guide').onclick = () => {
    pause();
    $('info').showModal();
  };
  $('pathToggle').onclick = () => {
    tracing = !tracing;
    $('pathToggle').setAttribute('aria-pressed', tracing);
    outline();
  };
  zoomButtons.forEach(
    (btn) =>
      (btn.onclick = () => {
        zoom = Number(btn.dataset.z);
        choose(i);
      }),
  );
  channels.forEach(
    (el) => (el.oninput = () => choose(P.fromRGB(...channels.map((d) => Number(d.value))))),
  );
  function edit(field, form, parse, message) {
    const input = $(field);
    input.onfocus = () => {
      pause();
      input.select();
    };
    function apply() {
      try {
        choose(parse(input.value));
      } catch {
        tell(message);
        render();
      }
    }
    input.onchange = apply;
    $(form).onsubmit = (e) => {
      e.preventDefault();
      apply();
      input.blur();
    };
    input.onkeydown = (e) => {
      if (e.key === 'Escape') {
        render();
        input.blur();
      }
    };
  }
  edit('hex', 'search', (v) => P.fromRGB(...P.parseHex(v)), 'Enter a 3 or 6 digit hex color');
  edit('number', 'jump', S.jump, 'Enter a line from 1 to 16,777,216');
  function locate(e) {
    const b = map.getBoundingClientRect();
    const x = e.clientX - b.left,
      y = e.clientY - b.top;
    const index = S.sample(tile, x / b.width, y / b.height);
    if (e.type === 'pointerdown' || map.hasPointerCapture(e.pointerId)) {
      $('hover').hidden = true;
      choose(index);
    } else if (e.pointerType === 'mouse') {
      const hover = $('hover');
      hover.hidden = false;
      hover.textContent = '#' + P.hex(P.color(index));
      hover.style.left = Math.min(b.width - 81, x + 13) + 'px';
      hover.style.top = (y < 42 ? y + 18 : y - 38) + 'px';
    }
  }
  map.onpointerdown = (e) => {
    if (e.button === 0) {
      map.setPointerCapture(e.pointerId);
      locate(e);
    }
  };
  map.onpointermove = locate;
  map.onpointerleave = () => ($('hover').hidden = true);
  map.onkeydown = (e) => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!move) return;
    e.preventDefault();
    const next = P.position(i).map((v, d) => Math.max(0, Math.min(P.SIZE - 1, v + move[d])));
    choose(P.fromXY(...next));
  };
  async function copy(text, success) {
    pause();
    try {
      await navigator.clipboard.writeText(text);
      tell(success);
    } catch {
      window.prompt('Copy this value', text);
    }
  }
  $('copy').onclick = () => copy('#' + hex, 'Copied #' + hex);
  $('share').onclick = () => copy(location.href.split('#')[0] + '#' + hex, 'Color link copied');
  $('save').onclick = () => {
    pause();
    if (colors.length < 8 && !colors.includes(hex)) {
      colors.push(hex);
      storePalette();
    }
  };
  function download(name, value, type) {
    const a = document.createElement('a');
    a.download = name;
    a.href = URL.createObjectURL(new Blob([value], { type }));
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  $('export').onclick = () => download('prismwalk.css', S.css(colors), 'text/css');
  $('block').onclick = () => {
    pause();
    download(
      'prismwalk-' + $('blockNum').textContent + '.js',
      P.source(block * P.BLOCK, P.BLOCK),
      'text/javascript',
    );
  };
  function readLink() {
    if (location.hash)
      try {
        i = P.fromRGB(...P.parseHex(location.hash));
      } catch {
        tell('Invalid color link');
      }
    choose(i);
  }
  window.addEventListener('hashchange', readLink);
  renderColors();
  readLink();
})();
