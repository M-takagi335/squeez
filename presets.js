"use strict";

const ellipse = (x, y, rx, ry, tilt = 0) => Array.from({length: 36}, (_, i) => {
  const a = i * Math.PI / 18;
  const u = Math.cos(a) * rx, v = Math.sin(a) * ry;
  return [x + u * Math.cos(tilt) - v * Math.sin(tilt), y + u * Math.sin(tilt) + v * Math.cos(tilt)];
});

const star = Array.from({length: 20}, (_, i) => {
  const a = i * Math.PI / 10 - Math.PI / 2;
  const r = [1, .74, .55, .74][i % 4];
  return [r * Math.cos(a), r * Math.sin(a)];
});

const SHAPES = {
  mochi: {name:"丸いおもち", tint:"#efa7c3", outline:[[-.98,.16],[-.89,-.29],[-.57,-.63],[-.1,-.77],[.38,-.72],[.76,-.49],[.98,-.08],[.92,.38],[.62,.64],[.06,.73],[-.51,.65],[-.84,.47]]},
  toast: {name:"食パン", tint:"#edb87e", outline:[[-.82,.55],[-.84,-.28],[-.96,-.45],[-.8,-.68],[-.4,-.83],[.4,-.83],[.8,-.68],[.96,-.45],[.84,-.28],[.82,.55],[.62,.73],[-.62,.73]],
    details:[{path:[[-.67,.49],[-.68,-.32],[-.8,-.46],[-.64,-.58],[-.28,-.68],[.36,-.68],[.72,-.56],[.8,-.46],[.68,-.32],[.67,.49],[.53,.59],[-.53,.59]], tone:"cream"}]},
  paw: {name:"肉球", tint:"#ebabc8", outline:[[-.87,.3],[-.89,-.03],[-.97,-.29],[-.84,-.55],[-.58,-.57],[-.47,-.8],[-.22,-.89],[0,-.75],[.21,-.89],[.47,-.8],[.58,-.57],[.84,-.55],[.97,-.29],[.89,-.03],[.87,.3],[.69,.64],[.32,.73],[-.32,.73],[-.69,.64]],
    details:[{path:ellipse(0,.32,.44,.28),tone:"rose"}, ...[[-.67,-.27,-.42],[-.26,-.55,-.21],[.26,-.55,.21],[.67,-.27,.42]].map(([x,y,a])=>({path:ellipse(x,y,.143,.20,a),tone:"rose"}))]},
  heart: {name:"ハート", tint:"#ed779b", outline:[[0,.82],[-.32,.66],[-.74,.3],[-.96,-.05],[-.96,-.41],[-.76,-.68],[-.45,-.72],[-.17,-.61],[0,-.44],[.17,-.61],[.45,-.72],[.76,-.68],[.96,-.41],[.96,-.05],[.74,.3],[.32,.66]]},
  star: {name:"星", tint:"#f2ce7c", outline:star},
  cloud: {name:"雲", tint:"#a9c4ee", outline:[[-.99,.25],[-.94,-.03],[-.72,-.23],[-.54,-.26],[-.42,-.61],[-.12,-.75],[.17,-.66],[.34,-.43],[.59,-.51],[.83,-.38],[.9,-.15],[.99,.08],[.94,.39],[.73,.55],[.17,.59],[-.6,.58],[-.88,.49]]},
  donut: {name:"ドーナツ", tint:"#eab18c", outline:ellipse(0,0,.98,.83), hole:ellipse(0,-.04,.27,.24),
    details:[{path:ellipse(0,-.08,.89,.69),hole:ellipse(0,-.04,.3,.26),tone:"rose"}], sprinkles:true},
  pudding: {name:"プリン", tint:"#edbf75", outline:[[-.9,.45],[-.72,-.34],[-.57,-.59],[-.27,-.72],[.27,-.72],[.57,-.59],[.72,-.34],[.9,.45],[.75,.62],[.35,.72],[-.35,.72],[-.75,.62]],
    details:[{path:[[-.65,-.45],[-.47,-.62],[0,-.73],[.47,-.62],[.65,-.45],[.56,-.31],[.31,-.32],[.1,-.24],[-.11,-.34],[-.47,-.29]],tone:"caramel"}]},
  jelly: {name:"ゼリー", tint:"#a8d6c2", outline:[[-.82,.56],[-.89,.33],[-.69,-.45],[-.47,-.64],[0,-.76],[.47,-.64],[.69,-.45],[.89,.33],[.82,.56],[.44,.68],[-.44,.68]],
    details:[-.48,-.24,0,.24,.48].map(x=>({path:ellipse(x,.13,.036,.41,-x*.5),tone:"rib"}))},
  cat: {name:"猫", tint:"#e7b7df", outline:[[-.93,.25],[-.86,-.15],[-.89,-.65],[-.78,-.88],[-.57,-.8],[-.31,-.55],[.31,-.55],[.57,-.8],[.78,-.88],[.89,-.65],[.86,-.15],[.93,.25],[.75,.56],[.37,.72],[-.37,.72],[-.75,.56]],
    details:[{path:[[-.76,-.66],[-.54,-.49],[-.73,-.38]],tone:"rose"},{path:[[.76,-.66],[.54,-.49],[.73,-.38]],tone:"rose"},{path:ellipse(-.33,.12,.055,.075),tone:"ink"},{path:ellipse(.33,.12,.055,.075),tone:"ink"},{path:[[-.08,.25],[0,.22],[.08,.25],[0,.32]],tone:"rose"},{path:ellipse(-.52,.27,.085,.043),tone:"rose"},{path:ellipse(.52,.27,.085,.043),tone:"rose"}]},
  peach: {name:"桃", tint:"#f4a7bf", outline:[[0,-.65],[.34,-.77],[.65,-.66],[.89,-.39],[.94,.02],[.73,.44],[.25,.76],[0,.86],[-.25,.76],[-.73,.44],[-.94,.02],[-.89,-.39],[-.65,-.66],[-.34,-.77]],
    details:[{path:[[-.09,-.62],[-.39,-.85],[-.68,-.75],[-.45,-.53],[-.25,-.52]],tone:"leaf"},{path:[[.03,-.61],[.09,-.29],[.06,-.03],[.15,-.28],[.13,-.55]],tone:"rose"}]},
  marshmallow: {name:"マシュマロ", tint:"#e8c4f0", outline:[[-.94,.33],[-.94,-.26],[-.76,-.55],[-.34,-.71],[.34,-.71],[.76,-.55],[.94,-.26],[.94,.33],[.75,.6],[.29,.73],[-.29,.73],[-.75,.6]],
    details:[{path:ellipse(0,-.27,.81,.39),tone:"rib"}]},
};

