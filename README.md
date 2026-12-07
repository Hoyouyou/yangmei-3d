# 楊梅通學地形誌

從桃園市立楊梅高中正門出發的交通安全教學網站。由校園近景拉到全區，可以同時比較楊梅後站、金德路、梅高路、梅岡小徑（梅高小徑）、高獅路、高山里周邊與幼獅工業區。

- [GitHub 儲存庫](https://github.com/Hoyouyou/yangmei-3d)
- [GitHub Pages 網站](https://hoyouyou.github.io/yangmei-3d/)

## 操作

| 操作 | 桌面 | 手機 |
| --- | --- | --- |
| 旋轉模型 | 滑鼠左鍵拖曳。鍵盤選取地圖後可用方向鍵 | 單指拖曳 |
| 平移 | 滑鼠右鍵拖曳 | 雙指同向拖曳 |
| 縮放 | 滾輪或地圖加減按鈕 | 雙指開合或地圖加減按鈕 |
| 重設視角 | 「正門」回初始位置，「回到全景」顯示後站到園區 | 同桌面 |
| 比對實景 | 點地標再開「實景」，或用「空拍底圖」切換實際正射影像 | 同桌面 |

「路線」提供後站到正門、經梅岡小徑到校門與高獅路到幼獅工業區三條觀察路線。「播放通學導覽」會依序播放五幕，附臺灣華語旁白、字幕與地點轉場。可以暫停、跳段或用地圖上方的音訊按鈕靜音。「路口安全練習」可定位學生、車輛和教學號誌，並可暫停車流、啟動行人過路及練習三道判斷題。

## 本機與離線

1. 解壓 ZIP 到同一個資料夾，打開 `index.html`。HTML、JavaScript、地圖資料、Three.js、圖示與五段 MP3 都在套件內。
2. 若要驗證 PWA，從專案根目錄執行 `python -m http.server 8080`，使用瀏覽器開啟 `http://localhost:8080/`。正式發布請使用 HTTPS。
3. 首次在線開啟後，從「安裝 / 離線」可查看快取是否備妥。Android 的 Chrome 可按選單安裝，iOS 的 Safari 可按「分享」加入主畫面，桌面 Chrome／Edge 可用網址列或瀏覽器選單。
4. 安裝後，模型、路線、教學、練習、音效和旁白可離線使用。國土測繪中心空拍、Google 地圖／街景與校方原站相片需連線。部分校門及小徑附近的街景會定位至最近有覆蓋的道路。

已在 Windows Chrome 桌面及 390 × 844 手機觸控模擬驗證旋轉、縮放及全景。另以專案子路徑驗證 PWA 安裝條件、Service Worker 範圍、關閉伺服器後重開地圖及讀取離線旁白。實體手機的安裝步驟待課堂裝置驗證。

## GitHub Pages 部署

上傳 ZIP 解壓後的檔案到儲存庫根目錄，保留 `.nojekyll` 和目錄結構。前往 **Settings → Pages**，選 **Deploy from a branch → main → / (root)**，儲存後等待 Pages 建置。站內使用相對資產 URL，Service Worker 的範圍及快取名稱依部署子路徑區隔。更新主要資產時，同步增加 `sw.js` 的快取版本。

## 檔案結構

```text
index.html                 網站入口、地圖工具與通學教室
style.css                  桌面與直向手機版面
js/geodata.js              本機道路、地形、鐵道、建物及路線
js/scene.js                 Three.js 場景、鏡頭、手勢及模擬
js/imagery.js               即時正射影像和原站實景連結
js/lessons.js               地點說明、導覽字幕、路線與題目
js/app.js                   地圖介面、導覽播放器、測驗與安裝
assets/audio/              五段臺灣華語合成旁白（Microsoft Hanhan）
assets/                    PWA 與網站圖示
vendor/                    Three.js r147 與 MIT 授權
manifest.webmanifest        PWA 安裝設定
sw.js                      站內資產離線快取
```

## 圖資、日期與授權

- 路網、建物輪廓與軌道於 2026-12-07 自 OpenStreetMap API 與 Overpass 取得。衍生資料 `js/geodata.js` 內的 OSM 部分依 ODbL 1.0 授權。校地使用 OSM 關聯 5463148，園區使用關聯 17402603。 [OpenStreetMap 版權與授權](https://www.openstreetmap.org/copyright)
- DEM 使用 15 張 Mapzen Terrain Tiles 的 Terrarium 資料重採樣。建物高度有地圖標記時依樓層或高度換算，其餘按類型估計。號誌、車流與人物為教學模擬。 [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) · [DEM 署名](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)
- 校方配置圖列四處出入口。三處校門位置參考 OSM 和空拍，北側門依校園配置及空拍估計。各入口的開放與進出方式請以校方公告為準。 [楊梅高中官方校園安全圖](https://www.ymhs.tyc.edu.tw/ischool/publish_page/182/?cid=2562) · [校方校景相簿](https://sites.google.com/ymhs.tyc.edu.tw/stj)
- 後站定位採金德路 12 號的公車站址，幼獅工業區採園區站位。路線按 OpenStreetMap 中心線計算，供課堂觀察路廊與地形。 [學校交通位置圖](https://www.kfsh.hc.edu.tw/uploads/article/18006/20250415164944.pdf#page=3) · [桃園市後站站址表](https://ebus.tycg.gov.tw/cms/api/route/831/stop-address.pdf#page=1) · [經濟部幼獅產業園區](https://land.bip.gov.tw/supply/Environ/Show?ParkID=H04)
- 正射影像由內政部國土測繪中心以 PHOTO2 WMS 即時提供，保留原始浮水印及遮蔽區。街景及衛星連結由 Google Maps 提供。2021 年校園航拍為歷史影像，由萌芽站長拍攝。 [國土測繪中心使用條款](https://maps.nlsc.gov.tw/pro/use_clause.jsp) · [Google Maps 連結說明](https://developers.google.com/maps/documentation/urls/get-started) · [校園航拍原站](https://mnya.tw/yo/word/2393.html)
