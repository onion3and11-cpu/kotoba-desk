# Kotoba 校對台

把日文、英文、韓文歌詞對到歌曲正確的時間，配上中文，再匯出字幕。

**直接使用：https://onion3and11-cpu.github.io/kotoba-desk/**（電腦版 Chrome 或 Edge）

## 怎麼用

1. 按「開啟」，貼上 YouTube 連結，或選電腦裡的影音檔。
2. YouTube 影片按「錄這支影片的聲音」。跳出視窗時選「這個分頁」，並打開「同時分享分頁音訊」，它會從頭播一次。
3. 找歌詞：
   - 網頁會從影片標題拆出歌名和原唱，搜尋同步歌詞庫。
   - 要現成中文翻譯，按「在巴哈找」。打開文章後全選、複製，貼回來，會自動挑出歌詞，略過羅馬拼音和選單。
   - 到處都沒有歌詞，用「開始聽寫」產生草稿，再核對文字。
4. 按「自動對時間」。第一次會下載約 140 MB 的聲音模型和字典。
5. 對不準時，播到那句按「現在唱到這句」（或按 A），前後沒確認過的句子會跟著調整。
6. 按「匯出」，可存成 SRT、VTT、LRC。

漢字唱成別的讀音時，在後面加括號寫讀音，例如 `宇宙(そら)`。

## 隱私

聲音、錄音和字幕都只在你的瀏覽器裡處理，不會上傳。
會連線到外部的只有：YouTube（播放影片）、LRCLIB（用歌名搜尋歌詞）、Hugging Face 和 jsDelivr（下載模型與字典）、Google Fonts。

## 檔案

| 檔案 | 內容 |
|---|---|
| `core.js` | 字幕讀寫、歌詞清理、標題拆解、時間調整（純函式） |
| `align.js` | 讀音轉音素、整首歌詞與聲音配對（純函式） |
| `engine.js` | 模型下載與快取、背景運算、聽寫 |
| `app.js`、`index.html` | 畫面 |

測試：`node --test *.test.cjs`

更新程式後，把 `index.html` 裡 `?v=` 後面的版本號改掉，使用者才會拿到新版。

## 用到的模型與服務

- 音素模型：[charsiu-js-models](https://huggingface.co/mnaoizyyy/charsiu-js-models)（MIT）
- 聽寫：OpenAI Whisper，由 [onnx-community](https://huggingface.co/onnx-community) 轉換
- 日文斷詞：kuromoji.js；英文讀音：cmu-pronouncing-dictionary
- 歌詞庫：[LRCLIB](https://lrclib.net)

歌詞和翻譯的權利屬於原作者。公開使用時請註明譯者並取得同意。