const MATERIALS = {
  mochi: {name:"もちもち", note:"やわらかく伸びて、ほどよく戻ります。", soft:1, pull:.95, radius:.43, bulge:.28, spring:155, damping:17, recovery:8, wave:1.8, wobble:.14},
  jelly: {name:"ぷるぷる", note:"小刻みに揺れが広がります。", soft:.9, pull:.7, radius:.53, bulge:.23, spring:198, damping:9, recovery:10, wave:4, wobble:.56},
  fluff: {name:"ふわふわ", note:"軽く沈んで、ふわっと膨らみます。", soft:.78, pull:.45, radius:.51, bulge:.11, spring:105, damping:19, recovery:2.3, wave:.7, wobble:.03},
  deep: {name:"むにむに", note:"指の周りが大きく盛り上がります。", soft:1.42, pull:.89, radius:.37, bulge:.48, spring:173, damping:17, recovery:6, wave:2.1, wobble:.12},
  foam: {name:"低反発", note:"押した跡が残り、ゆっくり戻ります。", soft:1.16, pull:.34, radius:.30, bulge:.12, spring:121, damping:21, recovery:1.08, wave:.65, wobble:.02},
  rubber: {name:"ゴム", note:"張りがあり、離すとすばやく弾みます。", soft:.61, pull:1.25, radius:.43, bulge:.19, spring:305, damping:12, recovery:17, wave:3.2, wobble:.37},
  slime: {name:"スライム", note:"引っぱると大きく伸び、粘りながら戻ります。", soft:1.2, pull:1.67, radius:.57, bulge:.18, spring:94, damping:17, recovery:1.9, wave:1.3, wobble:.07},
  water: {name:"水風船", note:"押した動きが反対側まで波のように伝わります。", soft:1.02, pull:.55, radius:.60, bulge:.51, spring:144, damping:9, recovery:6, wave:5.6, wobble:.66},
};

