/* 相似字＆同字根：字組（2026-12-20 Claude 挑的，從字庫裡找同字根、同字首、同字尾又容易搞混的字）。
   每一組：id、名稱、「字:拆解」用 | 分開。拆解只當記法，答完才出現，不是考試內容。
   kind：r 同字根、x 同字尾（字幹一樣、字尾不同，意思不同）、f 同字首或整體長得像。
   中文從字庫拿；字庫沒有的字引擎會略過（test-vx.js 會列出來）。字根的意思參考 Iowa Reading Research Center 的高頻字根表，
   拆解的中文說明是 Claude 寫的。效果是中等程度【我的估計】。 */
(function (root) {
  var R = [
    ["tract", "tract＝拉", "attract:at- 向＋拉→吸引|abstract:abs- 離開＋拉→抽離→抽象的|extract:ex- 出＋拉→抽取|contract:con- 一起＋拉→縮緊；約定|subtract:sub- 下＋拉→減去|distract:dis- 分開＋拉→分心"],
    ["spect", "spect＝看", "inspect:in- 進去＋看→檢查|suspect:sus- 由下＋看→懷疑|respect:re- 再＋看→尊敬|aspect:a- 向＋看→看到的一面|prospect:pro- 向前＋看→前景|perspective:per- 看穿→觀點|spectacular:值得看的→壯觀的|spectator:看的人→觀眾"],
    ["duc", "duc＝引導", "produce:pro- 向前＋引→生產|reduce:re- 往回＋引→減少|introduce:intro- 進入＋引→介紹|conduct:con- 一起＋引→進行|induce:in- 進＋引→誘使|educate:e- 出＋引→教育"],
    ["port", "port＝搬運", "import:im- 進＋運→進口|export:ex- 出＋運→出口|transport:trans- 跨越＋運→運輸|support:sup- 由下＋扛→支持|report:re- 回＋帶→報告|portable:可搬的→手提的"],
    ["ject", "ject＝丟", "reject:re- 往回＋丟→拒絕|inject:in- 進＋丟→注射|project:pro- 向前＋丟→投射；計畫|object:ob- 對著＋丟→反對|subject:sub- 下＋丟→使遭受；主題"],
    ["scrib", "scrib／script＝寫", "describe:de- 寫下來→描述|prescribe:pre- 預先＋寫→開藥方|subscribe:sub- 在下面＋寫（簽名）→訂閱|script:寫下的東西→劇本"],
    ["vis", "vis／vid＝看", "visible:看得到的|visual:視覺的|vision:視力；眼光|revise:re- 再＋看→修訂|supervise:super- 在上面＋看→監督|advise:ad- 向＋看法→勸告|evident:e- 出＋看→明顯的|vivid:注意：viv 是「活」→生動的|devise:想出；設計（不是 device 裝置）"],
    ["dict", "dict＝說", "predict:pre- 預先＋說→預測|contradict:contra- 相反＋說→反駁|dictate:說給人寫→口述；命令|verdict:ver 真＋說→裁決|addict:ad- 向＋說→沉迷的人|indicate:in- 指著說→指出"],
    ["mit", "mit／miss＝送", "admit:ad- 向＋送→准許進入；承認|submit:sub- 下＋送→提交|permit:per- 通過＋送→允許|commit:com- 一起＋送→投入；犯（罪）|omit:o- 離開＋送→省略|transmit:trans- 跨越＋送→傳送|emit:e- 出＋送→排放|dismiss:dis- 分開＋送→解散"],
    ["pend", "pend／pens＝懸掛；秤（付錢）", "depend:de- 往下＋掛→依靠|suspend:sus- 下＋掛→暫停；懸掛|expense:ex- 出＋付→花費|compensate:com- 一起＋秤→補償|pension:付的錢→退休金|pending:懸著的→待決定的"],
    ["pos", "pos＝放", "expose:ex- 出＋放→暴露|oppose:op- 對著＋放→反對|propose:pro- 向前＋放→提議|impose:im- 上＋放→強加|compose:com- 一起＋放→組成|suppose:sup- 下＋放→假定|dispose:dis- 分開＋放→處理掉|purpose:pur- 向前＋放→目的"],
    ["press", "press＝壓", "express:ex- 出＋壓→表達|impress:im- 進＋壓→使印象深刻|depress:de- 往下＋壓→使沮喪|oppress:op- 對著＋壓→壓迫|suppress:sup- 下＋壓→壓制"],
    ["rupt", "rupt＝破", "interrupt:inter- 中間＋破→打斷|corrupt:cor- 完全＋破→腐敗的|bankrupt:bank 銀行＋破→破產的|abrupt:ab- 離開＋破→突然的|erupt:e- 出＋破→爆發|disrupt:dis- 分開＋破→擾亂"],
    ["sist", "sist＝站", "insist:in- 站在上面不走→堅持（主張）|resist:re- 反＋站→抵抗|assist:as- 站在旁邊→協助|consist:con- 一起＋站→組成|persist:per- 一直＋站→堅持（做下去）"],
    ["struct", "struct＝建造", "construct:con- 一起＋造→建造|instruct:in- 往裡＋造→教導|structure:造出來的→結構|destruction:de- 拆＋造→破壞|obstruct:ob- 擋著＋造→阻礙"],
    ["tain", "tain＝握住", "contain:con- 一起＋握→包含|maintain:main 手＋握→維持|obtain:ob- 向＋握→獲得|retain:re- 往回＋握→保留|sustain:sus- 由下＋握→支撐；維持|entertain:enter- 之間＋握→娛樂；款待|attain:at- 向＋碰到→達到|detain:de- 離開＋握→拘留"],
    ["ven", "ven＝來", "prevent:pre- 先＋來→預防|invent:in- 進＋來（想到）→發明|event:e- 出＋來→事件|venue:來的地方→場地|revenue:re- 回＋來→收入|convene:con- 一起＋來→召開|intervene:inter- 中間＋來→介入"],
    ["vert", "vert／vers＝轉", "convert:con- 全部＋轉→轉換|reverse:re- 往回＋轉→顛倒|diverse:di- 分開＋轉→多樣的|adverse:ad- 對著＋轉→不利的|divert:di- 分開＋轉→使轉向|avert:a- 離開＋轉→避開|version:轉出來的樣子→版本|controversy:contro- 相反＋轉→爭議"],
    ["ceed", "ceed／ced／cess＝走", "proceed:pro- 向前＋走→繼續進行|exceed:ex- 出＋走→超過|succeed:suc- 接著＋走→接替；成功|precede:pre- 前面＋走→在…之前|concede:con- 完全＋退→承認；讓步|access:ac- 向＋走→接近|recession:re- 往回＋走→衰退"],
    ["ceiv", "ceiv／cept＝拿", "receive:re- 回＋拿→收到|perceive:per- 全部＋拿→察覺|conceive:con- 一起＋拿→構想|deceive:de- 離開＋拿→欺騙|accept:ac- 向＋拿→接受|except:ex- 出＋拿→除了|concept:con- 一起＋拿→概念"],
    ["clud", "clud／clus＝關", "include:in- 裡面＋關→包含|exclude:ex- 外面＋關→排除|conclude:con- 全部＋關→下結論|exclusive:關在外面的→獨有的"],
    ["cur", "cur＝跑", "occur:oc- 跑過來→發生|incur:in- 跑進來→招致|current:跑動的→水流；目前的|currency:在流通的→貨幣|curriculum:跑的路線→課程"],
    ["fer", "fer＝帶", "prefer:pre- 先＋帶→比較喜歡|refer:re- 回＋帶→參考；提到|transfer:trans- 跨越＋帶→轉移|infer:in- 進＋帶→推論|suffer:suf- 由下＋承受→受苦|differ:dif- 分開＋帶→不同|offer:of- 向＋帶→提供"],
    ["flect", "flect／flex＝彎", "reflect:re- 往回＋彎→反射；反映|flexible:可以彎的→有彈性的|reflection:彎回來的→倒影；反省"],
    ["gress", "gress＝走", "progress:pro- 向前＋走→進步|aggressive:ag- 向著＋走→有攻擊性的|congress:con- 一起＋走→國會|progressive:一直往前走的→進步的"],
    ["ply", "ply＝摺；填", "imply:im- 裡面＋摺→暗示|apply:ap- 向＋貼→申請；應用|supply:sup- 由下＋填→供應|multiply:multi 多＋摺→乘；增加|comply:com- 完全＋填→遵守|reply:re- 往回＋摺→回覆"],
    ["sum", "sum＝拿", "assume:as- 向＋拿→假定|consume:con- 全部＋拿→消耗|resume:re- 再＋拿→恢復|presume:pre- 先＋拿→推測"],
    ["sign", "sign＝記號", "assign:as- 給＋記號→指派|resign:re- 往回＋簽→辭職|design:de- 畫出記號→設計|signal:記號→信號|signature:簽的字→簽名|significant:有記號的→重要的"],
    ["sens", "sens／sent＝感覺", "sensitive:感覺敏銳的→敏感的|sensible:有判斷力的→明智的|sensation:感覺；轟動|consent:con- 一起＋感覺→同意|resent:re- 反＋感覺→憤恨|sentimental:多愁善感的|consensus:con- 一起＋感覺→共識"],
    ["serv", "serv＝保留；服務", "reserve:re- 往回＋留→預訂；保留|preserve:pre- 先＋留→保存|conserve:con- 全部＋留→節約；保護|observe:ob- 對著＋看守→觀察|deserve:de- 完全＋服務→應得"],
    ["solv", "solv／solu＝鬆開", "solve:解開→解決|resolve:re- 再＋解→解決；下決心|dissolve:dis- 散開＋鬆→溶解|resolution:決心；決議|absolute:ab- 離開＋鬆→不受限的→絕對的"],
    ["tend", "tend／tens／tent＝伸", "extend:ex- 出＋伸→延伸|intend:in- 往＋伸→打算|attend:at- 向＋伸→出席|pretend:pre- 前面＋伸→假裝|contend:con- 一起＋伸→競爭；主張|intense:往裡繃的→強烈的|extensive:往外伸的→廣泛的|intensive:往內集中的→密集的"],
    ["tribut", "tribut＝給", "contribute:con- 一起＋給→貢獻|distribute:dis- 分開＋給→分配|attribute:at- 向＋給→歸因於|tribute:給出的→敬意"],
    ["viv", "viv／vit＝活", "survive:sur- 超過＋活→存活|revive:re- 再＋活→復甦|vivid:像活的→生動的|vital:跟生命有關的→極重要的"],
    ["voc", "voc／vok＝叫；聲音", "vocal:聲音的|advocate:ad- 向＋叫→提倡|provoke:pro- 向前＋叫→激怒|evoke:e- 出＋叫→喚起"],
    ["mot", "mov／mot＝動", "promote:pro- 向前＋動→促進；升職|remote:re- 往回＋移→遙遠的|motivate:使動起來→激勵|remove:re- 往回＋移→移除|emotion:e- 出＋動→情緒|motive:讓人動的→動機"],
    ["fect", "fect／fic＝做", "affect:af- 對著＋做→影響|effect:ef- 出＋做→效果|infect:in- 進去＋做→感染|defect:de- 沒＋做好→缺陷|perfect:per- 全部＋做→完美的|efficient:做得出來的→有效率的|sufficient:做得夠的→足夠的|deficit:de- 沒＋做到→赤字"],
    ["form", "form＝形狀", "inform:in- 給＋形→通知|reform:re- 再＋形→改革|transform:trans- 跨越＋形→轉變|conform:con- 同樣＋形→遵從|perform:per- 完全＋做成→表演；執行|formation:形成"],
    ["cid", "cid／cis＝切；cid＝落", "precise:pre- 先＋切→精確的|concise:con- 全部＋切→簡潔的|decisive:切斷的→果斷的；決定性的|incident:in- 上＋落→事件|accident:ac- 向＋落→意外|coincidence:co- 一起＋落→巧合"],
    ["pel", "pel／puls＝推", "compel:com- 一起＋推→強迫|impulse:im- 裡面＋推→衝動|compulsory:被推著的→強制的"],
    ["sequ", "sequ／secu＝跟隨", "sequence:跟著排的→順序|consequence:con- 一起＋跟→後果|subsequent:sub- 在後＋跟→隨後的|consecutive:一個跟一個→連續的|prosecute:pro- 向前＋跟→起訴"],
    ["quir", "quir／quest＝求、問", "acquire:ac- 向＋求→獲得|require:re- 再＋求→需要|inquire:in- 進去＋問→詢問|request:re- 再＋求→請求|inquiry:問的動作→詢問；調查|conquer:con- 全部＋求→征服"],
    ["lect", "lect＝選；收集", "elect:e- 出＋選→選舉|select:se- 分開＋選→挑選|collect:col- 一起＋收→收集|neglect:neg 不＋收→忽視|intellectual:intel 之間＋選→智力的|dialect:dia 之間＋說→方言"],
    ["strict", "strict／strain＝拉緊", "restrict:re- 往回＋拉緊→限制|restrain:re- 往回＋拉→克制|strain:拉緊→壓力；拉傷|constraint:con- 一起＋拉緊→限制|district:dis- 分開＋劃→地區|strict:拉緊的→嚴格的"],
    ["fin", "fin＝結束；界限", "confine:con- 一起＋界限→限制|define:de- 劃＋界限→下定義|refine:re- 再＋做到底→精煉|finite:有界限的→有限的|infinite:in- 不＋有限→無限的|definite:劃清界限的→明確的"],
    ["gener", "gen＝產生；種類", "generate:產生|generous:出身好的→慷慨的|genuine:天生的→真正的|genetic:基因的|generation:生出來的一代→世代|genius:天生的才能→天才"],
    ["cred", "cred＝相信", "credit:相信→信用；功勞|credible:可以相信的|incredible:in- 不＋可信→難以置信的|credibility:可信度"],
    ["spir", "spir＝呼吸", "inspire:in- 進＋吸→激勵|aspire:a- 向＋呼吸→渴望|conspiracy:con- 一起＋呼吸→陰謀|spiritual:spirit 精神→精神上的|expire:ex- 出＋呼吸→到期"],
    ["claim", "claim＝喊", "proclaim:pro- 向前＋喊→宣布|exclaim:ex- 出＋喊→驚叫"],
    ["volv", "volv／volu＝轉", "involve:in- 進＋轉→牽涉|evolve:e- 出＋轉→演化|evolution:轉出來→演化|revolution:re- 一圈＋轉→革命；公轉|revolve:re- 一圈＋轉→旋轉"],
    ["val", "val／vail＝價值；強", "evaluate:e- 出＋價值→評估|valid:有效力的→有效的|prevail:pre- 超過＋強→盛行|available:可以用的|equivalent:equi 相等＋價值→相等的|invaluable:in- 無法＋估價→非常寶貴的"],
    ["mand", "mand＝命令", "demand:de- 強烈＋命令→要求|command:com- 全部＋命令→指揮|recommend:re- 再＋託付→推薦|mandate:命令→授權；指令"],
    ["jud", "jur／jud＝法律", "judicial:法官的→司法的|jury:發誓的人→陪審團|prejudice:pre- 先＋判斷→偏見|injure:in- 不＋正當→傷害"],
    ["leg", "leg＝法律；派", "legal:法律的→合法的|legislation:立法|legitimate:合法的；正當的|delegate:派出去的人→代表|legacy:遺留下來的→遺產|legend:要讀的故事→傳說|privilege:privi 私人＋法律→特權"],
    ["nat", "nov＝新", "novel:新的；小說|innovation:in- 進＋新→創新|novice:新手"],
    ["scend", "scend＝爬", "ascend:a- 向上＋爬→上升|descend:de- 往下＋爬→下降|descent:往下→下降；血統|descendant:往下傳的人→後代"],
    ["simil", "simil／sembl＝像；一起", "similar:相像的|resemble:re- 再＋像→像|assemble:as- 向＋一起→集合；組裝|assembly:集合起來的→集會|simulate:做得像→模擬"],
    ["spon", "spond／spons＝承諾", "respond:re- 回＋承諾→回應|correspond:cor- 一起＋回應→通信；符合|responsible:能回應的→負責的|sponsor:承諾的人→贊助者|spontaneous:自己願意的→自發的"],
    ["vac", "vac／van＝空", "vacant:空的→沒人用的|vacancy:空的位子→空缺|vacuum:空的→真空|evacuate:e- 出＋空→撤離|vanish:變空→消失|vacation:空的時間→假期"],
    ["migr", "migr＝遷移", "immigrant:im- 進＋遷→（移入的）移民|emigrate:e- 出＋遷→移居國外|migrate:遷移|immigrate:im- 進＋遷→移入"],
    ["vict", "vict／vinc＝贏", "convict:con- 全部＋贏→定罪|convince:con- 完全＋贏→說服|victim:受害者（拼法像 victory）|victory:贏→勝利"],
    ["grad", "grad＝一步一步", "gradual:一步一步的→逐漸的|graduate:走完一級→畢業|upgrade:往上一級→升級"],
    ["tact", "tact／tang＝碰", "contact:con- 一起＋碰→接觸|intact:in- 沒＋碰→完整無缺的|tactic:tact 碰（實際長得像，意思無關）→戰術"],
    ["cogn", "cogn／gnos＝知道", "recognize:re- 再＋知道→認出|cognitive:知道的→認知的|diagnose:dia 穿過＋知道→診斷"],
    ["path", "path＝感受", "sympathy:sym- 一起＋感受→同情|pathetic:引人難過的→可憐的"]
  ];
  var X = [
    ["-consider", "consider 開頭", "considerable:-able→相當大的|considerate:-ate→體貼的|consideration:-ation→考慮"],
    ["-econom", "econom 開頭", "economic:-ic→經濟（上）的|economical:-ical→節省的|economics:-ics→經濟學|economy:-y→經濟"],
    ["-histor", "histor 開頭", "historic:-ic→有歷史意義的|historical:-ical→跟歷史有關的"],
    ["-sens", "sens 開頭", "sensitive:-itive→敏感的|sensible:-ible→明智的"],
    ["-respect", "respect 開頭", "respectable:-able→值得尊敬的|respectful:-ful→恭敬的|respective:-ive→各自的"],
    ["-imagin", "imagin 開頭", "imaginary:-ary→虛構的|imaginative:-ative→有想像力的|imagination:-ation→想像力"],
    ["-industr", "industr 開頭", "industrial:-ial→工業的|industrious:-ious→勤勞的"],
    ["-success", "success 開頭", "successful:-ful→成功的|successive:-ive→連續的|successor:-or→繼任者"],
    ["-liter", "liter 開頭", "literal:-al→字面上的|literary:-ary→文學的|literate:-ate→識字的|literacy:-acy→識字能力|literature:-ature→文學"],
    ["-compet", "compet 開頭", "competitive:-itive→競爭激烈的|competent:-ent→能勝任的|competition:-ition→競爭|competence:-ence→能力"],
    ["-toler", "toler 開頭", "tolerable:-able→可以忍受的|tolerant:-ant→寬容的|tolerance:-ance→寬容"],
    ["-grac", "grac 開頭", "graceful:-ful→優雅的|gracious:-ious→親切有禮的"],
    ["-memor", "memor 開頭", "memorable:-able→難忘的|memorial:-ial→紀念碑|memorize:-ize→背下來"],
    ["-class", "class 開頭", "classic:-ic→經典的|classical:-ical→古典的|classify:-ify→分類"],
    ["-electr", "electr 開頭", "electric:-ic→用電的|electrical:-ical→跟電有關的|electronic:-onic→電子的|electricity:-icity→電力"],
    ["-confid", "confid 開頭", "confident:-ent→有信心的|confidential:-ential→機密的|confidence:-ence→信心"],
    ["-benefi", "benefi 開頭", "beneficial:-cial→有益的|benefit:好處"],
    ["-depend", "depend 開頭", "dependent:-ent→依賴的|independent:in- 不＋依賴→獨立的"],
    ["-effect", "effect／effic 開頭", "effective:-ive→有效果的|efficient:-ient→有效率的|efficiency:-iency→效率"],
    ["-popul", "popul 開頭", "popularity:-arity→受歡迎|population:-ation→人口|popular:-ar→受歡迎的"],
    ["-person", "person 開頭", "personal:-al→個人的|personnel:-nel→全體人員|personality:-ality→個性"],
    ["-moral", "moral／mortal", "moral:道德的|mortal:mort 死→會死的|morale:-e→士氣"],
    ["-altern", "altern 開頭", "alternate:-ate→交替的|alternative:-ative→替代方案"],
    ["-object", "object／subject", "objective:ob-→客觀的；目標|subjective:sub-→主觀的"],
    ["-access", "access 開頭", "accessible:-ible→容易到達的|accessory:-ory→配件|access:接近；使用權"],
    ["-indic", "in-／ex- 一對", "implicit:im- 往內→含蓄的|explicit:ex- 往外→明確的"],
    ["-inter", "in-／ex- 一對", "interior:in-→內部的|exterior:ex-→外部的|inferior:infer-→較差的|superior:super-→較好的"]
  ];
  var F = [
    ["+cont", "cont 開頭", "content:內容；滿足的|context:上下文|contest:比賽|contact:接觸|contrast:對比|contract:合約"],
    ["+prin", "princip", "principal:-pal→校長；主要的|principle:-ple→原則"],
    ["+sta", "st 開頭", "state:狀態|status:地位|statue:雕像|stature:身高；名望"],
    ["+dess", "dess／des", "desert:一個 s→沙漠；拋棄|dessert:兩個 s→甜點|deserve:應得"],
    ["+ethic", "eth／eth", "ethic:道德標準|ethnic:種族的"],
    ["+exten", "ex- 開頭", "expand:擴大（範圍、體積）|extend:延長；伸出|extent:程度"],
    ["+adapt", "ad- 開頭", "adapt:apt 適合→適應|adopt:opt 選→採用；收養|adept:熟練的"],
    ["+compli", "compl 開頭", "complement:e→補充；相配|compliment:i→稱讚|complete:完成"],
    ["+assur", "sure 家族", "assure:向人保證|ensure:確保（事情）|insure:投保"],
    ["+emerg", "emerg 開頭", "emerge:出現|emergency:緊急情況"],
    ["+device", "dev 開頭", "device:名詞：裝置|devise:動詞：想出|devote:奉獻"],
    ["+vari", "vari 開頭", "various:各式各樣的|variable:會變的|variety:多樣性|variation:變化"],
    ["+inten", "inten 開頭", "intense:強烈的|intensive:密集的|intent:意圖|intentional:故意的"],
    ["+host", "hos 開頭", "hostile:有敵意的|hostage:人質|hospitality:好客"],
    ["+simul", "stim／simul", "stimulate:刺激|simulate:模擬|simultaneous:同時的"]
  ];
  var G = [];
  function add(list, kind) {
    list.forEach(function (g) {
      G.push({ id: g[0], kind: kind, name: g[1], words: g[2].split("|").map(function (x) { var i = x.indexOf(":"); return [x.slice(0, i), x.slice(i + 1)]; }) });
    });
  }
  add(R, "r"); add(X, "x"); add(F, "f");
  if (typeof module !== "undefined" && module.exports) module.exports = G;
  else root.VX_GROUPS = G;
})(this);
