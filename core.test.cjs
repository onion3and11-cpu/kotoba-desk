const test=require('node:test'),a=require('node:assert/strict'),C=require('./core.js');
const S='1\r\n00:00:01,000 --> 00:00:03,500\r\n窓の外\r\n窗外\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\n永遠\r\n';
test('SRT 雙語與 CRLF',()=>{const c=C.parse(S);a.equal(c.length,2);a.deepEqual([c[0].s,c[0].e,c[0].src,c[0].zh],[1,3.5,'窓の外','窗外']);a.deepEqual([c[1].src,c[1].zh],['永遠',''])});
test('中文在上、原文在下也分得出來',()=>{const c=C.parse('1\n00:00:01,000 --> 00:00:02,000\n窗外\n窓の外\n');a.equal(c[0].src,'窓の外');a.equal(c[0].zh,'窗外')});
test('英文＋中文',()=>{const c=C.parse('WEBVTT\n\n00:01.000 --> 00:02.000\nStay with me\n留在我身邊\n');a.deepEqual([c[0].s,c[0].src,c[0].zh],[1,'Stay with me','留在我身邊'])});
test('韓文＋中文',()=>{const c=C.parse('가지 마\n不要走\n기다려\n等等我');a.equal(c.length,2);a.equal(c[1].zh,'等等我')});
test('純中文 SRT 放進中文欄',()=>{const c=C.parse('1\n00:00:01,000 --> 00:00:02,000\n今天天氣很好\n\n2\n00:00:03,000 --> 00:00:04,000\n我們走吧\n');a.equal(c[0].zh,'今天天氣很好');a.equal(c[0].src,'')});
test('SRT 塊間缺空行',()=>{const c=C.parse('1\n00:00:01,000 --> 00:00:02,000\nあ\n2\n00:00:03,000 --> 00:00:04,000\nい\n');a.equal(c.length,2);a.equal(c[0].src,'あ')});
test('LRC：雙語同時間、空行當句尾、多時間標籤',()=>{const c=C.parse('[ti:x]\n[00:01.00]あさ\n[00:01.00]早晨\n[00:03.50]\n[00:05.00][00:09.00]よる\n');a.equal(c.length,3);a.deepEqual([c[0].e,c[0].zh],[3.5,'早晨']);a.equal(c[2].s,9)});
test('純文字沒有時間',()=>{const c=C.parse('あさ\n早晨\nよる\n夜晚');a.equal(c.length,2);a.equal(c[0].s,null)});
test('只有日文歌詞不會被誤配',()=>{a.equal(C.parse('あさが来る\n夜明け前\nよるが来る\nさよなら\nまたね').length,5)});
test('匯出再匯入不變',()=>{for(const t of['srt','vtt','lrc']){const c=C.parse(C.exportAs(C.parse(S),t,'both'));a.equal(c.length,2,t);a.equal(c[0].s,1,t);a.equal(c[0].zh,'窗外',t);a.equal(c[0].e,t==='lrc'?4:3.5,t)}});
test('時間進位',()=>{a.equal(C.fmt(59.9996,','),'00:01:00,000');a.equal(C.fmt(3661.5),'01:01:01.500')});
test('平移只動之後的句子且不小於 0',()=>{let c=[C.cue(1,2,'a'),C.cue(3,4,'b'),C.cue(null,null,'x'),C.cue(5,6,'c')];let d=C.shift(c,1,.5,'after');a.deepEqual(d.map(x=>x.s),[1,3.5,null,5.5]);a.equal(C.shift(c,0,-9,'all')[0].s,0);a.equal(C.shift(c,0,-9,'all')[1].s,2)});
test('估算補時間：不越界、有標記；空間不夠就不硬塞',()=>{let c=[C.cue(1,2,'a'),C.cue(null,null,'ながいながい'),C.cue(null,null,'みじか'),C.cue(8,9,'b')];const r=C.fillGaps(c,20);a.equal(r.filled,2);a.ok(r.cues[1].s>=2&&r.cues[1].e<=r.cues[2].s&&r.cues[2].e<=8);a.ok(r.cues[1].est);const q=C.fillGaps([C.cue(1,2,'a'),C.cue(null,null,'b'),C.cue(2.3,3,'c')],9);a.equal(q.filled,0);a.equal(q.skipped,1);a.equal(q.cues[1].s,null)});
test('找聲音起點',()=>{const e=new Float32Array(1000);for(let i=500;i<700;i++)e[i]=.6;a.ok(Math.abs(C.onset(e,100,4.6)-5)<.03);a.equal(C.onset(new Float32Array(1000),100,5),null)});
test('問題檢查',()=>{const c=[C.cue(1,3,'a','甲'),C.cue(2.5,2.8,'b',''),C.cue(null,null,'c','丙'),C.cue(1.5,4,'d','丁')];a.deepEqual(C.issues(c,0),[]);a.deepEqual(C.issues(c,1),['overlap','short','nozh']);a.deepEqual(C.issues(c,2),['lost']);a.deepEqual(C.issues(c,3),['order'])});
test('拆句再合併',()=>{const c=C.cue(0,4,'走れ 走れ','跑吧 跑吧');const [x,y]=C.split(c,2);a.deepEqual([x.src,y.src,x.zh,y.zh,x.e,y.s],['走れ','走れ','跑吧','跑吧',2,2]);const m=C.merge(x,y);a.deepEqual([m.src,m.s,m.e],['走れ 走れ',0,4])});

