(() => {
  'use strict';

  const googleMaps = new URL('https://www.google.com/maps/@');
  const school = 'https://www.ymhs.tyc.edu.tw';
  const orthophotoTerms = 'https://maps.nlsc.gov.tw/pro/use_clause.jsp';
  const campusMapPage = `${school}/ischool/publish_page/182/?cid=2562`;
  const droneArticle = 'https://mnya.tw/yo/word/2393.html';

  function mapsURL(parameters) {
    const url = new URL(googleMaps);
    url.search = new URLSearchParams({ api: '1', ...parameters });
    return url.href;
  }

  function streetView(lat, lon, heading) {
    const parameters = { map_action: 'pano', viewpoint: `${lat},${lon}` };
    if (Number.isFinite(heading)) parameters.heading = String(((heading % 360) + 360) % 360);
    return mapsURL(parameters);
  }

  function map(lat, lon, zoom = 17, satellite = false) {
    return mapsURL({
      map_action: 'map',
      center: `${lat},${lon}`,
      zoom: String(zoom),
      basemap: satellite ? 'satellite' : 'roadmap'
    });
  }

  function orthophoto(bounds, width, height) {
    const url = new URL('https://wms.nlsc.gov.tw/wms');
    url.search = new URLSearchParams({
      SERVICE: 'WMS', VERSION: '1.1.1', REQUEST: 'GetMap', LAYERS: 'PHOTO2', STYLES: '',
      SRS: 'EPSG:4326', BBOX: bounds.join(','), WIDTH: width, HEIGHT: height,
      FORMAT: 'image/jpeg', TRANSPARENT: 'FALSE'
    });
    return Object.freeze({ url: url.href, bounds: Object.freeze(bounds), width, height });
  }

  const full = orthophoto([121.141, 24.9111, 121.1835, 24.9345], 2048, 1240);
  const campusOrtho = orthophoto([121.1449, 24.9188, 121.1513, 24.9244], 1180, 1120);
  const aerial = Object.freeze({
    ...full,
    tiles: Object.freeze([full, campusOrtho]),
    campus: campusOrtho,
    credit: '空拍影像 © 內政部國土測繪中心',
    source: 'https://maps.nlsc.gov.tw/pro/sysinfo.jsp',
    terms: orthophotoTerms
  });

  const campus = Object.freeze({
    album: 'https://sites.google.com/ymhs.tyc.edu.tw/stj',
    map: campusMapPage,
    mapImage: `${school}/resource/openfid.php?id=23629&raw=1`,
    mapAlt: '楊梅高中學務處的校園安全圖，標有校門口、西側門、北側門、東側門及各棟校舍，旁列校內現場照片。',
    front: `${school}/ischool/wr/file/21/3539/bb19e2f0d2686f0e8650c213ba9041d1.pdf#page=1`,
    source: '桃園市立楊梅高中',
    droneArticle,
    droneDate: '2021-03-26',
    drone: 'https://www.youtube.com/watch?v=So5HcMQnpNw',
    panorama: 'https://www.google.com/maps/embed?pb=%214v1616997657830%216m8%211m7%211sCAoSLEFGMVFpcFB5bHhOTk9tZEY0Q0loVTduRjN3RUJsLUZIWFhqQUhaRk40QXZ3%212m2%211d24.9241943%212d121.1488419%213f332.37167784123%214f-32.8324521680285%215f0.7820865974627469',
    droneCredit: '萌芽站長・萌芽悠遊網'
  });

  window.YANGMEI_AERIAL = aerial;
  window.YM_IMAGERY = Object.freeze({
    streetView, map, aerial, campus,
    station: 'https://www.railway.gov.tw/tra-tip-web/tip/file/c19c8baa-9234-41de-8df3-e83b17e2af35#page=4',
    park: 'https://land.bip.gov.tw/supply/Environ/Show?ParkID=H04'
  });
})();
