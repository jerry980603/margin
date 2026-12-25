
{
/* 資料：在 Margin 裡打開時讀 Margin 的錯題和卷子（window.parent.__marginWeak），單獨打開時用產生時的快照 */
const BOOK={"說明": "常考＝學測常考程度 1–3，「據」寫依據：115解析＝翰林 115 學測自然試題分析（物理另含 113–114）【已驗證】；E3五屆＝110–114 第三次學測模擬考數A 單元題數（只含第一～三冊，是模考不是學測）【已驗證】；卷面＝學測題型配分【已驗證】；估＝【我的估計】。補速都是【我的估計】。", "科目": [{"名": "國文", "章": [{"章": "文意判讀（白話閱讀）", "常考": 3, "據": "估", "補速": "慢", "單元": ["文意判讀"], "點": ["選項和原文逐字比對（偷換、過度推論）", "找主旨句、段落關係", "作者態度、語氣", "跨文本比較（甲乙文）"]}, {"章": "文言文閱讀", "常考": 3, "據": "估", "補速": "中", "單元": ["文言文"], "點": ["省略主詞時判斷誰在說話", "常見虛詞（之、其、而、以、所）", "古今異義、一詞多義", "篇章主旨、人物評價"]}, {"章": "混合題", "常考": 3, "據": "估", "補速": "中", "單元": ["混合題"], "點": ["依文本作答，不寫文本外的知識", "字數限制內寫出關鍵詞", "圖表、引文的對照"]}, {"章": "詞語（成語、詞義）", "常考": 2, "據": "估", "補速": "快", "單元": ["詞語"], "點": ["文言詞義前後比較", "成語誤用（望文生義）", "詞語褒貶、適用對象"]}, {"章": "國學常識", "常考": 2, "據": "估", "補速": "快", "單元": ["國學常識"], "點": ["書信用語（提稱、啟事敬辭、結尾敬辭）", "諸子思想、代表人物", "文學流變、文體"]}, {"章": "修辭", "常考": 1, "據": "估", "補速": "快", "單元": ["修辭"], "點": ["類疊（類字／疊字）", "對偶、排比、層遞的差別", "錯綜（抽換詞面、交錯語次）"]}, {"章": "字音字形", "常考": 1, "據": "估", "補速": "快", "單元": ["字音字形"], "點": ["形近字讀音", "常見錯別字"]}, {"章": "語法", "常考": 1, "據": "估", "補速": "快", "單元": ["語法"], "點": ["詞性活用", "倒裝句"]}]}, {"名": "英文", "章": [{"章": "閱讀測驗", "常考": 3, "據": "卷面 24 分", "補速": "中", "單元": ["閱讀"], "點": ["配時：每篇不超過 6 分鐘", "主旨題、推論題", "NOT／EXCEPT 題型"]}, {"章": "翻譯、作文", "常考": 3, "據": "卷面 28 分", "補速": "中", "單元": ["翻譯", "作文"], "點": ["作文結構：主題句＋兩個支持＋結論", "句型：關係子句、分詞構句", "常見文法錯誤（時態、主詞動詞一致）"]}, {"章": "字彙", "常考": 2, "據": "卷面 10 分，也影響閱讀", "補速": "中", "單元": ["字彙"], "點": ["第 4～6 級單字", "形近字（易混淆）", "片語與搭配詞"]}, {"章": "綜合測驗", "常考": 2, "據": "卷面 10 分", "補速": "中", "單元": ["綜合測驗"], "點": ["轉折詞、連接詞", "片語慣用法", "上下文語意"]}, {"章": "文意選填", "常考": 2, "據": "卷面 10 分", "補速": "快", "單元": ["文意選填"], "點": ["先標詞性再填", "一錯連錯：不確定的先跳過", "字形變化（時態、單複數）"]}, {"章": "混合題", "常考": 2, "據": "卷面約 10 分", "補速": "快", "單元": ["混合題"], "點": ["照文章原字作答", "字形變化（詞性轉換）"]}, {"章": "篇章結構", "常考": 2, "據": "卷面 8 分", "補速": "快", "單元": ["篇章結構"], "點": ["代名詞、指示詞的指涉", "段落開頭句"]}]}, {"名": "數A", "章": [{"章": "排列組合", "常考": 3, "據": "E3五屆 14 題（含機率）", "補速": "慢", "單元": ["排列組合"], "點": ["分類 vs 分步（加法、乘法原理）", "重複組合 H（整數解個數）", "取捨原理（排容）", "相同物排列"]}, {"章": "機率", "常考": 3, "據": "E3五屆 14 題（含排組）", "補速": "中", "單元": ["機率"], "點": ["獨立事件判斷：P(A∩B)=P(A)P(B)", "條件機率", "期望值", "貝氏定理"]}, {"章": "三角（三角比、三角函數）", "常考": 3, "據": "E3五屆 21 題", "補速": "中", "單元": ["三角函數"], "點": ["疊合 a sin x + b cos x", "圖形平移、週期、對稱軸", "正餘弦定理"]}, {"章": "平面向量", "常考": 3, "據": "E3五屆 13 題", "補速": "中", "單元": ["平面向量"], "點": ["內積與投影", "分點公式", "向量面積公式"]}, {"章": "多項式函數", "常考": 3, "據": "E3五屆 11 題", "補速": "中", "單元": ["多項式函數"], "點": ["三次函數圖形（一次近似）", "餘式定理、因式定理", "多項式不等式"]}, {"章": "指數與對數", "常考": 2, "據": "E3五屆 10 題", "補速": "快", "單元": ["指數對數"], "點": ["對數運算律", "指數、對數函數圖形", "常用對數估算位數"]}, {"章": "直線與圓", "常考": 2, "據": "E3五屆 8 題", "補速": "中", "單元": ["直線與圓"], "點": ["點到直線距離", "斜率、直線方程式", "圓與直線的關係"]}, {"章": "數據分析", "常考": 2, "據": "E3五屆 8 題", "補速": "快", "單元": ["數據分析"], "點": ["迴歸直線（過平均點、斜率 r·σy/σx）", "殘差和＝0", "相關係數與標準差"]}, {"章": "數列與級數", "常考": 2, "據": "E3五屆 7 題", "補速": "快", "單元": ["數列"], "點": ["等差、等比", "Σ 公式", "遞迴關係"]}, {"章": "空間向量", "常考": 2, "據": "估（第四冊，E3 不考）", "補速": "中", "單元": ["空間向量"], "點": ["平行六面體體積＝三重積", "內積、外積", "空間坐標與立體圖形"]}, {"章": "空間中的平面與直線", "常考": 2, "據": "估（第四冊，E3 不考）", "補速": "中", "單元": ["空間中的平面"], "點": ["平面方程式（法向量）", "點到平面距離", "兩平面夾角"]}, {"章": "矩陣", "常考": 2, "據": "估（第四冊，E3 不考）", "補速": "快", "單元": ["矩陣"], "點": ["線性變換的幾何意義", "面積比＝|行列式|", "反方陣、矩陣乘法"]}, {"章": "數與式", "常考": 1, "據": "E3五屆 6 題", "補速": "快", "單元": ["絕對值不等式"], "點": ["絕對值不等式", "算幾不等式"]}]}, {"名": "物理", "組": "自然", "章": [{"章": "電與磁（含光波、都卜勒）", "常考": 3, "據": "115解析：113–115 占物理 19–31%", "補速": "中", "單元": [], "點": ["電流磁效應（右手定則）", "電磁感應（冷次定律）", "光波、都卜勒效應", "電磁波"]}, {"章": "能量（含核能、熱）", "常考": 3, "據": "115解析：113–115 占物理 19–26%", "補速": "中", "單元": ["核能", "熱對流", "彈力"], "點": ["質能互換 E=mc²、核分裂與核融合", "力學能守恆、彈力位能", "熱的傳播（傳導、對流、輻射）", "數量級估算"]}, {"章": "量子現象", "常考": 2, "據": "115解析：每年差很多（3–31%）", "補速": "快", "單元": ["光電效應", "光譜"], "點": ["光電效應：頻率決定能不能打出電子、強度決定數量", "原子能階與光譜", "波粒二象性"]}, {"章": "物體的運動與萬有引力", "常考": 2, "據": "115解析：113–115 占物理 11–17%", "補速": "中", "單元": ["行星運動"], "點": ["克卜勒三定律", "牛頓運動定律", "萬有引力與圓周運動"]}, {"章": "物質的組成與交互作用", "常考": 1, "據": "115解析：113–115 占物理 6–13%", "補速": "快", "單元": [], "點": ["四種基本交互作用", "原子的尺度與結構"]}]}, {"名": "化學", "組": "自然", "章": [{"章": "化學鍵與物質構造", "常考": 3, "據": "115解析 8 分", "補速": "中", "單元": ["化學鍵"], "點": ["離子鍵、共價鍵、金屬鍵", "分子極性", "路易斯結構"]}, {"章": "化學式與化學計量", "常考": 3, "據": "115解析 8 分", "補速": "中", "單元": ["化學反應"], "點": ["莫耳與方程式係數", "限量試劑", "產率、原子經濟"]}, {"章": "酸鹼", "常考": 2, "據": "115解析 4 分", "補速": "中", "單元": ["酸鹼"], "點": ["指示劑變色範圍", "pH 計算", "酸鹼滴定、當量點"]}, {"章": "溶液與溶解度", "常考": 2, "據": "115解析 4 分", "補速": "快", "單元": ["溶液"], "點": ["極性與「同類互溶」", "濃度換算（重量%、莫耳濃度）", "溶解度"]}, {"章": "物質的分類與狀態", "常考": 2, "據": "115解析 4 分", "補速": "快", "單元": ["物質狀態"], "點": ["相圖讀法（三相點、超臨界流體）", "混合物分離方法"]}, {"章": "氧化還原", "常考": 2, "據": "115解析：命題主軸之一", "補速": "中", "單元": ["氧化還原"], "點": ["氧化數", "氧化劑、還原劑判斷", "電池"]}, {"章": "原子結構與週期表", "常考": 1, "據": "115解析 2 分", "補速": "快", "單元": ["原子結構", "週期表"], "點": ["電子組態、價電子", "週期趨勢（半徑、游離能）", "同位素、同素異形體"]}, {"章": "有機與生活中的化學", "常考": 1, "據": "115解析：少量", "補速": "快", "單元": ["硬水與肥皂"], "點": ["官能基辨認", "硬水、肥皂與清潔劑", "能源與環境"]}]}, {"名": "生物", "組": "自然", "章": [{"章": "遺傳（含 DNA、減數分裂）", "常考": 3, "據": "115解析 6 題", "補速": "中", "單元": ["DNA與遺傳", "減數分裂"], "點": ["遺傳物質：DNA→RNA→蛋白質", "孟德爾遺傳、ABO 血型、譜系圖", "基因轉殖及其應用", "減數分裂與染色體數"]}, {"章": "細胞", "常考": 3, "據": "115解析 5 題", "補速": "中", "單元": ["細胞", "生物分子"], "點": ["細胞週期：DNA 在間期複製", "細胞與能量（光合、呼吸）", "胞器功能、顯微測量", "細胞學說的發展"]}, {"章": "演化與分類", "常考": 3, "據": "115解析 5 題", "補速": "快", "單元": ["演化", "分類與親緣"], "點": ["支序圖（親緣關係樹）判讀", "演化概念對分類的影響", "地質年代（古、中、新生代）", "病毒"]}, {"章": "實驗判讀與探究", "常考": 2, "據": "估（跨章節出現）", "補速": "中", "單元": ["實驗判讀"], "點": ["操縱變因、應變變因、控制變因", "對照組設計", "從圖表推結論（不過度推論）"]}, {"章": "生態與多樣性", "常考": 1, "據": "115解析 0 題", "補速": "快", "單元": [], "點": ["食物網、能量流動", "生物多樣性的層次"]}]}, {"名": "地科", "組": "自然", "章": [{"章": "地層、化石與固體地球", "常考": 3, "據": "115解析：地層化石 29%", "補速": "中", "單元": ["地球內部", "地層"], "點": ["P 波、S 波與地球分層", "化石與地層對比、放射性定年", "板塊邊界類型"]}, {"章": "天文（宇宙與天體）", "常考": 3, "據": "115解析：宇宙與天體 21%", "補速": "快", "單元": ["星等", "天球與月相"], "點": ["視星等、絕對星等與距離", "恆星顏色與表面溫度", "周日運動、月相"]}, {"章": "海洋與海氣交互（潮汐、聖嬰）", "常考": 2, "據": "估（115 其餘約一半，沒細分）", "補速": "快", "單元": ["潮汐", "聖嬰現象", "海洋"], "點": ["聖嬰、反聖嬰的海溫與風向", "潮汐成因、每天延後約 50 分鐘", "海水鹽度、溫度分布"]}, {"章": "大氣與天氣", "常考": 2, "據": "估（115 其餘約一半，沒細分）", "補速": "快", "單元": ["天氣圖"], "點": ["天氣圖判讀（高低壓、鋒面）", "大氣溫度、壓力隨高度變化", "颱風路徑與強度"]}]}]}, MOCKS=[{"模考": "一模", "國文": "14", "數A": "14", "英文": "12", "自然": "13", "社會": "", "來源": "三模分析（使用者提供）"}, {"模考": "二模", "國文": "15", "數A": "12", "英文": "12", "自然": "12", "社會": "", "來源": "三模分析（使用者提供）"}, {"模考": "三模", "國文": "15", "數A": "13", "英文": "9", "自然": "12", "社會": "13", "來源": "使用者提供 2026-11-20"}], SNAP={"today":"","mistakes":[],"papers":[]};
/* 在 Margin 裡打開：跟著 Margin 設定的淺色／深色 */
try{const th=window.parent!==window&&window.parent.document.documentElement.dataset.theme;if(th)document.documentElement.dataset.theme=th}catch(e){}
/* Margin 還沒載入任何錯題（剛打開、離線沒快取）就先用快照，不要畫出一張空地圖 */
const SRC=(()=>{try{const m=window.parent!==window&&window.parent.__marginWeak,d=m&&m.data();return d&&d.mistakes&&d.mistakes.length?d:null}catch(e){return null}})()||SNAP;
const D=(()=>{
 const RECENT="2026-11-15",SKILL="讀算時",TOP=3,ZONES=["立刻補","兩週內","維持","先放著"],SPEED={"快":1,"中":0,"慢":-0.5};
 const score=m=>{let s=SKILL.includes(m.錯因)?0.3:("觀法".includes(m.錯因)?1.5:1);if((m.登記日||"")>=RECENT)s*=1.5;if(String(m.把握)==="3")s+=1;return s};
 const zone=(need,ms)=>ms>=1.5||(need===3&&ms>0)?"兩週內":need>=2?"維持":"先放著";
 const ms=SRC.mistakes||[],subs=BOOK.科目.map(sub=>{
  const alias={};sub.章.forEach(c=>c.單元.forEach(u=>alias[u]=c.章));
  const mine=ms.filter(m=>m.科目===sub.名);
  const 章=sub.章.map(c=>{const mm=mine.filter(m=>alias[m.單元]===c.章).sort((a,b)=>(b.登記日||"").localeCompare(a.登記日||""));
   const s=Math.round(mm.reduce((a,m)=>a+score(m),0)*10)/10;
   return {章:c.章,科:sub.名,常考:c.常考,據:c.據||"估",補速:c.補速,點:c.點,分:s,區:zone(c.常考,s),序:c.常考*1.2+s+SPEED[c.補速],
    錯:mm.map(m=>({出:m.出處,因:m.錯因})),技巧:mm.filter(m=>SKILL.includes(m.錯因)).length}});
  return {名:sub.名,組:sub.組||sub.名,章};
 });
 const tabs=["英文","數A","自然","國文"].map(t=>{
  const ss=subs.filter(s=>s.組===t);
  ss.flatMap(s=>s.章).filter(c=>c.分>=4).sort((a,b)=>b.序-a.序).slice(0,TOP).forEach(c=>c.區="立刻補");
  ss.forEach(s=>s.章.sort((a,b)=>ZONES.indexOf(a.區)-ZONES.indexOf(b.區)||b.序-a.序));
  ss.sort((a,b)=>ZONES.indexOf(a.章[0].區)-ZONES.indexOf(b.章[0].區)||b.章[0].序-a.章[0].序);
  const names=ss.map(s=>s.名),mine=ms.filter(m=>names.includes(m.科目));
  return {名:t,科:ss,
   技巧:ss.flatMap(s=>s.章).filter(c=>c.技巧>=3).map(c=>`${c.章} ${c.技巧} 題`),
   因:{"觀念・方法":mine.filter(m=>"觀法".includes(m.錯因)).length,"忘記":mine.filter(m=>m.錯因==="忘").length,"讀錯・算錯・時間":mine.filter(m=>SKILL.includes(m.錯因)).length},
   級分值:MOCKS.filter(r=>r[t]).map(r=>[r.模考,+r[t]]),
   卷子:(SRC.papers||[]).filter(p=>p.科目===t).map(p=>`${p.出處} ${p.得分}/${p.滿分}`).slice(-3)};
 });
 const d=new Date(),today=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
 return {tabs,更新:today,剩:Math.round((new Date(2027,0,22)-new Date(d.getFullYear(),d.getMonth(),d.getDate()))/864e5),錯題數:ms.length,說明:BOOK.說明,來源:SRC===SNAP?"電腦的紀錄（"+SNAP.today+"）":"Margin"};
})();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const Z=["立刻補","兩週內","維持","先放著"];
const ZS=[null,["var(--pkd)","var(--bg)"],["var(--emd)","var(--soft)"],["var(--grid)","var(--bg)"]];
const short=s=>s.replace(/（.*?）/g,"");
const label=c=>(c.科!==c.組?c.科+"・":"")+short(c.章);
const more=c=>`<div class="more"><ul>${c.點.map(p=>`<li>${esc(p)}</li>`).join("")}</ul>`+
 (c.錯.length?`<div class="chips">${c.錯.map(m=>`<span class="chip">${esc(m.出)} ${esc(m.因)}</span>`).join("")}</div>`:"")+
 `<div class="src">學測常考 ${"●".repeat(c.常考)}${"○".repeat(3-c.常考)}（${esc(c.據)}）・補起來${esc(c.補速)}</div></div>`;
const flat=t=>t.科.flatMap(s=>s.章.map(c=>({...c,組:t.名})));
const all=[];

function spark(vs){
 const w=96,h=40,x=i=>8+i*(w-16)/(vs.length-1||1),y=v=>h-4-(v-6)/9*(h-10);
 const pts=vs.map(([,v],i)=>`${x(i)},${y(v)}`).join(" ");
 return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
 <polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>${
 vs.map(([m,v],i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="${i===vs.length-1?5:3.5}" fill="${i===vs.length-1?"var(--em)":"currentColor"}" stroke="var(--bg)" stroke-width="2" data-tip="${esc(m)}：${v} 級分"/>`).join("")}</svg>`;
}

let n=0;
document.getElementById("cols").innerHTML=D.tabs.map(t=>{
 const cs=flat(t).sort((a,b)=>Z.indexOf(a.區)-Z.indexOf(b.區)||b.序-a.序);
 const top=cs.filter(c=>c.區==="立刻補");
 const v=t.級分值, a=v[0][1], b=v.at(-1)[1], d=b-a;
 const trend=`<div class="trend">${spark(v)}<p><b>級分 ${v.map(x=>x[1]).join(" → ")}</b>${d<0?`比一模掉 ${-d} 級`:d>0?`比一模進步 ${d} 級`:"跟一模一樣"}</p></div>`;
 const warn=t.技巧.length?`<div class="warn"><b>⚑</b><span>${esc(t.技巧.join("、"))}錯在時間不夠或讀錯，<strong>練配時</strong>，不是補觀念</span></div>`:"";
 const rows=top.map(c=>`<details class="row"><summary><span class="n">${++n}</span><span class="nm">${esc(label(c))}</span>
  <span class="wr">${c.錯.length}<small>錯題</small></span><span class="pt">${esc(c.點[0])}</span></summary>${more(c)}</details>`).join("");
 const rest=[1,2,3].map(k=>{const zs=cs.filter(c=>c.區===Z[k]);if(!zs.length)return"";
  return `<p class="lab"><i style="--c:${ZS[k][0]}"></i>${Z[k]}・${zs.length} 章</p><div class="tags">${zs.map(c=>{all.push(c);
  return `<button class="tag" style="--c:${ZS[k][0]};--b:${ZS[k][1]}" data-i="${all.length-1}">${esc(label(c))}${c.錯.length?`<em>${c.錯.length}</em>`:""}</button>`}).join("")}</div>`}).join("");
 return `<article class="col"><div class="head"><h2>${esc(t.名)}</h2><small>${esc(t.卷子.at(-1)||"")}</small></div>${trend}
 <div class="now"><p class="lab"><i style="--c:var(--ink)"></i>立刻補</p>${rows}${warn}</div><div class="rest">${rest}</div></article>`;
}).join("");

/* 章節卡 */
const sheet=document.getElementById("sheet"),body=document.getElementById("sheetbody");
let last=null;
const open=c=>{body.innerHTML=`<p class="zone">${esc(c.組)}・${esc(c.區)}・錯 ${c.錯.length} 題</p><h4>${esc(c.章)}</h4>${more(c)}`;sheet.classList.add("on");document.getElementById("close").focus()};
const shut=()=>{sheet.classList.remove("on");if(last)last.focus()};
document.getElementById("cols").addEventListener("click",e=>{const b=e.target.closest(".tag");if(b){last=b;open(all[+b.dataset.i])}});
document.getElementById("close").addEventListener("click",shut);
addEventListener("keydown",e=>{if(e.key==="Escape")shut()});

/* 錯因圖 */
const keys=Object.keys(D.tabs[0].因),cols=["var(--s1)","var(--s2)","var(--s3)"];
const tot=t=>keys.reduce((a,k)=>a+t.因[k],0);
const sum=k=>D.tabs.reduce((a,t)=>a+t.因[k],0),grand=keys.reduce((a,k)=>a+sum(k),0);
const share=t=>t.因[keys[2]]/tot(t),hi=[...D.tabs].sort((a,b)=>share(b)-share(a))[0];
document.getElementById("chead").textContent=`${Math.round(sum(keys[0])/grand*100)}% 的錯題，是觀念或方法不會`;
document.getElementById("clead").textContent=`這些要回課本看範例、再做類似題。「讀錯・算錯・時間」比例最高的是${hi.名}（${Math.round(share(hi)*100)}%），那部分練作答方法就好。`;
document.getElementById("legend").innerHTML=keys.map((k,i)=>`<span><i style="--c:${cols[i]}"></i>${esc(k)}</span>`).join("");
document.getElementById("bars").innerHTML=D.tabs.map(t=>`<b>${esc(t.名)}</b><div class="stack">${keys.map((k,i)=>{const v=t.因[k],p=v/tot(t)*100;return v?
 `<div style="--c:${cols[i]};flex:${v}" data-tip="${esc(t.名)}・${esc(k)}：${v} 題（${Math.round(p)}%）">${p>=12?v:""}</div>`:""}).join("")}</div><span class="tot">${tot(t)} 題</span>`).join("");
document.getElementById("table").innerHTML=`<table><thead><tr><th>科目</th>${keys.map(k=>`<th>${esc(k)}</th>`).join("")}<th>合計</th></tr></thead><tbody>${
 D.tabs.map(t=>`<tr><td>${esc(t.名)}</td>${keys.map(k=>`<td>${t.因[k]}</td>`).join("")}<td>${tot(t)}</td></tr>`).join("")}</tbody></table>`;

/* 提示框 */
const tip=document.getElementById("tip");
const showTip=e=>{const el=e.target.closest&&e.target.closest("[data-tip]");if(!el){tip.style.opacity=0;return}
 tip.textContent=el.dataset.tip;const r=el.getBoundingClientRect();
 tip.style.left=Math.min(innerWidth-tip.offsetWidth-8,Math.max(8,r.left+r.width/2-tip.offsetWidth/2))+"px";
 tip.style.top=Math.max(8,r.top-tip.offsetHeight-8)+"px";tip.style.opacity=1};
document.addEventListener("pointerover",showTip);document.addEventListener("pointerdown",showTip);
addEventListener("scroll",()=>tip.style.opacity=0,{passive:true});

/* 窄螢幕左右滑 */
const box=document.getElementById("cols");
const step=d=>box.scrollBy({left:d*(box.querySelector(".col").offsetWidth+16),behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});
document.getElementById("prev").addEventListener("click",()=>step(-1));
document.getElementById("next").addEventListener("click",()=>step(1));
box.addEventListener("keydown",e=>{if(e.key==="ArrowLeft")step(-1);if(e.key==="ArrowRight")step(1)});

document.getElementById("total").textContent=n;
document.getElementById("days").textContent=D.剩;
document.getElementById("sub").textContent=`從 ${D.錯題數} 題錯題和學測配分排出來。粉紅色是這週先讀的，點章節看知識點和錯題。`;
document.getElementById("foot").innerHTML=`<p>錯題來自${esc(D.來源)}，今天 ${esc(D.更新)}；級分是一到三模。</p>
<p>排法：每題錯題算分（觀念、方法 1.5，忘記 1，讀錯、算錯、時間 0.3；11/15 後錯的 ×1.5；把握 3 還錯 +1）。錯題分 4 以上的章節，照「常考×1.2＋錯題分＋補得快加分」排，每科取前 3 名＝立刻補。</p>
<p>${esc(D.說明)}</p>`;
}