test('網路歌詞：作詞作曲、段落標籤、網址、羅馬拼音不會變成字幕',()=>{const c=C.parse('歌名：夜の駅\n作詞：某人\n作曲・編曲: X\nLyrics by Someone\n[Chorus]\n夜明けの駅で\nyoake no eki de\n在天亮的車站\n白い息だけ\nshiroi iki dake\n只有白色氣息\n(間奏)\n※くりかえし\nhttps://example.com\nStay with me\n留在我身邊');a.deepEqual(c.map(x=>[x.src,x.zh]),[['夜明けの駅で','在天亮的車站'],['白い息だけ','只有白色氣息'],['Stay with me','留在我身邊']])});
test('羅馬拼音放在中文後面也能去掉；英文歌詞不會被當成羅馬拼音',()=>{const c=C.parse('夜明けの駅で\n在天亮的車站\nyoake no eki de\n白い息だけ\n只有白色氣息\nshiroi iki dake');a.equal(c.length,2);for(const t of['Stay with me tonight','I love you forever','We are the one'])a.equal(C.isRomaji(t),false,t)});
test('整段日文接整段中文',()=>{const c=C.parse('夜明けの駅で\n白い息だけ\n言えなかった\n走れ走れ\n\n在天亮的車站\n只有白色氣息\n沒能說出口\n跑吧跑吧');a.equal(c.length,4);a.equal(c[3].zh,'跑吧跑吧')});
test('歌詞裡正常的字不會被誤刪',()=>{const L=['歌を歌おう','曲がり角で','詞を書く','翻訳できない','chorus of the birds','間奏曲が流れる','Musicが鳴る'];a.deepEqual(C.tidyLines(L),L)});
test('釘住：兩邊有確認過的就按比例伸縮',()=>{let q=[C.cue(0,1,'a','',{ok:true}),C.cue(10,11,'b'),C.cue(20,21,'c'),C.cue(30,31,'d'),C.cue(40,41,'e','',{ok:true})];const r=C.pin(q,2,24);a.deepEqual(r.map(x=>x.s),[0,12,24,32,40]);a.ok(r[2].ok);a.equal(r[4].s,40)});
test('釘住：都沒確認過就整份平移；不會出現負時間',()=>{let q=[C.cue(1,2,'a'),C.cue(10,11,'b'),C.cue(20,21,'c')];a.deepEqual(C.pin(q,1,14).map(x=>x.s),[5,14,24]);const z=C.pin(q,1,3);a.equal(z[0].s,null);a.equal(z[2].s,13)});
test('釘住兩句就能修正速度不同的版本',()=>{let q=[0,10,20,30].map((s,i)=>C.cue(s,s+2,'x'+i));q=C.pin(q,0,5);a.deepEqual(q.map(x=>x.s),[5,15,25,35]);q=C.pin(q,3,38);a.deepEqual(q.map(x=>x.s),[5,16,27,38])});
test('套用自動對時：重複段落多一份、沒唱的留著',()=>{const q=['a','b','c'].map(x=>C.cue(null,null,x,x+'中'));const r=C.applyAlign(q,[0,1,2],{rows:[{i:0,s:1,e:2,how:'sure'},{i:2,s:3,e:4,how:'soft'},{i:0,s:5,e:6,how:'sure'}],absent:[1]});a.deepEqual(r.map(x=>x.src),['a','b','c','a']);a.equal(r[1].absent,true);a.notEqual(r[0].id,r[3].id);a.equal(r[3].zh,'a中');a.deepEqual(C.issues(r,1),['absent']);a.deepEqual(C.issues(r,2),['soft'])});
test('依時間排序，沒時間的跟著前一句',()=>{const q=[C.cue(5,6,'b'),C.cue(null,null,'b2'),C.cue(1,2,'a')];a.deepEqual(C.sortCues(q).map(x=>x.src),['a','b','b2'])});

test('整頁複製：選單、留言、相關文章不會混進歌詞',()=>{const ly=[];for(let i=0;i<14;i++)ly.push(`夜の駅で${i}ばんめ`,'yoru no eki de','在夜晚的車站');const menu=['註冊','登入','首頁','新聞','酒館','哈啦區','動畫','商城','創作大廳','文學','攝影','美術'],tail=['喜歡','收藏','分享','檢舉','留言 3','路人甲','感謝翻譯','2 樓','推推','更多創作','［翻譯］「アイ」/ 叶','Kuro','2','112','【歌詞】ほしのうた','Tracy','0','104','版權所有'];const c=C.parse([...menu,'★','作詞：某人','翻譯：某某',...ly,...tail].join('\n'));a.equal(c.length,14);a.ok(c.every(x=>x.src&&x.zh==='在夜晚的車站'))});

