(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const geo = window.YANGMEI_GEO;
  const imagery = window.YM_IMAGERY;
  const { placeGroups, places, routes, chapters, questions } = window.YM_LESSONS;
  const coordinates = new Map((geo?.places || []).map((place) => [place.id, place.point]));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const placeButtons = new Map();
  const routeButtons = new Map();
  let scene;
  let selected = 'front';
  let activeRoute = null;
  let tab = 'places';
  let layer = 'model';
  let running = true;
  let signalPhase = 'wait';
  let labels = true;
  let installEvent;
  let audioEnabled = false;
  let audioContext;
  let toastTimer;
  let chapterIndex = 0;
  let offset = 0;
  let startedAt = 0;
  let playing = false;
  let moved = false;
  let questionIndex = 0;
  let correctCount = 0;
  const narration = new Audio();
  narration.preload = 'none';

  function button(label, action, className = 'outline-button') {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = className;
    control.textContent = label;
    control.addEventListener('click', action);
    return control;
  }

  function icon(name) {
    const svg = document.createElementNS(svgNamespace, 'svg');
    const use = document.createElementNS(svgNamespace, 'use');
    use.setAttribute('href', '#' + name);
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    return svg;
  }

  function link(label, href, className = '') {
    const element = document.createElement('a');
    element.href = href;
    element.textContent = label;
    element.className = className;
    element.target = '_blank';
    element.rel = 'noopener noreferrer';
    return element;
  }

  function toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3600);
  }

  function showMap() {
    $('explore').scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'start' });
  }

  function showTab(id, focus = false) {
    tab = id;
    for (const name of ['places', 'routes', 'media']) {
      const isSelected = name === id;
      const trigger = $('tab-' + name);
      trigger.setAttribute('aria-selected', String(isSelected));
      trigger.tabIndex = isSelected ? 0 : -1;
      $('panel-' + name).hidden = !isSelected;
      if (isSelected && focus) trigger.focus();
    }
    if (id === 'media') renderMedia();
  }

  function appendMedia(label, url) {
    if (!url) return;
    const item = link(label, url, 'media-link');
    item.prepend(icon('i-image'));
    $('media-links').append(item);
  }

  function renderMedia() {
    const place = places[selected];
    const point = coordinates.get(place.simulation ? 'front' : selected);
    $('media-place').textContent = place.title;
    $('media-preview').replaceChildren();
    $('media-preview').hidden = true;
    $('media-links').replaceChildren();
    $('media-note').textContent = navigator.onLine
      ? '街景會開啟 Google Maps 的鄰近全景。步道和校門內的涵蓋情形依 Google 圖資而異。'
      : '目前離線。空拍、街景和校方照片需連線後開啟。';
    if (!imagery) return;
    if (point) {
      const [lon, lat] = point;
      appendMedia('Google Maps 街景', imagery.streetView(lat, lon));
      appendMedia('Google Maps 衛星地圖', imagery.map(lat, lon, 17, true));
    }
    if (place.campus) {
      const { campus } = imagery;
      if (navigator.onLine) {
        const image = document.createElement('img');
        image.src = campus.mapImage;
        image.alt = campus.mapAlt;
        image.width = 1200;
        image.height = 1200;
        image.decoding = 'async';
        const caption = document.createElement('p');
        caption.textContent = campus.source + ' · 官方校園安全圖';
        const imageLink = link('', campus.map);
        imageLink.append(image);
        image.addEventListener('error', () => {
          if ($('media-preview').contains(image)) $('media-preview').hidden = true;
        });
        $('media-preview').append(imageLink, caption);
        $('media-preview').hidden = false;
      }
      appendMedia('楊梅高中官方校園配置圖', campus.map);
      appendMedia('楊梅高中校景相簿', campus.album);
      appendMedia('校方正門實照', campus.front);
      const panoramaControl = button('在此觀看校園 360° 空拍（2021）', () => {
        if (!navigator.onLine) {
          toast('校園 360° 空拍需連線。');
          return;
        }
        const frame = document.createElement('iframe');
        frame.className = 'campus-panorama';
        frame.title = '楊梅高中 2021 年航拍全景';
        frame.src = campus.panorama;
        frame.allowFullscreen = true;
        const outside = link('在新分頁開啟 360° 空拍', campus.panorama, 'media-link');
        panoramaControl.replaceWith(frame, outside);
      }, 'outline-button media-link');
      $('media-links').append(panoramaControl);
      appendMedia('校園空拍影片及照片（2021）', campus.droneArticle);
    }
    if (selected === 'station') appendMedia('臺鐵後站實照', imagery.station);
    if (selected === 'industry') appendMedia('幼獅產業園區資料', imagery.park);
  }

  function selectPlace(id, options = {}) {
    if (!Object.hasOwn(places, id)) return;
    const { focus = true, preserveTab = false, manual = true } = options;
    if (manual) pauseFilm();
    selected = id;
    const place = places[id];
    $('place-tag').textContent = place.tag;
    $('place-title').textContent = place.title;
    $('place-description').textContent = place.description;
    $('map-state').textContent = id === 'front' ? '校門近景' : place.title;
    for (const [name, control] of placeButtons) control.setAttribute('aria-pressed', String(id === name));
    $('map').querySelectorAll('.fallback-map [data-place]').forEach((marker) => {
      marker.classList.toggle('active-place', marker.dataset.place === id);
    });
    if (focus) scene?.focus(id);
    if (!preserveTab) showTab('places');
    else if (tab === 'media') renderMedia();
  }

  function appendPlaces() {
    for (const [groupTitle, ids] of placeGroups) {
      const group = document.createElement('section');
      const heading = document.createElement('h3');
      heading.textContent = groupTitle;
      const list = document.createElement('div');
      list.className = 'place-list';
      for (const id of ids.filter((name) => coordinates.has(name))) {
        const control = button(places[id].button, () => selectPlace(id), '');
        placeButtons.set(id, control);
        list.append(control);
      }
      group.className = 'place-group';
      group.append(heading, list);
      $('places-list').append(group);
    }
  }

  function setRoute(id, userSelected = false) {
    activeRoute = id;
    scene?.setRoute(id);
    if (!scene) drawFallback();
    for (const [routeId, control] of routeButtons) control.setAttribute('aria-pressed', String(id === routeId));
    $('clear-route').hidden = !id;
    const route = routes.find((item) => item.id === id);
    $('route-detail').hidden = !route;
    $('route-detail').replaceChildren();
    if (!route) return;
    const note = document.createElement('p');
    note.textContent = route.note;
    const stops = document.createElement('div');
    stops.className = 'route-stops';
    for (const stop of route.stops) {
      stops.append(button(places[stop].button, () => selectPlace(stop, { preserveTab: true })));
    }
    $('route-detail').append(note, stops);
    if (userSelected) {
      pauseFilm();
      scene?.overview();
      $('map-state').textContent = route.title;
    }
  }

  function appendRoutes() {
    for (const route of routes) {
      const control = button('', () => setRoute(route.id, true), 'route-button');
      const box = document.createElement('span');
      box.className = 'route-icon';
      box.append(icon('i-route'));
      const title = document.createElement('strong');
      title.textContent = route.title;
      const subtitle = document.createElement('small');
      subtitle.textContent = route.subtitle;
      const group = document.createElement('span');
      group.append(title, subtitle);
      control.append(box, group);
      control.setAttribute('aria-pressed', 'false');
      routeButtons.set(route.id, control);
      $('route-list').append(control);
    }
  }

  function displayLayer(name) {
    $('model-layer').setAttribute('aria-pressed', String(name === 'model'));
    $('aerial-layer').setAttribute('aria-pressed', String(name === 'aerial'));
    $('base-attribution').textContent = name === 'aerial'
      ? '© OpenStreetMap • ' + imagery.aerial.credit
      : '© OpenStreetMap 貢獻者';
  }

  async function changeLayer(name) {
    const message = $('layer-message');
    message.hidden = name !== 'aerial';
    if (name === 'aerial') {
      message.textContent = navigator.onLine ? '正在載入國土測繪中心空拍…' : '空拍底圖需連線。';
      if (!navigator.onLine) return;
    }
    if (!scene) {
      layer = name;
      displayLayer(layer);
      drawFallback();
      return;
    }
    await scene.setLayer(name);
  }

  function onLayerChange({ state, layer: resolved, message }) {
    layer = resolved;
    displayLayer(resolved);
    $('layer-message').textContent = message || '';
    $('layer-message').hidden = state === 'ready' && !message;
  }

  function drawFallback() {
    if (!geo) {
      $('map-loading').hidden = false;
      $('map-loading').textContent = '地圖資料無法讀取。請從完整網站資料夾開啟。';
      return;
    }
    $('map-loading').hidden = true;
    $('map').querySelector('.fallback-map')?.remove();
    const svg = document.createElementNS(svgNamespace, 'svg');
    svg.classList.add('fallback-map');
    svg.setAttribute('viewBox', '0 0 800 480');
    svg.setAttribute('aria-label', '楊梅高中周邊 2D 備用路網');
    const [w, s, e, n] = geo.bounds;
    const xy = ([lon, lat]) => [(lon - w) * 800 / (e - w), (n - lat) * 480 / (n - s)];
    if (layer === 'aerial') {
      const image = document.createElementNS(svgNamespace, 'image');
      image.setAttribute('href', imagery.aerial.url);
      image.setAttribute('width', '800');
      image.setAttribute('height', '480');
      image.setAttribute('preserveAspectRatio', 'none');
      image.addEventListener('load', () => { if (layer === 'aerial') $('layer-message').hidden = true; });
      image.addEventListener('error', () => {
        if (layer !== 'aerial') return;
        layer = 'model';
        displayLayer(layer);
        drawFallback();
        $('layer-message').textContent = '空拍底圖目前無法載入。顯示 2D 路網。';
      });
      svg.append(image);
    }
    function addLine(points, stroke, width) {
      const shape = document.createElementNS(svgNamespace, 'polyline');
      shape.setAttribute('points', points.map(xy).join(' '));
      shape.setAttribute('fill', 'none');
      shape.setAttribute('stroke', stroke);
      shape.setAttribute('stroke-width', width);
      svg.append(shape);
    }
    for (const road of geo.roads) addLine(road.points, road.name ? '#ece6c9' : '#a5bba2', road.name ? 1.6 : 0.8);
    for (const route of geo.routes.filter((record) => record.id === activeRoute)) addLine(route.points, '#137e70', 4);
    if (labels) {
      for (const [id, point] of coordinates) {
        if (!Object.hasOwn(places, id)) continue;
        const [x, y] = xy(point);
        const marker = document.createElementNS(svgNamespace, 'circle');
        marker.setAttribute('cx', x);
        marker.setAttribute('cy', y);
        marker.setAttribute('r', '6');
        marker.setAttribute('fill', '#ad512e');
        marker.dataset.place = id;
        marker.classList.toggle('active-place', id === selected);
        marker.style.cursor = 'pointer';
        const title = document.createElementNS(svgNamespace, 'title');
        title.textContent = places[id].title;
        marker.append(title);
        marker.addEventListener('click', () => selectPlace(id, { focus: false }));
        svg.append(marker);
      }
    }
    $('map').append(svg);
  }

  function audioToggle(active) {
    audioEnabled = active;
    $('sound').setAttribute('aria-pressed', String(active));
    $('sound').title = active ? '音訊開啟' : '音訊關閉';
    if (active) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (Context) {
        audioContext ??= new Context();
        audioContext.resume().catch(() => {});
      }
      if (playing) playNarration();
    } else {
      narration.pause();
    }
  }

  function tone(frequency) {
    if (!audioEnabled || !audioContext || audioContext.state !== 'running') return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const time = audioContext.currentTime;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.exponentialRampToValueAtTime(0.12, time + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(time);
    oscillator.stop(time + 0.25);
  }

  function elapsed() {
    return offset + (playing ? (performance.now() - startedAt) / 1000 : 0);
  }

  function playNarration() {
    if (!audioEnabled) return;
    const filename = './assets/audio/chapter-' + (chapterIndex + 1) + '.mp3';
    if (narration.getAttribute('src') !== filename) narration.setAttribute('src', filename);
    narration.currentTime = elapsed();
    narration.play().catch(() => {});
  }

  function renderChapter() {
    const chapter = chapters[chapterIndex];
    $('film-counter').textContent = (chapterIndex + 1) + ' / ' + chapters.length;
    $('film-caption').textContent = chapter.caption;
    $('dock-title').textContent = chapter.title;
    $('dock-caption').textContent = chapter.caption;
    $('film-progress').value = Math.min(100, 100 * elapsed() / chapter.duration);
    $('chapter-list').querySelectorAll('button').forEach((control, index) => {
      if (chapterIndex === index) control.setAttribute('aria-current', 'step');
      else control.removeAttribute('aria-current');
    });
    const label = playing ? '暫停' : '播放';
    $('play-film').querySelector('span').textContent = label;
    $('dock-play').textContent = label;
    $('prev-chapter').disabled = $('dock-prev').disabled = chapterIndex === 0;
    $('next-chapter').disabled = $('dock-next').disabled = chapterIndex === chapters.length - 1;
  }

  function pauseFilm() {
    if (!playing) return;
    offset = elapsed();
    playing = false;
    narration.pause();
    renderChapter();
  }

  function playFilm() {
    if (playing) return;
    if (offset >= chapters[chapterIndex].duration) gotoChapter(0, false);
    startedAt = performance.now();
    playing = true;
    $('film-dock').hidden = false;
    if (offset === 0) positionChapter();
    playNarration();
    renderChapter();
  }

  function positionChapter() {
    const chapter = chapters[chapterIndex];
    setRoute(chapter.route);
    selectPlace(chapter.place, { manual: false });
  }

  function gotoChapter(index, preservePlay = playing) {
    if (index < 0 || index >= chapters.length) return;
    pauseFilm();
    chapterIndex = index;
    offset = 0;
    moved = false;
    if (preservePlay) playFilm();
    else {
      positionChapter();
      renderChapter();
    }
  }

  function filmTick() {
    if (playing) {
      const chapter = chapters[chapterIndex];
      const time = elapsed();
      $('film-progress').value = Math.min(100, 100 * time / chapter.duration);
      if (chapter.move && !moved && time >= chapter.duration * 0.57) {
        moved = true;
        selectPlace(chapter.move, { manual: false });
      }
      if (time >= chapter.duration) {
        if (chapterIndex + 1 < chapters.length) gotoChapter(chapterIndex + 1, true);
        else pauseFilm();
      }
    }
    requestAnimationFrame(filmTick);
  }

  function updateSimulation() {
    const indicator = $('lab-signal');
    indicator.textContent = { wait: '行人等候', change: '號誌轉換', walk: '行人通行' }[signalPhase];
    indicator.classList.toggle('active', signalPhase === 'walk');
    if (selected === 'signal') $('map-state').textContent = '模擬號誌 · ' + indicator.textContent;
    $('lab-traffic').textContent = !running ? '暫停' : signalPhase === 'walk' ? '路口車輛禮讓' : '運行';
    $('traffic').setAttribute('aria-pressed', String(running));
    $('traffic').textContent = running ? '暫停車流' : '恢復車流';
  }

  function selectSimulation(id) {
    selectPlace(id);
    if (id === 'signal') {
      scene?.setCrossing(true);
      tone(660);
    }
    $('sim-hint').textContent = places[id].description;
  }

  function renderQuiz() {
    const target = $('quiz');
    target.replaceChildren();
    $('score').textContent = correctCount + ' / ' + questions.length;
    const prompt = document.createElement('p');
    prompt.className = 'quiz-question';
    target.append(prompt);
    if (questionIndex >= questions.length) {
      prompt.textContent = '已完成練習，答對 ' + correctCount + ' 題。';
      target.append(button('再練一次', () => {
        questionIndex = 0;
        correctCount = 0;
        renderQuiz();
      }));
      return;
    }
    const question = questions[questionIndex];
    let tried = false;
    prompt.textContent = question.text;
    const feedback = document.createElement('p');
    feedback.className = 'quiz-feedback';
    feedback.setAttribute('aria-live', 'polite');
    const answers = question.choices.map((choice, index) => button(choice, () => {
      if (index !== question.answer) {
        tried = true;
        tone(300);
        feedback.textContent = '再看看轉彎範圍和視線，試試另一個選項。';
        answers[index].disabled = true;
        return;
      }
      if (!tried) correctCount++;
      $('score').textContent = correctCount + ' / ' + questions.length;
      feedback.classList.add('correct');
      feedback.textContent = question.feedback;
      answers.forEach((answer) => { answer.disabled = true; });
      const next = button(questionIndex + 1 === questions.length ? '查看結果' : '下一題', () => {
        questionIndex++;
        renderQuiz();
        $('quiz').querySelector('button')?.focus();
      }, 'primary');
      target.append(next);
      next.focus();
      tone(720);
    }, 'outline-button quiz-answer'));
    target.append(...answers, feedback);
  }

  function openHelp(mode) {
    const sourceMode = mode === 'sources';
    $('dialog-heading').textContent = sourceMode ? '資料來源與圖例' : '安裝與離線';
    const content = $('dialog-content');
    content.replaceChildren();
    const add = (text, url) => {
      const p = document.createElement('p');
      if (url) p.append(link(text, url));
      else p.textContent = text;
      content.append(p);
    };
    if (sourceMode) {
      add('道路、建物輪廓與鐵道 © OpenStreetMap 貢獻者（ODbL）', 'https://www.openstreetmap.org/copyright');
      add('地形高程來自 AWS Terrain Tiles 的開放 DEM。模型建物高度、練習號誌、人物和車流為教學重建；北側門定位依官方校園圖與空照比對近似標示。');
      add('空拍影像 © 內政部國土測繪中心', imagery?.aerial.terms);
      add('楊梅高中學務處校園安全圖', imagery?.campus.map);
      add('楊梅高中交通位置圖與後站步行說明', 'https://www.kfsh.hc.edu.tw/uploads/article/18006/20250415164944.pdf#page=3');
      add('街景與衛星地圖由 Google Maps 提供。2021 校園空拍由萌芽站長製作。', imagery?.campus.droneArticle);
    } else {
      add('Android 用 Chrome 開啟 HTTPS 網頁，選選單中的「安裝應用程式」或「新增至主畫面」。');
      add('iPhone 或 iPad 用 Safari 開啟 HTTPS 網頁，按分享，再選「加入主畫面」。');
      add('Windows 和 macOS 的 Chrome／Edge 可從網址列或瀏覽器選單安裝。首次連線開啟後，請等離線資料準備完成再離線使用。');
      add('從 ZIP 解壓後可雙擊 index.html 測覽。3D 模型、路線、練習與臺灣華語旁白可離線用。空拍底圖、Google 街景及校方影像需連線。');
      add($('map').dataset.offline === 'ready' ? '此瀏覽器的離線資料已備妥。' : '離線快取可在 HTTPS 網頁或 localhost 建立。');
    }
    $('pwa-prompt').hidden = sourceMode || !installEvent;
    $('help-dialog').showModal();
  }

  $('panel-tabs').addEventListener('keydown', (event) => {
    const tabs = ['places', 'routes', 'media'];
    const index = tabs.indexOf(tab);
    const target = { ArrowLeft: (index + 2) % 3, ArrowRight: (index + 1) % 3, Home: 0, End: 2 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    showTab(tabs[target], true);
  });
  for (const id of ['places', 'routes', 'media']) $('tab-' + id).addEventListener('click', () => showTab(id));
  $('place-media').addEventListener('click', () => showTab('media', true));
  $('home-view').addEventListener('click', () => selectPlace('front'));
  $('overview').addEventListener('click', () => {
    pauseFilm();
    scene?.overview();
    $('map-state').textContent = '後站到幼獅 · 區域全景';
  });
  $('zoom-in').addEventListener('click', () => scene?.zoom(0.78));
  $('zoom-out').addEventListener('click', () => scene?.zoom(1.28));
  $('map').addEventListener('keydown', (event) => {
    if (event.target !== $('map') || !scene) return;
    const keys = { ArrowLeft: [0.16, 0], ArrowRight: [-0.16, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] };
    if (Object.hasOwn(keys, event.key)) {
      event.preventDefault();
      scene.orbit?.(...keys[event.key]);
    }
  });
  $('labels').addEventListener('click', () => {
    labels = !labels;
    $('labels').setAttribute('aria-pressed', String(labels));
    if (scene) scene.setLabels(labels);
    else drawFallback();
  });
  $('model-layer').addEventListener('click', () => changeLayer('model'));
  $('aerial-layer').addEventListener('click', () => changeLayer('aerial'));
  $('clear-route').addEventListener('click', () => setRoute(null));
  $('sound').addEventListener('click', () => {
    audioToggle(!audioEnabled);
    toast(audioEnabled ? '音訊已開啟' : '音訊已關閉');
    tone(560);
  });
  $('start-tour').addEventListener('click', () => {
    audioToggle(true);
    gotoChapter(0, true);
    showMap();
  });
  for (const id of ['play-film', 'dock-play']) {
    $(id).addEventListener('click', () => {
      if (playing) pauseFilm();
      else {
        audioToggle(true);
        playFilm();
        if (id === 'play-film') showMap();
      }
    });
  }
  for (const id of ['prev-chapter', 'dock-prev']) $(id).addEventListener('click', () => gotoChapter(chapterIndex - 1));
  for (const id of ['next-chapter', 'dock-next']) $(id).addEventListener('click', () => gotoChapter(chapterIndex + 1));
  $('dock-close').addEventListener('click', () => {
    pauseFilm();
    $('film-dock').hidden = true;
    $('start-tour').focus({ preventScroll: true });
  });
  chapters.forEach((chapter, index) => {
    $('chapter-list').append(button(chapter.title, () => gotoChapter(index), ''));
  });
  for (const id of ['student', 'car', 'signal']) {
    $(id).addEventListener('click', () => {
      audioToggle(true);
      selectSimulation(id);
      showMap();
    });
  }
  $('traffic').addEventListener('click', () => {
    running = !running;
    scene?.setRunning(running);
    updateSimulation();
  });
  $('install').addEventListener('click', () => openHelp('install'));
  $('install-footer').addEventListener('click', () => openHelp('install'));
  $('open-sources').addEventListener('click', () => openHelp('sources'));
  $('pwa-prompt').addEventListener('click', async () => {
    if (!installEvent) return;
    const prompt = installEvent;
    installEvent = null;
    $('pwa-prompt').hidden = true;
    await prompt.prompt();
  });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installEvent = event;
    if ($('help-dialog').open && $('dialog-heading').textContent === '安裝與離線') $('pwa-prompt').hidden = false;
  });
  window.addEventListener('appinstalled', () => toast('楊梅通學地圖已安裝'));
  window.addEventListener('offline', () => { if (tab === 'media') renderMedia(); });
  window.addEventListener('online', () => { if (tab === 'media') renderMedia(); });

  appendPlaces();
  appendRoutes();
  selectPlace('front', { focus: false, manual: false });
  if (window.createYangmeiScene && geo) {
    try {
      scene = window.createYangmeiScene({
        container: $('map'),
        onSelect(id) {
          if (places[id]?.simulation) selectSimulation(id);
          else selectPlace(id);
        },
        onViewChange({ bearing }) {
          if (Number.isFinite(bearing)) $('compass').style.setProperty('--bearing', -bearing + 'deg');
        },
        onLayerChange,
        onSimulationChange({ phase }) {
          signalPhase = phase;
          updateSimulation();
        },
        onReady() { $('map-loading').hidden = true; },
        onError() {
          scene = null;
          $('map').querySelector('.ym-map-canvas')?.remove();
          $('map').querySelector('.ym-map-pins')?.remove();
          for (const id of ['zoom-in', 'zoom-out']) $(id).disabled = true;
          drawFallback();
          $('map-state').textContent = '2D 備用路網';
        }
      });
    } catch {
      scene = null;
    }
  }
  if (!scene) {
    drawFallback();
    $('map-state').textContent = '2D 備用路網';
    for (const id of ['zoom-in', 'zoom-out']) $(id).disabled = true;
  }
  if (scene && reducedMotion.matches) {
    scene.setRunning(false);
    running = false;
  }
  renderChapter();
  renderQuiz();
  updateSimulation();
  requestAnimationFrame(filmTick);

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
      $('map').dataset.offline = 'ready';
    }).catch(() => {});
  }
})();
