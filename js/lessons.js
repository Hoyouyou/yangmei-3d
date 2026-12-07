window.YM_LESSONS = {
  placeGroups: [
    ['校園出入口', ['front', 'westGate', 'northGate', 'eastGate']],
    ['通學道路', ['jinde', 'meigao', 'path', 'gaoshi']],
    ['區域地標', ['station', 'industry', 'gaoshan']]
  ],
  places: {
    front: { title: '楊梅高中正門', button: '正門', tag: '校園出入口', description: '高獅路 5 號。觀察行人、接送車與轉彎車輛如何共用校門外的道路空間。', campus: true },
    westGate: { title: '西側門', button: '西側門', tag: '校園出入口', description: '校方配置圖標示的西側出入口。沿地圖比對西側校界與梅岡小徑方位，實際開放及進出方式依校方公告。', campus: true },
    northGate: { title: '北側門（校園後方）', button: '北側門 · 後方', tag: '校園出入口 · 位置近似', description: '校方配置圖標示北側門。本圖依校方配置及空照比對放置近似定位，也是從正門辨識校園後方出入口的觀察點。', campus: true },
    eastGate: { title: '東側門', button: '東側門', tag: '校園出入口', description: '校方配置圖標示的東側出入口。觀察側門外的轉角和通道寬度，出入及接送依校方公告。', campus: true },
    station: { title: '楊梅後火車站', button: '楊梅後站', tag: '臺鐵轉乘', description: '後站公車站位於金德路 12 號。從後站沿金德路、高獅路可步行到校，途中要留意巷口轉向車輛及遮擋視線的停車。' },
    jinde: { title: '金德路', button: '金德路', tag: '後站通學走廊', description: '出後站接上金德路，往高獅路方向。辨認巷口與車道出入口，先停下來看清楚，再決定何時通過。' },
    meigao: { title: '梅高路', button: '梅高路', tag: '道路交會', description: '從梅高路比較通學小徑方向與高獅路的連接關係。轉角和坡道附近，車輛接近時可能較晚進入視野。' },
    path: { title: '梅岡小徑（梅高小徑）', button: '梅岡小徑', tag: '校園坡地步道', description: '沿梅高路通往校園一帶的坡地步道。比對道路與步道的高度差，留意照明、濕滑與現場通行狀況。', campus: true },
    gaoshi: { title: '高獅路', button: '高獅路', tag: '校門與園區走廊', description: '從金德路、梅高路一帶往校門，再向北接近工業區。留意彎道，以及轉彎車輛可能遮擋的範圍。' },
    gaoshan: { title: '高山里周邊', button: '高山里周邊', tag: '區域地標', description: '以高山頂庄為區域觀察點。從全景比對住宅、校園坡地與園區道路的位置關係。' },
    crossing: { title: '校門外道路交會', tag: '交通觀察', description: '比較梅高路、高獅路與月眉橋周邊的車行方向。依現場行穿線和號誌過路。' },
    bend: { title: '高獅路彎道', tag: '交通觀察', description: '彎道可能受地形及路邊物件遮擋。觀察來車時留意前後方向，並預留避讓空間。' },
    lane: { title: '梅岡巷口', tag: '交通觀察', description: '注意巷口及坡道的來車，辨認車輛可能轉出的方向。', campus: true },
    industry: { title: '幼獅工業區', button: '幼獅工業區', tag: '幼獅產業園區', description: '由校門往高獅路及幼獅路方向銜接。靠近園區路口時觀察大車轉彎，和車頭、車尾及轉角保持距離。' },
    student: { title: '學生行人模型', tag: '場景練習', description: '點選學生可觀察行人的等待位置。啟動練習號誌後，學生模型會走向道路對側。', campus: true, simulation: true },
    car: { title: '車輛模型', tag: '場景練習', description: '點選車輛可查看接送車或轉向車輛的觀察提示。可用車流按鈕暫停或恢復移動。', campus: true, simulation: true },
    signal: { title: '練習號誌', tag: '場景練習', description: '按下號誌讓學生模型開始過路，觀察行人及車流反應。實際道路請依現場標誌和交通指揮通行。', campus: true, simulation: true }
  },
  routes: [
    { id: 'commute', title: '後站到正門', subtitle: '金德路 · 高獅路 · 約 1.18 公里', note: '楊梅高中交通資訊說明步行約 15 分鐘。路線經新梅五街、梅高路月眉橋再接高獅路。比較後站周邊與校門外的視線及停等空間。', stops: ['station', 'jinde', 'gaoshi', 'front'] },
    { id: 'trail', title: '梅高路與小徑', subtitle: '梅高路 · 梅岡小徑 · 約 0.96 公里', note: '看梅岡小徑如何經坡地接上高獅路與正門。小徑約 350 公尺，兩端高差約 34 公尺。步行與入校請依現場通行條件及校方公告。', stops: ['station', 'meigao', 'path', 'front'] },
    { id: 'industry', title: '高獅路到幼獅', subtitle: '楊梅高中 · 幼獅工業區 · 約 3.57 公里', note: '這是沿高獅路、青年路、獅二路到園區公車站的區域觀察線。觀察園區出入口及大型車轉彎時的視野。', stops: ['front', 'gaoshi', 'industry'] }
  ],
  chapters: [
    { title: '正門出發', place: 'front', route: null, duration: 13, caption: '從高獅路上的楊梅高中正門出發。先找出行人、接送車和轉彎車輛的動線，想想哪裡可以安全停等。' },
    { title: '後站與金德路', place: 'station', route: 'commute', move: 'jinde', duration: 15, caption: '楊梅後火車站銜接金德路。往高獅路走，遇到巷口和停車遮擋時，先停下來，看清楚再通過。' },
    { title: '梅高路與小徑', place: 'meigao', route: 'trail', move: 'path', duration: 15, caption: '從梅高路看梅岡小徑。地圖上看起來很近，實際上有坡度。留意照明、濕滑和校門開放狀況。' },
    { title: '校園側門', place: 'westGate', route: null, move: 'northGate', duration: 14, caption: '校方圖標示西側門、北側門和東側門。請觀察各出入口接到哪一條通道，並依學校公告進出。' },
    { title: '高獅路與幼獅', place: 'gaoshi', route: 'industry', move: 'industry', duration: 15, caption: '沿高獅路往幼獅工業區。大型車轉彎需要較多空間。退到看得清楚的位置，等車通過再走。' }
  ],
  questions: [
    { text: '行人可以通行時，路口仍有車準備右轉，你會怎麼做？', choices: ['看清轉彎車，確認有足夠空間再通過', '看到通行號誌就低頭直走', '貼著轉彎車車頭快速穿過'], answer: 0, feedback: '即使行人可以通行，過路前仍須觀察轉彎車，確認安全後再走。' },
    { text: '梅高路路邊有停車擋住視線，你怎麼看來車？', choices: ['從兩輛車之間直接跑過', '先停下，移到安全且能看清楚的位置', '只聽引擎聲，沒聽到就通過'], answer: 1, feedback: '停放車輛會遮住雙方視線。先找安全、視線清楚的過路位置。' },
    { text: '靠近幼獅工業區路口，大型車正在轉彎。在哪裡等比較安全？', choices: ['靠近大車內側，看它轉彎', '站在大型車輪胎旁等候', '退到轉彎範圍外，等車通過再判斷'], answer: 2, feedback: '轉彎大車有視野及轉向限制。保留距離，等待車輛完全通過。' }
  ]
};