const SOUNDS = {
  sampleSqueak:{name:"きゅっ（きしみ）",sample:"squeak"},
  sampleBubble:{name:"ぷちぷち（気泡）",sample:"bubble"},
  sampleJelly:{name:"ぷるん（ゼリー）",sample:"jelly"},
  sampleMochi:{name:"むちっ（おもち）",sample:"mochi"},
  sampleSlime:{name:"ねちょっ（スライム）",sample:"slime"},
  sampleSponge:{name:"しゅくっ（スポンジ）",sample:"sponge"},
  puni:{name:"ぷにっ", duration:.19, from:174,to:91,cut:610,noise:.28, tone:.7, pulses:1},
  poyo:{name:"ぽよん", duration:.36, from:115,to:218,cut:406,noise:.1,tone:.8,pulses:2},
  pop:{name:"ぷちっ", duration:.075, from:270,to:85,cut:1500,noise:.82,tone:.26,pulses:1},
  mochi:{name:"もちっ", duration:.24, from:126,to:68,cut:375,noise:.55,tone:.41,pulses:2},
  squeeze:{name:"むぎゅっ", duration:.34, from:89,to:135,cut:640,noise:.72,tone:.46,pulses:1},
  poko:{name:"ぽこっ", duration:.13, from:225,to:103,cut:800,noise:.23,tone:.76,pulses:1},
  sticky:{name:"ぺたっ", duration:.17, from:163,to:71,cut:1040,noise:.84,tone:.25,pulses:2},
  fizz:{name:"しゅわしゅわ", duration:.4, from:213,to:360,cut:1850,noise:.78,tone:.14,pulses:8},
  crinkle:{name:"くしゅくしゅ", duration:.31, from:132,to:83,cut:1270,noise:.9,tone:.15,pulses:5},
  drop:{name:"水滴", duration:.23, from:300,to:172,cut:1000,noise:.13,tone:.7,pulses:1},
  none:{name:"音なし"},
};

const FINISHES = {
  matte:{name:"マット", gloss:.28, alpha:1, rim:.26, grain:1},
  gloss:{name:"ツヤツヤ", gloss:1, alpha:1, rim:.43, grain:0},
  translucent:{name:"半透明", gloss:.82, alpha:.78, rim:.67, grain:0},
  clear:{name:"クリア", gloss:1.18, alpha:.36, rim:.9, grain:0},
  pearl:{name:"パール", gloss:.85, alpha:.97, rim:.5, grain:0, pearl:true},
  glitter:{name:"ラメ", gloss:.67, alpha:.95, rim:.39, grain:2},
};
const COLORS = {pink:["桜","#eda2c5"], peach:["ピーチ","#ffae9b"], honey:["ハニー","#f4cb79"], mint:["ミント","#8bd4ba"], sky:["空色","#8bbde9"], lilac:["藤色","#b19be0"], cream:["ミルク","#f2e2d4"]};
const BACKGROUNDS = {lilac:"ラベンダー",peach:"ピーチ",mint:"ミント",sky:"空色",cream:"クリーム",night:"夜"};
const RANGES = {
  softness:["柔らかさ",40,165,100], elasticity:["弾力",45,155,100], recovery:["復元速度",40,180,100],
  wobble:["揺れの強さ",0,175,100], volume:["音量",0,100,52], pitch:["音程",65,155,100], size:["大きさ",55,125,100],
};
const DEFAULTS = {shape:"mochi",material:"mochi",sound:"puni",color:"pink",finish:"pearl",background:"lilac",
  muted:false,dark:false,vibration:false,...Object.fromEntries(Object.entries(RANGES).map(([key,[,,,initial]])=>[key,initial]))};