test('標題拆解：翻唱影片找得到原曲名和原唱',()=>{const p=C.parseTitle('ブラッディ・グルービー / ラプラス・ダークネス×天音かなた cover-ChroNoiR[叶&葛葉]【歌ってみた】','Laplus ch. ラプラス・ダークネス - holoX -');a.equal(p.songs[0],'ブラッディ・グルービー');a.equal(p.original,'ChroNoiR');a.ok(p.singers.includes('天音かなた'));
a.equal(C.parseTitle('-ERROR/常闇トワ(cover)').songs[0],'-ERROR');a.equal(C.parseTitle('【歌ってみた】アスノヨゾラ哨戒班 / Covered by 星街すいせい').songs[0],'アスノヨゾラ哨戒班');a.equal(C.parseTitle('ヨルシカ - ただ君に晴れ (MUSIC VIDEO)').songs[1],'ただ君に晴れ');a.equal(C.parseTitle('YOASOBI「アイドル」 Official Music Video').songs[0],'アイドル')});
test('同一首歌的片假名和英文寫法認得出來',()=>{a.ok(C.sameSong('ブラッディ・グルービー','BLOODY GROOVY'));a.ok(C.sameSong('パンダヒーロー','Panda Hero'));a.equal(C.sameSong('ブラッディ・グルービー','Chaotic Liver'),0);a.equal(C.sameSong('夜','朝'),0);a.equal(C.sameSong('ERROR','Error'),3)});
test('YouTube 網址各種寫法',()=>{for(const u of['https://youtu.be/NTC5kWgW1sQ?si=x','youtube.com/watch?app=desktop&v=NTC5kWgW1sQ','https://www.youtube.com/live/NTC5kWgW1sQ','NTC5kWgW1sQ'])a.equal(C.videoId(u),'NTC5kWgW1sQ');a.equal(C.videoId('https://example.com'),null)});
test('錄音對回影片時間：扣掉廣告和緩衝',()=>{const s=[];for(let r=0;r<30;r+=.25){const v=r<5?0:r<15?r-5+.03*Math.sin(r*9):r<17?10:r-7;s.push({r,v,on:!(r<5||(r>=15&&r<17))})}const q=C.stitch(s);a.equal(q.length,2);a.ok(Math.abs(q[0].shift+5)<.1);a.ok(Math.abs(q[1].shift+7)<.1)});
test('聽寫：只切有人聲的地方，太長會切開',()=>{const v=new Float32Array(50*90);for(let k=0;k<v.length;k++){const t=k/50;if((t>5&&t<15)||(t>30&&t<80))v[k]=Math.abs(t-52)<.2?.021:.1}const s=C.voiceSpans({v,step:.02});a.ok(Math.abs(s[0][0]-4.7)<.05);a.ok(s.every(([x,y])=>y-x<=27.1));a.ok(s.some(([x,y])=>Math.abs(y-52)<.3))});
test('聽寫：去掉模型亂編的句子和鬼打牆',()=>{const r=C.tidyDictation([{text:'♪',s:0,e:1},{text:'ご視聴ありがとうございました',s:1,e:3},{text:'夜明けの駅で 君を待ってる 白い息だけ',s:3,e:9},{text:'ああああああああああああ',s:9,e:12}]);a.deepEqual(r.slice(0,2).map(x=>x.text),['夜明けの駅で 君を待ってる','白い息だけ']);a.ok(r.at(-1).text.length<8);a.ok(r[1].s>6&&r[1].e<=9)});

test('中文行裡有「・」或英文也算中文；雙子音羅馬拼音會去掉',()=>{const c=C.parse('PV：某某\n去って回って　ハートビッグで\nsatte mawatte     ha-to biggu de\n以Heart Big　離去轉動\nブラッディ・グルービー　空いた両手で\nburaddi guru-bi-     aita ryoute de\n用空空如也的雙手　Bloody・Groovy\n困難もいずれ忘れられるはず\nkonnan mo i zu re wasure ra re ru ha zu\n本來總有一天也能忘卻困難');a.equal(c.length,3);a.ok(c.every(x=>x.zh));a.equal(c[1].zh,'用空空如也的雙手 Bloody・Groovy')});

test('網頁的不斷行空格、夾一個「の」的中文後記',()=>{const c=C.parse('去って回って　ハートビッグで\nsatte mawatte\u00a0\u00a0\u00a0 ha-to biggu de\n離去轉動\n困難もいずれ忘れられるはず\nkonnan mo i zu re\u00a0wasure\n本來總有一天也能忘卻困難\n日文沒有很好，中文也沒有很好，如果有任何翻譯上の問題請告訴我');a.equal(c[0].zh,'離去轉動');a.equal(c[1].zh,'本來總有一天也能忘卻困難');a.ok(c.every(x=>!/satte|konnan/.test(x.src)))});
test('譯者後記不會變成字幕',()=>{const b=[];for(let i=0;i<5;i++)b.push(`夜の駅で${i}ばんめ`,'在夜晚的車站');a.equal(C.parse([...b,'日文沒有很好，中文也沒有很好，還請多多包涵','有任何翻譯上的問題請告知'].join('\n')).length,5);a.equal(C.parse([...b,'永遠','永遠'].join('\n')).length,6)});
