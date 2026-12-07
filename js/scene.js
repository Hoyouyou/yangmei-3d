(() => {
  "use strict";

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const mix = (a, b, progress) => a + (b - a) * progress;
  const rad = Math.PI / 180;
  const materialColors = {
    campus: "#d8dfbd", industrial: "#bfc8c6", residential: "#d7cbb4",
    grass: "#aeca91", park: "#b4cc96", wood: "#83aa78", forest: "#83aa78",
    water: "#77a8a8", wetland: "#97b6a2", farmland: "#c4c79a",
    farm: "#c4c79a", pitch: "#a0bb88", sport: "#a0bb88", parking: "#ccccbc",
    retail: "#d9c4a8", commercial: "#d9c4a8"
  };
  const roadStyles = {
    motorway: [22, "#657777"], trunk: [17, "#667877"], primary: [14, "#667877"],
    secondary: [11, "#707d78"], tertiary: [8.5, "#77827a"],
    unclassified: [6.5, "#929a88"], residential: [5.6, "#a49f88"],
    service: [4.1, "#afa78d"], pedestrian: [3.1, "#ad9d7e"],
    footway: [2.5, "#a49873"], path: [2.6, "#a49873"], track: [2.7, "#a49b76"],
    cycleway: [3.2, "#9dab87"], steps: [2.2, "#8c8165"],
    meigao: [10, "#6b7c77"], gaoshi: [8.5, "#77827a"], jinde: [8, "#768277"],
    lane: [5.2, "#a49f88"], major: [10, "#667877"], local: [5.6, "#a49f88"]
  };
  const visualAnchor = { front: "正", westGate: "西", northGate: "北", eastGate: "東",
    station: "站", industry: "工", path: "徑", gaoshi: "路", jinde: "路", meigao: "路",
    student: "人", car: "車", signal: "燈" };
  const modelBase = [121.1484, 24.9224];

  function createScene({ container, onSelect, onViewChange, onReady, onError, onLayerChange, onSimulationChange }) {
    const T = window.THREE;
    const data = window.YANGMEI_GEO;
    const aerial = window.YANGMEI_AERIAL;
    if (!T || !data || !container) {
      onError?.(new Error("3D 地圖資源未完整載入"));
      return null;
    }

    let renderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch (error) {
      onError?.(error);
      return null;
    }
    const canvas = renderer.domElement;
    canvas.className = "ym-map-canvas";
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", "楊梅高中 3D 地圖。使用方向鍵旋轉，正負號縮放，Home 回到全景。");
    Object.assign(canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%",
      display: "block", touchAction: "none", cursor: "grab", outlineOffset: "-4px" });
    container.prepend(canvas);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.55));
    renderer.outputEncoding = T.sRGBEncoding;
    const world = new T.Scene();
    world.background = new T.Color("#c4d9d0");
    world.fog = new T.Fog("#c4d9d0", 4950, 16000);
    const camera = new T.PerspectiveCamera(46, 1, 0.7, 12000);
    const light = new T.HemisphereLight("#fff5d9", "#75857c", 1.38);
    const sun = new T.DirectionalLight("#ffedcf", 1.6);
    sun.position.set(-650, 1000, 400);
    world.add(light, sun);

    const materials = new Map();
    function mat(color, unlit = false) {
      const key = color + unlit;
      if (!materials.has(key)) {
        const Type = unlit ? T.MeshBasicMaterial : T.MeshLambertMaterial;
        materials.set(key, new Type({ color }));
      }
      return materials.get(key);
    }

    const origin = data.origin || modelBase;
    const metersEast = 111319.4908 * Math.cos(origin[1] * rad);
    const metersNorth = 111319.4908;
    const toXZ = ([lon, lat]) => [(lon - origin[0]) * metersEast, (origin[1] - lat) * metersNorth];
    function mapBounds([w, s, e, n]) {
      const [x0, z0] = toXZ([w, n]);
      const [x1, z1] = toXZ([e, s]);
      return { x0, x1, z0, z1, width: x1 - x0, depth: z1 - z0 };
    }
    const bounds = mapBounds(data.bounds);
    const extent = Math.hypot(bounds.width, bounds.depth);
    const ground = data.terrain;
    const terrain = ground ? mapBounds(ground.bounds) : null;
    const heights = ground?.values || [];
    const minHeight = heights.reduce((minimum, value) => Math.min(minimum, value), Infinity);

    function elevation(x, z) {
      if (!terrain || !Number.isFinite(minHeight)) return 0;
      const px = clamp((x - terrain.x0) / terrain.width, 0, 1) * (ground.nx - 1);
      const pz = clamp((z - terrain.z0) / terrain.depth, 0, 1) * (ground.ny - 1);
      const i = Math.min(Math.floor(px), ground.nx - 2);
      const j = Math.min(Math.floor(pz), ground.ny - 2);
      const a = j * ground.nx + i;
      const north = mix(heights[a], heights[a + 1], px - i);
      const south = mix(heights[a + ground.nx], heights[a + ground.nx + 1], px - i);
      return (mix(north, south, pz - j) - minHeight) * 1.28;
    }

    const model = new T.Group();
    const details = new T.Group();
    const markings = new T.Group();
    const actors = new T.Group();
    const mapGround = new T.Group();
    const aerialGround = new T.Group();
    aerialGround.visible = false;
    world.add(mapGround, aerialGround, model, details, markings, actors);
    const places = new Map((data.places || []).map(place => [place.id, { ...place, xz: toXZ(place.point) }]));
    const mainGate = places.get("front");
    const gateXZ = mainGate?.xz || toXZ(modelBase);
    const routes = new Map();
    const pickable = [];
    let seed = 81263;
    function random() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    const landmark = (x, z, above = 0) => new T.Vector3(x, elevation(x, z) + above, z);
    const projectPoints = feature => (feature.points || []).map(toXZ);
    const namedRoads = /^梅高路$|^高獅路$|^金德路$|梅[岡高]小徑|^梅岡巷$/;
    const roads = (data.roads || []).map(road => ({ ...road, xz: projectPoints(road) }));
    const rails = (data.rails || []).map(rail => ({ ...rail, xz: projectPoints(rail) }));
    const grounds = (data.land || []).map(feature => ({ ...feature, xz: projectPoints(feature) }));
    const buildings = (data.buildings || []).map(building => ({ ...building, xz: projectPoints(building) }));
    const shoelace = points => points.reduce((sum, p, i) => {
      const q = points[(i + 1) % points.length];
      return sum + p[0] * q[1] - p[1] * q[0];
    }, 0) * 0.5;
    function inside(x, z, points) {
      let result = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const a = points[i], b = points[j];
        if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) result = !result;
      }
      return result;
    }

    function terrainMesh(area, texture, lift = 0) {
      const cols = Math.ceil(clamp(area.width / 10, 25, 205));
      const rows = Math.ceil(clamp(area.depth / 10, 25, 205));
      const geometry = new T.PlaneGeometry(area.width, area.depth, cols, rows);
      geometry.rotateX(-Math.PI / 2);
      geometry.translate((area.x0 + area.x1) / 2, 0, (area.z0 + area.z1) / 2);
      const position = geometry.attributes.position;
      for (let i = 0; i < position.count; i++) {
        position.setY(i, elevation(position.getX(i), position.getZ(i)) + lift);
      }
      geometry.computeVertexNormals();
      const material = new T.MeshBasicMaterial({ map: texture });
      return new T.Mesh(geometry, material);
    }

    function stadium(radius) {
      const center = toXZ(modelBase);
      const points = [];
      for (let i = 0; i < 40; i++) {
        const angle = i * Math.PI / 20;
        points.push([center[0] + 42 + Math.sign(Math.cos(angle)) * 38 + Math.cos(angle) * radius,
          center[1] - 63 + Math.sin(angle) * radius]);
      }
      return points;
    }

    function illustrate() {
      const image = document.createElement("canvas");
      const longest = Math.min(renderer.capabilities.maxTextureSize, 4096);
      const scale = longest / Math.max(bounds.width, bounds.depth);
      image.width = Math.ceil(bounds.width * scale);
      image.height = Math.ceil(bounds.depth * scale);
      const ctx = image.getContext("2d");
      const xy = ([x, z]) => [(x - bounds.x0) * scale, (z - bounds.z0) * scale];
      function path(points, close) {
        ctx.beginPath();
        points.forEach((point, index) => {
          const [x, y] = xy(point);
          if (index) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        if (close) ctx.closePath();
      }
      function fill(points, color) {
        path(points, true);
        ctx.fillStyle = color;
        ctx.fill();
      }
      function stroke(points, width, color, dash = [], close = false) {
        path(points, close);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(0.65, width * scale);
        ctx.lineJoin = "round";
        ctx.lineCap = dash.length ? "butt" : "round";
        ctx.setLineDash(dash.map(length => length * scale));
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const background = ctx.createLinearGradient(0, 0, image.width, image.height);
      background.addColorStop(0, "#b8c9a2");
      background.addColorStop(0.44, "#c4cfab");
      background.addColorStop(1, "#cdd0ae");
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, image.width, image.height);

      // Paint subtle contour bands into the terrain so hills read clearly from above.
      const step = Math.ceil(Math.max(image.width, image.height) / 210);
      for (let y = 0; y < image.height; y += step) {
        for (let x = 0; x < image.width; x += step) {
          const h = elevation(bounds.x0 + x / scale, bounds.z0 + y / scale);
          const shade = Math.min(0.18, h / 850) + random() * 0.013;
          ctx.fillStyle = "rgba(64,96,74," + shade + ")";
          ctx.fillRect(x, y, step, step);
        }
      }
      for (const ground of [...grounds].sort((a, b) => Math.abs(shoelace(b.xz)) - Math.abs(shoelace(a.xz)))) {
        const color = materialColors[ground.kind];
        if (ground.xz.length > 2 && color) {
          fill(ground.xz, color);
          stroke(ground.xz, 0.35, "#677f6250", [], true);
        }
      }
      for (const feature of data.waterways || []) {
        const points = projectPoints(feature);
        if (points.length > 1) stroke(points, feature.kind === "river" ? 6 : 2.6, "#79a9a7");
      }
      const woods = grounds.filter(feature => ["wood", "forest"].includes(feature.kind));
      for (const feature of woods) {
        const xs = feature.xz.map(point => point[0]);
        const zs = feature.xz.map(point => point[1]);
        const wx = Math.min(...xs), ex = Math.max(...xs), nz = Math.min(...zs), sz = Math.max(...zs);
        const count = Math.min(650, Math.abs(shoelace(feature.xz)) / 26);
        for (let i = 0; i < count; i++) {
          const x = mix(wx, ex, random()), z = mix(nz, sz, random());
          if (!inside(x, z, feature.xz)) continue;
          const [u, v] = xy([x, z]);
          ctx.beginPath();
          ctx.arc(u, v, (1.2 + random() * 2.4) * scale, 0, 2 * Math.PI);
          ctx.fillStyle = ["#6e9c71", "#77a575", "#9cbd86", "#91b981"][i % 4];
          ctx.fill();
        }
      }
      fill(stadium(48), "#bd6953");
      fill(stadium(37), "#8bb67f");
      for (let i = 0; i < 7; i++) stroke(stadium(38 + i * 1.5), 0.22, "#fae7cc", [], true);
      const [tx, tz] = toXZ(modelBase);
      const field = [[tx - 4, tz - 91], [tx + 88, tz - 91], [tx + 88, tz - 35], [tx - 4, tz - 35]];
      stroke(field, 0.24, "#e2ecd1", [], true);
      stroke([[tx + 42, tz - 91], [tx + 42, tz - 35]], 0.24, "#e2ecd1");
      const [u, v] = xy([tx + 42, tz - 63]);
      ctx.beginPath();
      ctx.arc(u, v, 9 * scale, 0, 2 * Math.PI);
      ctx.stroke();

      const sorted = [...roads].sort((a, b) => (roadStyles[a.kind]?.[0] || 4) - (roadStyles[b.kind]?.[0] || 4));
      for (const road of sorted) {
        const [styleWidth, color] = roadStyles[road.kind] || [4.5, "#a4a28b"];
        const width = Number(road.width) || styleWidth;
        if (road.xz.length < 2) continue;
        stroke(road.xz, width + 2.1, width > 6 ? "#eae4c9" : "#d3c9a9");
        stroke(road.xz, width, color);
        if (width > 10 || namedRoads.test(road.name || "") && width >= 6) {
          stroke(road.xz, 0.42, "#f8d889", [5, 4]);
        }
      }
      for (const rail of rails) {
        if (rail.xz.length < 2) continue;
        stroke(rail.xz, 5.15, "#b0a88d");
        stroke(rail.xz, 2.75, "#646b63");
        stroke(rail.xz, 1.2, "#e3ddbd", [2.7, 2.4]);
      }
      const texture = new T.CanvasTexture(image);
      texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
      texture.encoding = T.sRGBEncoding;
      return texture;
    }
    mapGround.add(terrainMesh(bounds, illustrate()));

    function roadGeometry(points, width, lift) {
      const dense = [];
      points.forEach((point, i) => {
        if (!i) {
          dense.push(point);
          return;
        }
        const previous = points[i - 1];
        const count = Math.ceil(Math.hypot(point[0] - previous[0], point[1] - previous[1]) / 4);
        for (let j = 1; j <= count; j++) {
          dense.push([mix(previous[0], point[0], j / count), mix(previous[1], point[1], j / count)]);
        }
      });
      const vertices = [];
      for (let i = 0; i < dense.length; i++) {
        const previous = dense[Math.max(0, i - 1)], next = dense[Math.min(dense.length - 1, i + 1)];
        const divisor = Math.hypot(next[0] - previous[0], next[1] - previous[1]) || 1;
        const dx = (next[1] - previous[1]) * width * 0.5 / divisor;
        const dz = (previous[0] - next[0]) * width * 0.5 / divisor;
        for (const side of [-1, 1]) {
          const x = dense[i][0] + dx * side, z = dense[i][1] + dz * side;
          vertices.push(x, elevation(x, z) + lift, z);
        }
      }
      const indices = [];
      for (let i = 0; i + 3 < vertices.length / 3; i += 2) {
        indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    }
    function ribbon(points, width, lift, color) {
      const material = mat(color, true);
      material.side = T.DoubleSide;
      return new T.Mesh(roadGeometry(points, width, lift), material);
    }

    for (const road of roads.filter(road => namedRoads.test(road.name || "") && road.xz.length > 1)) {
      const [styleWidth, color] = roadStyles[road.kind] || [5, "#909788"];
      const width = Number(road.width) || styleWidth;
      markings.add(ribbon(road.xz, width + 0.8, 0.25, "#d7d3b8"));
      markings.add(ribbon(road.xz, width, 0.28, color));
      if (width >= 6) markings.add(ribbon(road.xz, 0.35, 0.34, "#e6c472"));
    }
    for (const route of data.routes || []) {
      const points = projectPoints(route);
      if (points.length < 2) continue;
      const colors = { commute: "#009479", trail: "#166fb3", industry: "#ca612a" };
      const group = new T.Group();
      group.add(ribbon(points, 7, 0.9, "#f5f3d7"),
        ribbon(points, 4.6, 1.05, route.color || colors[route.id] || "#009479"));
      group.visible = false;
      world.add(group);
      routes.set(route.id, group);
    }

    let requestedLayer = "model";
    let resolvedLayer = "model";
    let aerialState = "idle";
    let aerialRequest;
    function showLayer(layer) {
      resolvedLayer = layer;
      aerialGround.visible = layer === "aerial";
      markings.visible = layer !== "aerial";
    }
    function aerialChange(state, message) {
      onLayerChange?.({ state, layer: resolvedLayer, message });
    }
    async function setLayer(layer) {
      requestedLayer = layer === "aerial" ? "aerial" : "model";
      if (requestedLayer === "model") {
        showLayer("model");
        aerialChange("ready");
        return true;
      }
      if (!aerial?.url && !aerial?.tiles?.length) {
        aerialChange("unavailable", "此版本未配置正射影像圖層。");
        return false;
      }
      if (aerialState === "ready") {
        showLayer("aerial");
        aerialChange("ready");
        return true;
      }
      if (aerialState === "loading") return aerialRequest;
      aerialState = "loading";
      aerialChange("loading", "正在向圖資服務載入正射影像。");
      const textures = new T.TextureLoader();
      textures.setCrossOrigin("anonymous");
      const sources = aerial.tiles?.length ? aerial.tiles : [aerial];
      const jobs = sources.map((source, index) => new Promise(resolve => {
        let settled = false;
        function finish(texture) {
          if (settled) {
            texture?.dispose();
            return;
          }
          settled = true;
          clearTimeout(timeout);
          if (texture) {
            texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
            texture.encoding = T.sRGBEncoding;
            aerialGround.add(terrainMesh(mapBounds(source.bounds), texture, 0.55 + index * 0.65));
          }
          resolve(Boolean(texture));
        }
        const timeout = setTimeout(() => finish(), 12000);
        textures.load(source.url, finish, undefined, () => finish());
      }));
      aerialRequest = Promise.all(jobs).then(outcomes => {
        const successful = outcomes.filter(Boolean).length;
        aerialState = successful ? "ready" : "idle";
        if (requestedLayer !== "aerial") return false;
        if (successful) {
          showLayer("aerial");
          aerialChange("ready", successful < sources.length ? "部分正射影像目前無法載入，缺圖區顯示模型底圖。" : undefined);
          return true;
        } else {
          aerialChange("unavailable", "正射影像目前無法載入，繼續顯示離線模型底圖。");
          return false;
        }
      });
      return aerialRequest;
    }

    const campusLand = grounds.find(feature => feature.kind === "campus" && feature.xz.length > 3);
    const industryLand = grounds.filter(feature => feature.kind === "industrial" && feature.xz.length > 3);
    const boxGeometry = new T.BoxGeometry(1, 1, 1);
    const cylinderGeometry = new T.CylinderGeometry(0.5, 0.5, 1, 12);
    const roundedGeometry = new T.SphereGeometry(0.5, 10, 8);
    function box(parent, color, x, y, z, width, height, depth, geometry = boxGeometry) {
      const mesh = new T.Mesh(geometry, mat(color));
      mesh.position.set(x, y, z);
      mesh.scale.set(width, height, depth);
      parent.add(mesh);
      return mesh;
    }

    function massBuildings() {
      const positions = [], colors = [];
      const buildingRoof = ["#b96f58", "#b89172", "#bd9d7c", "#a97e65", "#978d6d", "#ac8a71"];
      const schoolRoof = ["#a95844", "#9a6448", "#aa5644", "#9a563e", "#877151"];
      const walls = ["#d6be9c", "#e5d0ae", "#dfc8ac", "#c6ad89", "#cfb397"];
      const campusWindows = [];
      const windowDummy = new T.Object3D();
      function add(color, ...coords) {
        const tint = new T.Color(color);
        for (const coordinate of coords) {
          positions.push(...coordinate);
          colors.push(tint.r, tint.g, tint.b);
        }
      }
      buildings.forEach((building, index) => {
        let points = building.xz;
        if (points.length < 3) return;
        const p0 = points[0], p1 = points[points.length - 1];
        if (Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) < 0.15) points = points.slice(0, -1);
        const area = Math.abs(shoelace(points));
        if (points.length < 3 || area < 5) return;
        const x = points.reduce((sum, p) => sum + p[0], 0) / points.length;
        const z = points.reduce((sum, p) => sum + p[1], 0) / points.length;
        const campus = campusLand ? inside(x, z, campusLand.xz) : Math.hypot(x - 15, z) < 135;
        const industrial = building.kind === "industrial" || industryLand.some(feature => inside(x, z, feature.xz));
        const base = Math.min(...points.map(p => elevation(...p))) - 0.6;
        const height = clamp(Number(building.height) || (campus ? 9.2 + index % 5 * 1.4
          : industrial ? 6.8 + index % 4 * 1.15 : 4.8 + index % 5 * 1.08), 3, 30);
        const top = Math.max(elevation(x, z), base + 0.65) + height;
        const roof = campus ? schoolRoof[index % schoolRoof.length] : industrial ? "#8a9d95" : buildingRoof[index % buildingRoof.length];
        const wall = industrial ? "#bbbeb0" : walls[index % walls.length];
        const triangles = T.ShapeUtils.triangulateShape(points.map(p => new T.Vector2(...p)), []);
        for (const face of triangles) {
          const [a, b, c] = face.map(i => [points[i][0], top, points[i][1]]);
          add(roof, a, c, b);
        }
        points.forEach((p, i) => {
          const q = points[(i + 1) % points.length];
          add(wall, [p[0], base, p[1]], [q[0], base, q[1]], [p[0], top, p[1]]);
          add(wall, [p[0], top, p[1]], [q[0], base, q[1]], [q[0], top, q[1]]);
          const dx = q[0] - p[0], dz = q[1] - p[1], length = Math.hypot(dx, dz);
          if (!campus || length < 7 || height < 8) return;
          const floors = Math.max(2, Math.round(height / 4) - 1);
          const angle = -Math.atan2(dz, dx);
          const count = Math.floor(length / 3.05);
          for (let j = 1; j <= count; j++) {
            const tx = mix(p[0], q[0], j / (count + 1)), tz = mix(p[1], q[1], j / (count + 1));
            for (let floor = 1; floor <= floors; floor++) {
              campusWindows.push([tx, top - 1.4 - floor * 2.55, tz, angle]);
            }
          }
        });
      });
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      geometry.computeVertexNormals();
      const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
      if (positions.length) model.add(new T.Mesh(geometry, material));
      if (campusWindows.length) {
        const windows = new T.InstancedMesh(boxGeometry, mat("#54716f"), campusWindows.length);
        campusWindows.forEach(([x, y, z, angle], i) => {
          windowDummy.position.set(x, y, z);
          windowDummy.rotation.y = angle;
          windowDummy.scale.set(1.3, 0.81, 0.19);
          windowDummy.updateMatrix();
          windows.setMatrixAt(i, windowDummy.matrix);
        });
        model.add(windows);
      }
    }
    massBuildings();

    function vegetation() {
      const specimens = [];
      for (const feature of grounds.filter(feature => ["wood", "forest", "park"].includes(feature.kind) && feature.xz.length > 3)) {
        const xs = feature.xz.map(point => point[0]), zs = feature.xz.map(point => point[1]);
        const startX = Math.min(...xs), stopX = Math.max(...xs), startZ = Math.min(...zs), stopZ = Math.max(...zs);
        const count = Math.min(80, Math.abs(shoelace(feature.xz)) / 95);
        for (let i = 0; i < count; i++) {
          const x = mix(startX, stopX, random()), z = mix(startZ, stopZ, random());
          if (inside(x, z, feature.xz)) specimens.push([x, z, 3.8 + random() * 4.6]);
        }
      }
      const [gx, gz] = gateXZ;
      for (let index = 0; index < 11; index++) {
        const z = gz - 22 - index * 4.7;
        const x = gx + 8.1 - (index % 2) * 16.4;
        specimens.push([x + random() * 1.8, z, 4.5 + random() * 1.8]);
      }
      const treeDummy = new T.Object3D();
      const trunks = new T.InstancedMesh(cylinderGeometry, mat("#8c7355"), specimens.length);
      const crowns = new T.InstancedMesh(new T.IcosahedronGeometry(0.5, 1),
        new T.MeshLambertMaterial({ color: "#ffffff", flatShading: true }), specimens.length);
      const tones = ["#528568", "#759555", "#3c775d", "#61946b", "#829f69"];
      specimens.forEach(([x, z, h], index) => {
        const y = elevation(x, z);
        treeDummy.position.set(x, y + h * 0.31, z);
        treeDummy.scale.set(h * 0.12, h * 0.62, h * 0.12);
        treeDummy.updateMatrix();
        trunks.setMatrixAt(index, treeDummy.matrix);
        treeDummy.position.y = y + h * 0.7;
        treeDummy.scale.set(h * 0.87, h * 0.73, h * 0.81);
        treeDummy.rotation.y = random() * Math.PI;
        treeDummy.updateMatrix();
        crowns.setMatrixAt(index, treeDummy.matrix);
        crowns.setColorAt(index, new T.Color(tones[index % tones.length]));
      });
      details.add(trunks, crowns);
    }
    vegetation();

    function closestRoadPoint(x, z, regex, limit = Infinity) {
      let closest = null;
      for (const road of roads.filter(road => regex.test(road.name || ""))) {
        for (let i = 1; i < road.xz.length; i++) {
          const a = road.xz[i - 1], b = road.xz[i];
          const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
          if (length < 0.5) continue;
          const progress = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / length ** 2, 0, 1);
          const atX = mix(a[0], b[0], progress), atZ = mix(a[1], b[1], progress);
          const distance = Math.hypot(x - atX, z - atZ);
          if (distance < (closest?.distance ?? limit)) {
            closest = { x: atX, z: atZ, distance, angle: -Math.atan2(dz, dx), road, index: i };
          }
        }
      }
      return closest;
    }

    function sign(parent, text, x, y, z, width, height, backing, foreground) {
      const graphic = document.createElement("canvas");
      graphic.width = 512;
      graphic.height = 128;
      const context = graphic.getContext("2d");
      context.fillStyle = backing;
      context.fillRect(0, 0, 512, 128);
      context.fillStyle = foreground;
      context.font = 'bold 60px "Microsoft JhengHei", sans-serif';
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(text, 256, 67, 470);
      const texture = new T.CanvasTexture(graphic);
      texture.encoding = T.sRGBEncoding;
      const geometry = new T.PlaneGeometry(width, height);
      const display = new T.Mesh(geometry, new T.MeshBasicMaterial({ map: texture, side: T.DoubleSide }));
      display.position.set(x, y, z);
      parent.add(display);
    }

    function addGate(place) {
      const [x, z] = place.xz;
      const front = place.id === "front";
      const nearest = closestRoadPoint(x, z, front ? /^高獅路$/ : /^梅岡巷|高獅路/, 65);
      const structure = new T.Group();
      structure.position.copy(landmark(x, z));
      structure.rotation.y = front ? nearest?.angle || 0 : Math.PI / 2;
      model.add(structure);
      const width = front ? 9.7 : 4.3;
      for (const side of [-1, 1]) {
        const post = width * side / 2;
        box(structure, "#e5dcc3", post, 1.75, 0, 0.86, 3.5, 0.9);
        box(structure, "#546c63", post, 3.52, 0, 1.02, 0.2, 1.04);
        box(structure, "#346777", (width * 0.5 + 2) * side, 1.35, 0, 4.1, 1.85, 0.16);
        for (let i = 0; i < 7; i++) {
          box(structure, "#427383", (width * 0.53 + i * 0.59) * side, 2.53, 0, 0.09, 0.6, 0.14);
        }
      }
      if (front) {
        box(structure, "#e5dbc7", 9.2, 0.95, 0.95, 4.2, 1.85, 0.9);
        sign(structure, "楊梅高級中等學校", 9.2, 1.34, 1.42, 4.1, 0.62, "#e9e0cb", "#294a50");
        sign(structure, "楊梅", 7.05, 1.88, 0.091, 2.0, 0.68, "#346777", "#f4d160");
      }
      return structure;
    }
    for (const id of ["front", "westGate", "northGate", "eastGate"]) {
      const place = places.get(id);
      if (place) addGate(place);
    }
    if (mainGate) {
      const turnaround = landmark(...toXZ([121.148518, 24.921675]));
      box(model, "#93af77", turnaround.x, turnaround.y + 0.18, turnaround.z, 13, 0.45, 13, cylinderGeometry);
      box(model, "#ada28a", turnaround.x, turnaround.y + 0.06, turnaround.z, 19, 0.27, 19, cylinderGeometry);
      const guard = landmark(gateXZ[0] + 7, gateXZ[1] - 14);
      box(model, "#decdb3", guard.x, guard.y + 1.16, guard.z, 4.2, 2.35, 4.5);
      box(model, "#487d68", guard.x, guard.y + 2.54, guard.z, 4.6, 0.48, 4.95);
      box(model, "#526d69", guard.x, guard.y + 1.42, guard.z + 2.26, 2.1, 0.73, 0.09);
    }

    const station = places.get("station");
    if (station) {
      const center = landmark(...station.xz);
      const buildingNearby = buildings.some(building => building.xz.length >= 3
        && inside(center.x, center.z, building.xz));
      if (!buildingNearby) {
        const stationFacade = new T.Group();
        stationFacade.position.copy(center);
        box(stationFacade, "#b9b6a0", 0, 2.38, 0, 14, 4.9, 9.1);
        box(stationFacade, "#708985", 0, 4.94, 0, 14.8, 0.73, 9.9);
        box(stationFacade, "#476e71", 0, 2.85, 4.58, 8.2, 1.9, 0.1);
        box(stationFacade, "#617d79", 0, 2.5, 7.1, 15.0, 0.2, 4.4);
        for (const side of [-1, 1]) box(stationFacade, "#a7ab98", side * 6.7, 1.17, 8.8, 0.2, 2.35, 0.2);
        sign(stationFacade, "楊梅車站", 0, 4.2, 4.62, 5.2, 0.85, "#466d70", "#f3e8c9");
        model.add(stationFacade);
      }
    }

    const crossingPlace = places.get("crossing")?.xz || gateXZ;
    const closeRoad = closestRoadPoint(crossingPlace[0], crossingPlace[1], /^高獅路$/, 55);
    const crossing = new T.Group();
    const [crossX, crossZ] = closeRoad ? [closeRoad.x, closeRoad.z] : [gateXZ[0] - 9, gateXZ[1] + 5];
    crossing.position.copy(landmark(crossX, crossZ));
    crossing.rotation.y = closeRoad?.angle || 0;
    crossing.updateMatrixWorld();
    const crossingCoord = (u, v) => crossing.localToWorld(new T.Vector3(u, 0, v));
    const sideTowardGate = Math.sign(crossing.worldToLocal(landmark(...gateXZ)).z) || -1;
    const waitSide = -sideTowardGate * 6.2;
    const endSide = sideTowardGate * 5.9;
    const roadVolume = new T.Group();
    world.add(crossing, roadVolume);
    for (let i = 0; i < 11; i++) {
      const at = crossingCoord(1.2, 4.1 - i * 0.78);
      const stripe = box(roadVolume, "#f1eddb", at.x, elevation(at.x, at.z) + 0.39,
        at.z, 3.1, 0.065, 0.43);
      stripe.rotation.y = crossing.rotation.y;
    }

    function avatar() {
      const person = new T.Group();
      person.userData.select = "student";
      box(person, "#302e29", 0, 0.22, 0, 0.76, 0.05, 0.66, roundedGeometry);
      box(person, "#f1c39b", 0, 1.99, 0, 0.47, 0.47, 0.44, roundedGeometry);
      box(person, "#35382f", 0, 2.15, -0.03, 0.48, 0.23, 0.46, roundedGeometry);
      box(person, "#f8d97a", 0, 1.39, 0, 0.63, 0.81, 0.38);
      box(person, "#735d52", 0, 1.43, -0.26, 0.45, 0.61, 0.26, roundedGeometry);
      const legs = [], arms = [];
      for (const side of [-1, 1]) {
        const leg = new T.Group();
        const arm = new T.Group();
        leg.position.set(side * 0.16, 0.98, 0);
        arm.position.set(side * 0.37, 1.72, 0);
        box(leg, "#2c514e", 0, -0.43, 0, 0.23, 0.80, 0.26);
        box(leg, "#efebe2", 0, -0.83, 0.09, 0.24, 0.16, 0.44);
        box(arm, "#f8d97a", 0, -0.22, 0, 0.16, 0.47, 0.19);
        box(arm, "#efbd97", 0, -0.5, 0, 0.15, 0.20, 0.17, roundedGeometry);
        arms.push(arm);
        legs.push(leg);
        person.add(leg, arm);
      }
      person.rotation.y = crossing.rotation.y + (sideTowardGate > 0 ? 0 : Math.PI);
      person.scale.setScalar(1.25);
      actors.add(person);
      pickable.push(person);
      return { person, legs, arms };
    }

    function carBody(color, id) {
      const car = new T.Group();
      car.userData.select = id;
      const wheels = [];
      box(car, "#484f45", 0, 0.14, 0, 5.35, 0.12, 2.1, roundedGeometry);
      box(car, color, 0, 0.66, 0, 4.7, 0.7, 1.93);
      box(car, "#526c70", -0.26, 1.13, 0, 2.75, 0.67, 1.78);
      box(car, color, -0.28, 1.46, 0, 2.11, 0.11, 1.8);
      for (const side of [-1, 1]) {
        box(car, "#f6ebaa", 2.38, 0.73, side * 0.65, 0.12, 0.27, 0.34);
        box(car, "#d5644a", -2.38, 0.66, side * 0.64, 0.12, 0.28, 0.38);
        for (const x of [-1.45, 1.44]) {
          const wheel = new T.Group();
          wheel.position.set(x, 0.42, side * 0.92);
          const tire = box(wheel, "#303b38", 0, 0, 0, 0.77, 0.34, 0.77, cylinderGeometry);
          tire.rotation.x = Math.PI / 2;
          const rim = box(wheel, "#bcbdb1", 0, 0, side * 0.19, 0.41, 0.13, 0.41, cylinderGeometry);
          rim.rotation.x = Math.PI / 2;
          box(wheel, "#505c58", 0, 0, side * 0.27, 0.34, 0.085, 0.04);
          car.add(wheel);
          wheels.push(wheel);
        }
      }
      actors.add(car);
      if (id) pickable.push(car);
      return { car, wheels };
    }

    function signalHead() {
      const signal = new T.Group();
      const at = crossingCoord(4.9, waitSide);
      signal.position.copy(landmark(at.x, at.z));
      signal.rotation.y = crossing.rotation.y;
      signal.userData.select = "signal";
      box(signal, "#5c6961", 0, 2.26, 0, 0.24, 4.5, 0.24, cylinderGeometry);
      box(signal, "#3e4c46", 0, 4.33, 0, 0.69, 1.61, 0.53);
      const lamps = [0, 1, 2].map(i => {
        const lamp = box(signal, "#736d50", 0, 4.82 - i * 0.48, 0.31, 0.43, 0.43, 0.2, roundedGeometry);
        lamp.material = new T.MeshBasicMaterial();
        return lamp;
      });
      actors.add(signal);
      pickable.push(signal);
      return { signal, lamps };
    }

    const avatarModel = avatar();
    const vehicle = carBody("#f1bd77", "car");
    const opposing = carBody("#588c92", null);
    const head = signalHead();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let simulationClock = 0;
    let running = !reducedMotion;
    let walking = 0;
    let crossingActive = false;
    let lastPhase = null;
    const lampColors = ["#f26d57", "#f4d34d", "#65deb0"];

    function sampleLine(points) {
      const lengths = [0];
      for (let i = 1; i < points.length; i++) {
        lengths.push(lengths.at(-1) + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
      }
      return {
        length: lengths.at(-1),
        distanceToSegment(index) { return lengths[index]; },
        at(distance, lateral = 0) {
          const clamped = clamp(distance, 0, lengths.at(-1));
          const index = Math.max(1, lengths.findIndex(length => length >= clamped));
          const a = points[index - 1], b = points[index];
          const width = lengths[index] - lengths[index - 1] || 1;
          const fraction = (clamped - lengths[index - 1]) / width;
          const dx = (b[0] - a[0]) / width, dz = (b[1] - a[1]) / width;
          const x = mix(a[0], b[0], fraction) - dz * lateral;
          const z = mix(a[1], b[1], fraction) + dx * lateral;
          return { x, z, bearing: -Math.atan2(dz, dx) };
        }
      };
    }

    const vehicleLine = closeRoad ? sampleLine(closeRoad.road.xz) : null;
    const roadStart = vehicleLine ? vehicleLine.distanceToSegment(closeRoad.index - 1)
      + Math.hypot(crossX - closeRoad.road.xz[closeRoad.index - 1][0], crossZ - closeRoad.road.xz[closeRoad.index - 1][1]) : 0;
    function vehiclePosition(distance, side) {
      if (vehicleLine) return vehicleLine.at(roadStart + distance, side);
      const point = crossingCoord(distance, side);
      return { x: point.x, z: point.z, bearing: crossing.rotation.y };
    }

    function positionVehicles(phase) {
      const progress = simulationClock % 24;
      const distance = progress < 10 ? mix(-72, 83, progress / 10)
        : progress < 15 ? mix(-76, -6.6, (progress - 10) / 5)
        : -6.6;
      const first = vehiclePosition(distance, 2.15);
      vehicle.car.position.copy(landmark(first.x, first.z, 0.13));
      vehicle.car.rotation.y = first.bearing;
      const otherDistance = progress < 9 ? mix(89, -94, progress / 9)
        : progress < 14 ? mix(94, 8, (progress - 9) / 5)
        : 8;
      const second = vehiclePosition(otherDistance, -2.15);
      opposing.car.position.copy(landmark(second.x, second.z, 0.13));
      opposing.car.rotation.y = second.bearing + Math.PI;
      for (const wheel of [...vehicle.wheels, ...opposing.wheels]) {
        wheel.rotation.z = (phase === "walk" ? 15 : progress) * -8;
      }
    }

    function stationTrain() {
      if (!station) return null;
      const rail = rails.find(feature => feature.xz.length >= 5 && feature.xz.some(point =>
        Math.hypot(point[0] - station.xz[0], point[1] - station.xz[1]) < 100));
      if (!rail) return null;
      const line = sampleLine(rail.xz);
      if (line.length < 180) return null;
      const carriages = [];
      for (let count = 0; count < 4; count++) {
        const unit = new T.Group();
        box(unit, "#d6ddd3", 0, 2.11, 0, 14.8, 3.4, 2.85);
        box(unit, "#467674", 0, 2.20, 0, 14.96, 0.59, 2.94);
        box(unit, "#aebeb5", 0, 3.89, 0, 14.76, 0.25, 2.54);
        box(unit, "#4c6b68", 0, 0.45, 0, 12.45, 0.55, 2.26);
        for (const side of [-1, 1]) {
          box(unit, "#4a7072", 0, 2.86, side * 1.46, 12.55, 1.02, 0.09);
          for (let i = -2; i <= 2; i++) box(unit, "#ccd6ca", i * 2.2, 2.86, side * 1.52, 0.15, 1.07, 0.06);
        }
        if (count === 0) box(unit, "#365d5e", 7.48, 2.65, 0, 0.07, 1.42, 2.21);
        carriages.push(unit);
        actors.add(unit);
      }
      return { line, carriages };
    }
    const train = stationTrain();

    function advanceSimulation(dt) {
      if (running || crossingActive) simulationClock += dt;
      const progress = simulationClock % 24;
      const phase = progress < 14 ? "wait" : progress < 15 ? "change" : "walk";
      const limb = crossingActive ? Math.sin(walking * 8.5) * 0.55 : 0;
      if (crossingActive && (phase === "walk" || walking > 0)) {
        walking += dt;
        if (walking >= 3.65) crossingActive = false;
      }
      const portion = clamp(walking / 3.65, 0, 1);
      const point = crossingCoord(1.2, mix(waitSide, endSide, portion));
      avatarModel.person.position.copy(landmark(point.x, point.z, 0.13));
      avatarModel.legs.forEach((leg, index) => { leg.rotation.x = limb * (index ? 1 : -1); });
      avatarModel.arms.forEach((arm, index) => { arm.rotation.x = limb * (index ? -0.8 : 0.8); });
      positionVehicles(phase);
      if (train) {
        const speed = 9.7;
        const run = train.line.length + 105;
        const headDistance = simulationClock * speed % run;
        train.carriages.forEach((carriage, index) => {
          const at = headDistance - index * 15.6;
          carriage.visible = at > 8 && at < train.line.length - 8;
          if (carriage.visible) {
            const point = train.line.at(at);
            carriage.position.copy(landmark(point.x, point.z, 0.42));
            carriage.rotation.y = point.bearing;
          }
        });
      }
      if (phase !== lastPhase) {
        const lit = phase === "walk" ? 2 : phase === "change" ? 1 : 0;
        head.lamps.forEach((lamp, index) => {
          lamp.material.color.set(index === lit ? lampColors[index] : ["#744d43", "#716343", "#486956"][index]);
        });
        lastPhase = phase;
        onSimulationChange?.({ phase, crossingActive });
      }
    }

    function setCrossing(active) {
      crossingActive = Boolean(active);
      walking = 0;
      if (crossingActive) simulationClock = Math.floor(simulationClock / 24) * 24 + 15.01;
      advanceSimulation(0);
    }

    const pinLayer = document.createElement("div");
    pinLayer.className = "ym-map-pins";
    Object.assign(pinLayer.style, { position: "absolute", inset: "0", overflow: "hidden", pointerEvents: "none", zIndex: "2" });
    container.append(pinLayer);
    const pins = [];
    const modelNames = new Set(["student", "car", "signal"]);
    let labels = true;
    let currentFocus = "front";
    const featurePriority = { front: 1, station: 2, industry: 3, path: 4, gaoshi: 5, northGate: 6,
      westGate: 7, eastGate: 8, meigao: 9, jinde: 10, student: 11, signal: 12, car: 13 };
    function makePin(id, name, getPosition, variant = "place") {
      const element = document.createElement("button");
      const emblem = document.createElement("span");
      const text = document.createElement("span");
      const stem = document.createElement("span");
      element.type = "button";
      element.className = "ym-pin ym-pin-" + variant;
      element.dataset.id = id;
      element.setAttribute("aria-label", name);
      Object.assign(element.style, {
        display: "none", position: "absolute", left: "0", top: "0", pointerEvents: "auto",
        whiteSpace: "nowrap", alignItems: "center", border: "1px solid #22484636",
        borderRadius: "999px", boxShadow: "0 3px 10px #1c352b38", cursor: "pointer",
        background: "#fffdf0", color: "#214441", gap: "5px", padding: "3px 9px 3px 3px",
        font: "inherit", fontWeight: "750", fontSize: "13px", letterSpacing: "0.005em"
      });
      emblem.className = "ym-pin-emblem";
      Object.assign(emblem.style, {
        display: "grid", placeItems: "center", background: variant === "model" ? "#bd673e" : variant === "road" ? "#62735b" : "#22635f",
        color: "#fffbe8", borderRadius: "50%", width: "21px", height: "21px", fontSize: "11px"
      });
      emblem.setAttribute("aria-hidden", "true");
      emblem.textContent = visualAnchor[id] || "•";
      text.className = "ym-pin-text";
      text.textContent = name;
      stem.className = "ym-pin-stem";
      Object.assign(stem.style, {
        position: "absolute", top: "100%", left: "calc(50% - 1px)", width: "2px",
        height: "13px", background: "#f7f2d7", boxShadow: "0 1px 4px #254c4466", pointerEvents: "none"
      });
      stem.setAttribute("aria-hidden", "true");
      element.append(emblem, text, stem);
      element.addEventListener("click", () => onSelect?.(id));
      pinLayer.append(element);
      pins.push({ id, element, getPosition, variant, visible: false, priority: featurePriority[id] || 20 });
    }

    const labelNames = { front: "楊梅高中正門", station: "楊梅後站", industry: "幼獅工業區",
      northGate: "北側門（約略）", westGate: "西側門", eastGate: "東側門", path: "梅岡小徑" };
    for (const place of places.values()) {
      const isRoad = ["gaoshi", "jinde", "meigao", "path", "lane"].includes(place.id);
      makePin(place.id, labelNames[place.id] || place.name, () => landmark(...place.xz, isRoad ? 3 : 11), isRoad ? "road" : "place");
    }
    makePin("student", "學生", () => avatarModel.person.position.clone().add(new T.Vector3(0, 3, 0)), "model");
    makePin("car", "車輛", () => vehicle.car.position.clone().add(new T.Vector3(0, 2.4, 0)), "model");
    makePin("signal", "模擬號誌", () => head.signal.position.clone().add(new T.Vector3(0, 5.3, 0)), "model");

    const desired = { center: new T.Vector3(), bearing: -0.64, elevation: 0.64, distance: 320 };
    const current = { center: new T.Vector3(), bearing: -0.64, elevation: 0.64, distance: 320 };
    let mapWidth = 1, mapHeight = 1;
    let firstFit = true;
    function copyDesired() {
      current.center.copy(desired.center);
      current.bearing = desired.bearing;
      current.elevation = desired.elevation;
      current.distance = desired.distance;
    }
    function updatePin(pin, visible) {
      if (pin.visible !== visible) pin.element.style.display = visible ? "inline-flex" : "none";
      pin.visible = visible;
    }
    function updatePins() {
      const used = [];
      const nearMap = current.distance < 390;
      const intermediateMap = current.distance < 1150;
      const prioritized = [...pins].sort((a, b) => (a.priority - (a.id === currentFocus ? 40 : 0))
        - (b.priority - (b.id === currentFocus ? 40 : 0)));
      for (const pin of prioritized) {
        const selected = pin.id === currentFocus;
        const closeActor = pin.variant === "model" && (current.distance < 175 || selected);
        const gateIsTooFar = !intermediateMap && /Gate$/.test(pin.id);
        if (!labels || gateIsTooFar && !selected || pin.variant === "model" && !closeActor) {
          updatePin(pin, false);
          continue;
        }
        const projected = pin.getPosition().project(camera);
        const x = (projected.x + 1) * mapWidth * 0.5;
        const y = (1 - projected.y) * mapHeight * 0.5;
        const buttonWidth = pin.element.textContent.length * 11.5 + 35;
        const collides = used.some(box => Math.abs(box.x - x) < (box.width + buttonWidth) * 0.5 + 3 && Math.abs(box.y - y) < 34);
        const visible = projected.z > -1 && projected.z < 1 && x > buttonWidth / 2 && x < mapWidth - buttonWidth / 2
          && y > 43 && y < mapHeight - 13 && (!collides || selected);
        updatePin(pin, visible);
        if (visible) {
          used.push({ x, y, width: buttonWidth });
          pin.element.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) translate(-50%,-145%)";
          pin.element.style.zIndex = selected ? "3" : "2";
          pin.element.style.background = selected ? "#f6df9d" : "#fffdf0";
          pin.element.classList.toggle("ym-pin-active", selected);
          if (pin.variant === "road") pin.element.style.opacity = nearMap ? "0.98" : "0.87";
        }
      }
    }

    function fitSystem(distance) {
      return distance * clamp(Math.sqrt(1.29 / (mapWidth / mapHeight)), 0.88, 1.62);
    }
    const view = {
      front: { bearing: -0.81, elevation: 0.73, distance: 332, offsetX: -8, offsetZ: -105 },
      station: { bearing: -0.59, elevation: 0.72, distance: 385 },
      westGate: { bearing: -1.02, elevation: 0.65, distance: 175, offsetX: 20 },
      northGate: { bearing: -2.95, elevation: 0.71, distance: 193, offsetZ: 24 },
      eastGate: { bearing: 1.74, elevation: 0.68, distance: 179, offsetX: -20 },
      industry: { bearing: -0.55, elevation: 0.92, distance: 1220 },
      path: { bearing: -0.95, elevation: 0.81, distance: 410, offsetX: 35 },
      meigao: { bearing: -0.65, elevation: 0.85, distance: 805 },
      gaoshi: { bearing: -0.65, elevation: 0.85, distance: 805 },
      jinde: { bearing: -0.68, elevation: 0.86, distance: 720 },
      student: { bearing: -0.65, elevation: 0.65, distance: 101 },
      car: { bearing: -0.77, elevation: 0.78, distance: 118 },
      signal: { bearing: -0.77, elevation: 0.72, distance: 101 }
    };
    function focus(id, { immediate = false } = {}) {
      if (id === "overview") {
        overview({ immediate });
        return;
      }
      const place = places.get(id);
      if (!place && !modelNames.has(id)) return;
      const selectedView = view[id] || { bearing: -0.6, elevation: 0.6, distance: 295 };
      currentFocus = id;
      const [x, z] = place?.xz || (id === "car"
        ? [vehicle.car.position.x, vehicle.car.position.z] : [crossX, crossZ]);
      const [tx, tz] = [x + (selectedView.offsetX || 0), z + (selectedView.offsetZ || 0)];
      desired.center.copy(landmark(tx, tz, 2));
      desired.bearing = selectedView.bearing;
      desired.elevation = selectedView.elevation;
      const portraitPadding = id === "front" ? clamp(1.12 / camera.aspect, 1, 1.48) : 1;
      desired.distance = fitSystem(selectedView.distance) * portraitPadding;
      if (immediate || reducedMotion) copyDesired();
    }

    function overview({ immediate = false } = {}) {
      currentFocus = null;
      const x = (bounds.x0 + bounds.x1) / 2;
      const z = (bounds.z0 + bounds.z1) / 2;
      const aspect = mapWidth / mapHeight || 1;
      const vertical = Math.tan(camera.fov * rad * 0.5);
      const yaw = aspect < 0.8 ? -1.12 : -0.24;
      const elevation = 1.14;
      const fitX = Math.abs(Math.cos(yaw)) * bounds.width + Math.abs(Math.sin(yaw)) * bounds.depth;
      const fitY = Math.abs(Math.sin(yaw)) * bounds.width + Math.abs(Math.cos(yaw)) * bounds.depth;
      desired.center.copy(landmark(x, z));
      desired.bearing = yaw;
      desired.elevation = elevation;
      desired.distance = Math.min(11600, Math.max(fitX / (vertical * 2 * aspect), fitY / (vertical * 2)) * 1.17);
      if (immediate || reducedMotion) copyDesired();
    }

    function zoom(factor) {
      desired.distance = clamp(desired.distance * factor, 23, 11600);
    }
    function orbit(yaw, pitch) {
      desired.bearing += yaw;
      desired.elevation = clamp(desired.elevation + pitch, 0.16, 1.49);
    }
    function pan(dx, dy) {
      const scale = desired.distance / Math.min(mapWidth, mapHeight) * 0.84;
      const sine = Math.sin(desired.bearing), cosine = Math.cos(desired.bearing);
      desired.center.x = clamp(desired.center.x - (dx * cosine + dy * sine) * scale, bounds.x0, bounds.x1);
      desired.center.z = clamp(desired.center.z + (dx * sine - dy * cosine) * scale, bounds.z0, bounds.z1);
      desired.center.y = elevation(desired.center.x, desired.center.z) + 1.5;
    }

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const previousRatio = mapWidth / mapHeight;
      mapWidth = Math.max(1, Math.round(rect.width));
      mapHeight = Math.max(1, Math.round(rect.height));
      renderer.setSize(mapWidth, mapHeight, false);
      camera.aspect = mapWidth / mapHeight;
      camera.updateProjectionMatrix();
      if (mapWidth > 1 && mapHeight > 1 && (firstFit || Math.abs(camera.aspect - previousRatio) > 0.43)) {
        if (currentFocus) focus(currentFocus, { immediate: true });
        else overview({ immediate: true });
        firstFit = false;
      }
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    const raycaster = new T.Raycaster();
    function pick(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const mouse = new T.Vector2((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
      raycaster.setFromCamera(mouse, camera);
      const hit = raycaster.intersectObjects(pickable, true)[0];
      for (let object = hit?.object; object; object = object.parent) {
        if (object.userData.select) {
          onSelect?.(object.userData.select);
          return;
        }
      }
    }

    const contacts = new Map();
    let gesture = null;
    canvas.addEventListener("pointerdown", event => {
      if (event.button > 2) return;
      const point = { x: event.clientX, y: event.clientY };
      contacts.set(event.pointerId, point);
      if (contacts.size === 1) gesture = { ...point, moved: false, pan: event.button > 0 || event.shiftKey };
      else if (gesture) gesture.moved = true;
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = "grabbing";
    });
    canvas.addEventListener("pointermove", event => {
      const before = contacts.get(event.pointerId);
      if (!before || !gesture) return;
      const point = { x: event.clientX, y: event.clientY };
      const dx = point.x - before.x, dy = point.y - before.y;
      const partner = [...contacts].find(([id]) => id !== event.pointerId)?.[1];
      if (partner) {
        const oldDistance = Math.hypot(before.x - partner.x, before.y - partner.y);
        const newDistance = Math.hypot(point.x - partner.x, point.y - partner.y);
        if (oldDistance > 8 && newDistance > 8) zoom(oldDistance / newDistance);
        pan(dx * 0.5, dy * 0.5);
      } else if (gesture.pan) pan(dx, dy);
      else orbit(-dx * 0.0085, dy * 0.0075);
      if (Math.hypot(point.x - gesture.x, point.y - gesture.y) > 6) gesture.moved = true;
      contacts.set(event.pointerId, point);
    });
    function release(event) {
      if (contacts.size === 1 && gesture && !gesture.moved && !gesture.pan && event.type === "pointerup") {
        pick(event.clientX, event.clientY);
      }
      contacts.delete(event.pointerId);
      if (!contacts.size) {
        gesture = null;
        canvas.style.cursor = "grab";
      }
    }
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener("lostpointercapture", release);
    canvas.addEventListener("contextmenu", event => event.preventDefault());
    canvas.addEventListener("wheel", event => {
      event.preventDefault();
      zoom(Math.exp(clamp(event.deltaY * (event.deltaMode === 1 ? 0.038 : 0.0013), -0.42, 0.42)));
    }, { passive: false });
    canvas.addEventListener("keydown", event => {
      const commands = {
        ArrowLeft: () => orbit(0.2, 0), ArrowRight: () => orbit(-0.2, 0),
        ArrowUp: () => orbit(0, 0.16), ArrowDown: () => orbit(0, -0.16),
        "+": () => zoom(0.78), "=": () => zoom(0.78), "-": () => zoom(1.28), Home: () => overview()
      };
      const command = commands[event.key];
      if (command) {
        event.preventDefault();
        command();
      }
    });
    canvas.addEventListener("webglcontextlost", () => onError?.(new Error("瀏覽器已停止 WebGL 繪圖")));

    let last = 0;
    let firstRender = true;
    let nextStatus = 0;
    const cameraOffset = new T.Vector3();
    const draw = time => {
      const dt = last ? Math.min((time - last) / 1000, 0.042) : 0;
      last = time;
      const ease = reducedMotion ? 1 : 1 - Math.pow(0.00005, dt);
      current.center.lerp(desired.center, ease);
      current.distance = mix(current.distance, desired.distance, ease);
      const bearingDelta = Math.atan2(Math.sin(desired.bearing - current.bearing), Math.cos(desired.bearing - current.bearing));
      current.bearing += bearingDelta * ease;
      current.elevation = mix(current.elevation, desired.elevation, ease);
      const horizontal = Math.cos(current.elevation) * current.distance;
      cameraOffset.set(Math.sin(current.bearing) * horizontal, Math.sin(current.elevation) * current.distance,
        Math.cos(current.bearing) * horizontal);
      camera.position.copy(current.center).add(cameraOffset);
      camera.lookAt(current.center);
      camera.updateMatrixWorld();
      advanceSimulation(dt);
      updatePins();
      renderer.render(world, camera);
      if (time > nextStatus) {
        nextStatus = time + 150;
        const bearing = ((-current.bearing / rad) % 360 + 360) % 360;
        onViewChange?.({ distance: Math.round(current.distance), bearing });
      }
      if (firstRender) {
        firstRender = false;
        onReady?.();
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);

    return {
      focus, overview, orbit, zoom, setLayer, setCrossing,
      setRunning(active) { running = Boolean(active); },
      setRoute(id) { routes.forEach((group, key) => { group.visible = id === key; }); },
      setLabels(active) { labels = Boolean(active); }
    };
  }

  window.createYangmeiScene = createScene;
})();
