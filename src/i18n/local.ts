import type { AppLanguage } from './types';

type Entry = { 'zh-TW': string; en: string; pt: string };

const DICT = {
  /* ── 首頁 ─────────────────────────────────────────────────── */
  homeSubtitle: {
    'zh-TW': '把包裝上的營養標示貼進來，我幫您看能不能買。',
    en: 'Paste the nutrition label and I will tell you whether it is a good buy.',
    pt: 'Cole a tabela nutricional e direi se este produto é uma boa escolha.',
  },
  homeScanCta: { 'zh-TW': '拍攝標籤', en: 'Photograph label', pt: 'Fotografar rótulo' },
  homeScanHint: {
    'zh-TW': '對準包裝營養標示拍一張，立即幫您把關',
    en: 'Snap the nutrition label for an instant verdict',
    pt: 'Fotografe a tabela nutricional para obter o veredicto imediato',
  },

  /* ── 引導頁第 1 步：介紹與功能清單 ─────────────────────────── */
  introTitle: {
    'zh-TW': '貼上包裝背後的標籤，馬上知道能不能買',
    en: 'Paste the label from the pack — know at once if you can buy it',
    pt: 'Leia o rótulo da embalagem — saiba logo se pode comprar',
  },
  introBody: {
    'zh-TW': '把包裝背後的「營養標示」文字貼進來或打進來就好，不用整理。',
    en: 'Copy or type the "Nutrition Facts" text from the back of the pack — no need to tidy it up.',
    pt: 'Fotografe ou escreva a "Informação Nutricional" do verso da embalagem.',
  },
  featListTitle: { 'zh-TW': '這個 App 有什麼', en: 'What this app does', pt: 'O que esta aplicação faz' },
  feat1Title: { 'zh-TW': '看結論', en: 'Get a verdict', pt: 'Ver o veredicto' },
  feat1Body: {
    'zh-TW': '紅黃綠，一眼看懂能不能買',
    en: 'Red, yellow, green at a glance',
    pt: 'Verde, amarelo ou vermelho num instante',
  },
  feat2Title: { 'zh-TW': '白話說明', en: 'Plain-language explanation', pt: 'Explicação simples' },
  feat2Body: {
    'zh-TW': '用簡單的話解釋為什麼，看不懂的名詞會換成白話',
    en: 'Why it is fine, or why not — jargon explained in plain words',
    pt: 'Explica o porquê em palavras simples, sem termos difíceis',
  },
  feat3Title: { 'zh-TW': '飲食紀錄', en: 'History', pt: 'Histórico alimentar' },
  feat3Body: {
    'zh-TW': '每次結果自動存下來，看得到自己的變化',
    en: 'Every result is saved so you can see the pattern',
    pt: 'Cada análise fica guardada para acompanhar a sua evolução',
  },
  feat4Title: { 'zh-TW': '健康設定', en: 'Health settings', pt: 'Definições de saúde' },
  feat4Body: {
    'zh-TW': '選身分、勾慢性病，結論更貼近您',
    en: 'Pick your profile and conditions for a sharper verdict',
    pt: 'Escolha perfil e condições para uma análise personalizada',
  },
  feat5Title: { 'zh-TW': '食育學堂', en: 'Food education', pt: 'Educação alimentar' },
  feat5Body: {
    'zh-TW': '用圖卡與小測驗學看營養標示，離線也能用',
    en: 'Learn to read labels with cards & quizzes, even offline',
    pt: 'Aprenda a ler rótulos com cartões e questionários, mesmo offline',
  },
  feat6Title: { 'zh-TW': '健康問答', en: 'Health Q&A', pt: 'Perguntas de Saúde' },
  feat6Body: {
    'zh-TW': '有飲食與慢性病疑問直接問，給您白話解答',
    en: 'Ask food & health questions for plain-language answers',
    pt: 'Coloque dúvidas sobre alimentação e saúde em linguagem simples',
  },

  /* ── 掃描：內建相機 OCR 與文字輸入 ─────────────────────────── */
  scanPhotoTitle: {
    'zh-TW': '拍攝包裝營養標示',
    en: 'Photograph nutrition label',
    pt: 'Fotografar rótulo nutricional',
  },
  scanPhotoBody: {
    'zh-TW': '拍下包裝背面的「營養標示」，系統會自動辨識文字並進行分析。',
    en: 'Snap the "Nutrition Facts" panel and the app will read and analyse it automatically.',
    pt: 'Fotografe a "Informação Nutricional" no verso para leitura e análise automáticas.',
  },
  scanPhotoLocalOnlyHint: {
    'zh-TW': '「只在本機」模式不上傳圖片，請直接使用本機拍攝辨識或手動貼上（或至設定切換分析模式）。',
    en: '"Local only" mode never uploads photos. Capture with on-device OCR or paste text manually (or switch mode in Settings).',
    pt: 'O modo "Apenas no telemóvel" nunca envia fotografias. Use o OCR local ou cole o texto manualmente.',
  },
  scanPhotoLocalBadge: {
    'zh-TW': '本機離線辨識：圖片不上傳、斷網可用（需手機真機微信）',
    en: 'On-device offline OCR: photo never leaves your phone (real WeChat device required)',
    pt: 'OCR offline no telemóvel: a foto nunca sai do dispositivo (requer telemóvel real)',
  },
  scanPhotoCloudTextBadge: {
    'zh-TW': '本機辨識文字＋雲端 AI 判斷：手機不上傳照片（需手機真機微信）',
    en: 'On-device OCR + Cloud text AI: no photo uploaded (real WeChat device required)',
    pt: 'OCR no telemóvel + IA na nuvem: sem envio da fotografia (requer telemóvel real)',
  },
  scanPhotoCloudImageBadge: {
    'zh-TW': '雲端視覺 AI 辨識：會上傳壓縮照片，適合反光或曲面包裝',
    en: 'Cloud Vision AI: uploads a compressed photo, best for curved or glossy packs',
    pt: 'IA Visual na Nuvem: envia foto comprimida, ideal para embalagens curvas ou com reflexo',
  },
  scanRecognizing: {
    'zh-TW': '正在辨識包裝照片文字，請稍候…',
    en: 'Reading text from your photo…',
    pt: 'A ler o texto da fotografia, aguarde…',
  },
  scanRecognizingLocal: {
    'zh-TW': '正在手機本機辨識包裝文字（不上傳圖片）…',
    en: 'Reading label on this device (no photo upload)…',
    pt: 'A ler o rótulo no telemóvel (sem envio da foto)…',
  },
  scanCaptureBtn: { 'zh-TW': '拍攝標籤', en: 'Capture label', pt: 'Fotografar rótulo' },
  scanCapturing: { 'zh-TW': '正在拍攝並辨識…', en: 'Capturing & reading…', pt: 'A fotografar e ler…' },
  scanFlashOn: { 'zh-TW': '補光燈：開', en: 'Light: On', pt: 'Luz: Ligada' },
  scanFlashOff: { 'zh-TW': '補光燈：關', en: 'Light: Off', pt: 'Luz: Desligada' },
  scanCameraGuideHint: {
    'zh-TW': '將營養標示對準畫面中央後按下拍照',
    en: 'Center the Nutrition Facts and tap the shutter',
    pt: 'Centre a tabela nutricional e toque no obturador',
  },
  cameraAlbumBtn: { 'zh-TW': '相簿', en: 'Album', pt: 'Galeria' },
  cameraManualBtn: { 'zh-TW': '手動輸入', en: 'Manual', pt: 'Manual' },
  cameraBackBtn: { 'zh-TW': '返回', en: 'Back', pt: 'Voltar' },
  cameraAlbumAuthTitle: { 'zh-TW': '需要相簿權限', en: 'Photo permission needed', pt: 'Permissão da galeria necessária' },
  cameraAlbumAuthBody: {
    'zh-TW': '請到右上角「⋯」→「設定」開啟相簿權限，才能從本機選擇照片。',
    en: 'Open “⋯” → “Settings” at the top right and allow photo access to pick an image from your device.',
    pt: 'Aceda a “⋯” → “Definições” no canto superior direito e autorize o acesso às fotografias.',
  },
  scanCameraAuthDeniedTitle: { 'zh-TW': '尚未開啟相機權限', en: 'Camera access is off', pt: 'Acesso à câmara desactivado' },
  scanCameraAuthDeniedBody: {
    'zh-TW': '請點擊下方按鈕開啟相機權限，即可直接拍攝包裝上的營養標示。',
    en: 'Tap below to enable camera permission and photograph nutrition labels.',
    pt: 'Toque abaixo para activar a permissão da câmara e fotografar rótulos.',
  },
  scanCameraOpenSetting: { 'zh-TW': '前往開啟相機權限', en: 'Open camera settings', pt: 'Abrir definições da câmara' },
  scanCameraRetry: { 'zh-TW': '重新啟動相機', en: 'Restart camera', pt: 'Reiniciar câmara' },
  scanCameraUnsupported: {
    'zh-TW': '目前環境不支援內建相機預覽，請在微信手機端使用拍攝功能，或於下方手動貼上營養標示。',
    en: 'In-app camera preview is not supported here. Use WeChat on your phone to capture, or paste the label below.',
    pt: 'A pré-visualização da câmara não é suportada aqui. Use o WeChat no telemóvel ou cole o rótulo abaixo.',
  },
  scanCameraInitError: {
    'zh-TW': '相機暫時無法啟動，請稍候重試或改用下方手動輸入。',
    en: 'Camera could not start. Please retry or enter the label below.',
    pt: 'Não foi possível iniciar a câmara. Tente novamente ou introduza o texto manualmente.',
  },
  ocrPendingTitle: {
    'zh-TW': '照片辨識還在開發中',
    en: 'Photo reading is still in progress',
    pt: 'Leitura de fotografias em desenvolvimento',
  },
  ocrPendingBody: {
    'zh-TW': '這個版本還不能直接看照片。您可以先把包裝上的「營養標示」數字打進來，或用下面的示範標籤試試看。',
    en: 'This version cannot read photos yet. Type the numbers from the nutrition label, or try a demo label below.',
    pt: 'Escreva os números da tabela nutricional ou experimente um rótulo de exemplo abaixo.',
  },
  manualTitle: { 'zh-TW': '貼上或輸入營養標示', en: 'Paste or type the nutrition label', pt: 'Colar ou escrever a tabela nutricional' },
  manualHint: {
    'zh-TW': '把包裝背面的文字照抄進來就好，不用整理。鈉、糖、熱量有寫到的會自動抓。',
    en: 'Copy the text from the back of the pack. Sodium, sugar and calories are picked up automatically.',
    pt: 'Copie o texto do verso da embalagem. Sódio, açúcar e calorias são detectados automaticamente.',
  },
  manualPlaceholder: {
    'zh-TW': '例如：\n營養標示\n每一份量 30 g\n熱量 135 kcal\n鈉 620 mg\n糖 8.5 g\n碳水化合物 18 g',
    en: 'e.g.\nNutrition facts\nServing size 30 g\nCalories 135 kcal\nSodium 620 mg\nSugar 8.5 g\nCarbohydrate 18 g',
    pt: 'ex.:\nInformação Nutricional\nPor porção 30 g\nEnergia 135 kcal\nSódio 620 mg\nAçúcares 8.5 g\nHidratos de carbono 18 g',
  },
  manualEmpty: { 'zh-TW': '請先輸入或貼上標示文字', en: 'Please enter or paste the label text first', pt: 'Escreva ou cole primeiro o texto do rótulo' },
  manualSubmit: { 'zh-TW': '開始分析標籤', en: 'Analyze label', pt: 'Analisar rótulo' },
  demoTitle: { 'zh-TW': '沒有食品？用示範標籤', en: 'No product? Try a demo label', pt: 'Sem produto? Experimente um exemplo' },
  demoRamen: { 'zh-TW': '🍜 高鈉泡麵', en: '🍜 High-sodium instant noodles', pt: '🍜 Massa instantânea (alto sódio)' },
  demoRamenTag: { 'zh-TW': '高鈉警示', en: 'High sodium', pt: 'Alto teor de sódio' },
  demoOat: { 'zh-TW': '🥣 純燕麥片', en: '🥣 Plain oats', pt: '🥣 Aveia simples' },
  demoOatTag: { 'zh-TW': '安全適合', en: 'Safe choice', pt: 'Escolha segura' },

  /* ── 分析模式 ──────────────────────────────────────────────── */
  modeImageLabel: { 'zh-TW': '上傳原圖給 AI', en: 'Upload photo to AI', pt: 'Enviar foto para a IA' },
  modeImageNote: {
    'zh-TW': '拍下包裝照片後，直接交由雲端視覺 AI 辨識營養標示並分析。',
    en: 'Sends your label photo to cloud vision AI to read and analyse directly.',
    pt: 'Envia a fotografia do rótulo para a IA na nuvem ler e analisar directamente.',
  },
  modeTextOnly: { 'zh-TW': '只上傳文字給 AI', en: 'Upload text only to AI', pt: 'Enviar só texto para a IA' },
  modeTextOnlyNote: {
    'zh-TW': '把標示的文字送給雲端 AI 判斷，判斷比較有彈性。手機不上傳照片。',
    en: 'Sends the label text to the cloud AI for a more flexible verdict. No photo leaves your phone.',
    pt: 'Envia apenas o texto do rótulo para a IA na nuvem. Nenhuma fotografia sai do telemóvel.',
  },
  modeLocalLabel: { 'zh-TW': '只在本機', en: 'On this device only', pt: 'Apenas no telemóvel' },
  modeLocalNote: {
    'zh-TW': '完全在這台手機上判斷，不上傳任何資料，斷網也能用。建議會比較簡短。',
    en: 'Judged entirely on this phone. Nothing is uploaded and it works offline, with shorter advice.',
    pt: 'Avaliado totalmente neste telemóvel. Nada é enviado e funciona offline, com conselhos mais curtos.',
  },
  modeUnavailable: {
    'zh-TW': '目前無法完成辨識或分析，請稍後重試，或改用手動輸入／切換「只在本機」模式。',
    en: 'Unable to complete recognition or analysis right now. Please retry, enter text manually, or switch to On-device mode.',
    pt: 'Não foi possível concluir a leitura ou análise. Tente novamente, escreva manualmente ou mude para o modo local.',
  },
  modeLocalOnlyNote: {
    'zh-TW': '完全在手機上判斷，不上傳任何資料。',
    en: 'Judged entirely on this phone. Nothing is uploaded.',
    pt: 'Avaliado totalmente no telemóvel. Nada é enviado.',
  },

  /* ── 朗讀 ─────────────────────────────────────────────────── */
  speechUnsupported: {
    'zh-TW': '這個版本還不能朗讀，之後會補上。',
    en: 'Reading aloud is not available in this version yet.',
    pt: 'A leitura em voz alta não está disponível aqui.',
  },

  /* ── 權限 ─────────────────────────────────────────────────── */
  needAuthTitle: { 'zh-TW': '需要相機權限', en: 'Camera permission needed', pt: 'Permissão da câmara necessária' },
  needAuthBody: {
    'zh-TW': '請開啟相機權限，才能直接拍攝包裝上的營養標示。',
    en: 'Allow camera access to photograph nutrition labels.',
    pt: 'Autorize o acesso à câmara para fotografar rótulos nutricionais.',
  },

  /* ── 分析過程 ─────────────────────────────────────────────── */
  analyzing: { 'zh-TW': '正在幫您看…', en: 'Checking for you…', pt: 'A analisar para si…' },
  analyzingCloud: {
    'zh-TW': '正在把標籤文字送去雲端分析，通常需要 5 到 10 秒。',
    en: 'Sending the label text to the cloud. Usually 5–10 seconds.',
    pt: 'A enviar o texto para análise na nuvem. Demora normalmente 5 a 10 segundos.',
  },

  /* ── 結果頁 ───────────────────────────────────────────────── */
  resultSavedOk: { 'zh-TW': '已存入飲食紀錄', en: 'Saved to your history', pt: 'Guardado no seu histórico' },
  resultRescan: { 'zh-TW': '再測一個標籤', en: 'Check another label', pt: 'Verificar outro rótulo' },
  resultEmptyDesc: {
    'zh-TW': '可能因系統回收記憶體或尚未進行把關，暫時沒有可顯示的分析結果。',
    en: 'No active analysis result is loaded right now (for example after the app was restarted in the background).',
    pt: 'Não existe nenhuma análise activa carregada neste momento.',
  },
  resultEmptyRecentTitle: { 'zh-TW': '最近一筆掃描紀錄', en: 'Most recent scan record', pt: 'Análise mais recente' },
  resultEmptyViewHistory: { 'zh-TW': '查看最近掃描紀錄', en: 'View recent scan history', pt: 'Ver histórico recente' },
  resultEmptyScanNow: { 'zh-TW': '重新掃描標籤', en: 'Scan a label now', pt: 'Analisar rótulo agora' },
  resultEmptyBackHome: { 'zh-TW': '返回首頁', en: 'Back to home', pt: 'Voltar ao início' },
  resultConcerns: { 'zh-TW': '營養留意項目', en: 'Nutrition concerns', pt: 'Pontos nutricionais de atenção' },

  /* ── 歷史 ─────────────────────────────────────────────────── */
  historyEmptyTitle: { 'zh-TW': '還沒有紀錄', en: 'No records yet', pt: 'Ainda sem registos' },
  historyEmptyBody: {
    'zh-TW': '去看一個標籤，結果會自動存到這裡。',
    en: 'Check a label and the result will be saved here automatically.',
    pt: 'Analise um rótulo e o resultado será guardado aqui automaticamente.',
  },
  historyClearBody: {
    'zh-TW': '這會刪掉所有掃描紀錄，但保留你的身分與病症設定。清除後無法復原。',
    en: 'This deletes all scan records but keeps your profile and condition settings. It cannot be undone.',
    pt: 'Isto apaga todos os registos de análise, mantendo o seu perfil e condições. Não pode ser desfeito.',
  },
  historyPlainLabel: { 'zh-TW': '💬 白話說明：', en: '💬 In plain words:', pt: '💬 Em palavras simples:' },

  /* ── 設定 ─────────────────────────────────────────────────── */
  settingsTitle: { 'zh-TW': '健康設定', en: 'Health settings', pt: 'Definições de saúde' },
  settingsConditions: { 'zh-TW': '慢性病與過敏原', en: 'Conditions & allergens', pt: 'Doenças e alergias' },
  settingsProfile: { 'zh-TW': '身分', en: 'Profile', pt: 'Perfil' },
  settingsMode: { 'zh-TW': '分析方式', en: 'Analysis mode', pt: 'Modo de análise' },
  settingsLanguage: { 'zh-TW': '語言', en: 'Language', pt: 'Idioma' },
  settingsClear: { 'zh-TW': '清除所有資料', en: 'Clear all data', pt: 'Limpar todos os dados' },
  settingsClearConfirm: {
    'zh-TW': '確定要清除所有紀錄與設定嗎？這個動作無法復原。',
    en: 'Clear all records and settings? This cannot be undone.',
    pt: 'Limpar todos os registos e definições? Esta acção é irreversível.',
  },
  saved: { 'zh-TW': '已儲存', en: 'Saved', pt: 'Guardado' },

  how1Title: { 'zh-TW': '第一步：輸入標示', en: 'Step 1: Enter the label', pt: 'Passo 1: Ler ou escrever o rótulo' },
  how1Body: {
    'zh-TW': '把包裝背面「營養標示」上的文字照抄進來就好，不用整理。鈉、糖、熱量有寫到的會自動抓。也可以直接用下面的示範標籤試試看。',
    en: 'Just copy the text from the "Nutrition Facts" panel on the back of the pack - no need to tidy it up. Sodium, sugar and calories are picked up automatically. You can also try one of the sample labels below.',
    pt: 'Fotografe ou copie a tabela nutricional do verso da embalagem. Sódio, açúcar e calorias são detectados automaticamente.',
  },
  how2Title: { 'zh-TW': '第二步：看顏色', en: 'Step 2: Read the colour', pt: 'Passo 2: Veja a cor' },
  how2Body: {
    'zh-TW': '綠色可以買。黃色少吃一點。紅色先放回去。按下去之後，我會用白話告訴您為什麼。',
    en: 'Green means it is fine to buy. Yellow means go easy on it. Red means put it back. Once you scan, I explain why in plain words.',
    pt: 'Verde: pode comprar. Amarelo: modere a porção. Vermelho: volte a pôr na prateleira. Explico sempre porquê em linguagem simples.',
  },
  how3Title: { 'zh-TW': '第三步：沒網路的時候', en: 'Step 3: When offline', pt: 'Passo 3: Sem internet' },
  how3Body: {
    'zh-TW': '收訊不好也不怕。選「只在本機」時，全部計算都在這台手機上完成，斷網也能用，只是講得比較簡單。',
    en: 'Bad signal is fine. With "On this device only", every calculation runs on this phone - it works offline, in simpler words.',
    pt: 'Mesmo com sinal fraco funciona. No modo "Apenas no telemóvel", tudo corre localmente sem internet.',
  },

  qaVoiceStart: {
    'zh-TW': '語音提問（粵語／國語／英文）',
    en: 'Voice Input (Cantonese / Mandarin / EN)',
    pt: 'Entrada por voz (Português / EN / ZH)',
  },
  qaVoiceRecording: {
    'zh-TW': '錄音中 {s} 秒，點此結束並提問',
    en: 'Recording {s}s — tap to finish & ask',
    pt: 'A gravar {s}s — toque para enviar',
  },
  qaVoiceTranscribing: { 'zh-TW': '正在辨識語音…', en: 'Transcribing voice…', pt: 'A transcrever voz…' },
  qaVoiceCancel: { 'zh-TW': '取消', en: 'Cancel', pt: 'Cancelar' },
  qaVoiceTooShort: {
    'zh-TW': '錄音時間太短，請至少說滿 1 秒再結束。',
    en: 'Recording too short. Please speak for at least 1 second.',
    pt: 'Gravação demasiado curta. Fale pelo menos 1 segundo.',
  },
  qaVoiceAuthTitle: { 'zh-TW': '需要麥克風權限', en: 'Microphone permission needed', pt: 'Permissão de microfone necessária' },
  qaVoiceAuthBody: {
    'zh-TW': '請到右上角「⋯」→「設定」開啟麥克風權限，才能使用語音提問。',
    en: 'Open “⋯” → “Settings” at the top right and allow microphone access for voice input.',
    pt: 'Aceda a “⋯” → “Definições” no canto superior direito e autorize o microfone.',
  },
  qaVoiceUnsupported: {
    'zh-TW': '目前環境不支援錄音，請於手機真機使用或直接打字提問。',
    en: 'Recording is unavailable here. Please use a real phone or type your question.',
    pt: 'A gravação não está disponível aqui. Use um telemóvel real ou escreva a pergunta.',
  },
  qaVoiceLocalHint: {
    'zh-TW': '「只在本機」模式不會上傳語音；請改用鍵盤語音輸入，或在設定切換為雲端模式。',
    en: 'On-device mode does not upload audio. Use keyboard dictation or switch to cloud mode in Settings.',
    pt: 'O modo local não envia áudio. Use o ditado do teclado ou mude para o modo na nuvem.',
  },
  qaEmptyQuestion: {
    'zh-TW': '請先輸入想詢問的飲食或健康問題，再點「問一問」。',
    en: 'Please type a food or health question before asking.',
    pt: 'Escreva primeiro uma pergunta sobre alimentação ou saúde.',
  },
  qaContextTitle: {
    'zh-TW': '附帶最近一次掃描的食品脈絡',
    en: 'Include recently scanned food context',
    pt: 'Incluir contexto do último alimento analisado',
  },
  qaContextOn: { 'zh-TW': '已附帶', en: 'Included', pt: 'Incluído' },
  qaContextOff: { 'zh-TW': '未附帶', en: 'Off', pt: 'Desligado' },
  qaContextHint: {
    'zh-TW': '開啟後可直接接著問「這包只吃一半可以嗎？」等問題',
    en: 'When on, you can ask follow-ups like "Is eating half of this okay?"',
    pt: 'Quando activo, pode perguntar logo "Posso comer apenas metade desta embalagem?"',
  },
  qaRateLimited: {
    'zh-TW': '提問次數過於頻繁，請稍候再試。',
    en: 'Too many requests. Please wait a moment and try again.',
    pt: 'Demasiados pedidos. Aguarde um momento e tente novamente.',
  },
  resultAskQaTitle: {
    'zh-TW': '對這項食品還有疑問？',
    en: 'Still have questions about this food?',
    pt: 'Ainda tem dúvidas sobre este alimento?',
  },
  resultAskQaSubtitle: {
    'zh-TW': '帶著這份分析結果去健康問答接著問（例如只吃一半行不行）',
    en: 'Ask follow-up questions in Health Q&A with this scan attached',
    pt: 'Faça perguntas de seguimento com este resultado anexado',
  },

  /* ── 安心常買清單（我的收藏） ──────────────────────────────── */
  menuFavorites: { 'zh-TW': '安心常買清單', en: 'Safe Grocery List', pt: 'Lista de Compras Seguras' },
  menuFavoritesHint: {
    'zh-TW': '綠燈常買收藏，超市離線直接複查',
    en: 'Saved green-light foods for shopping',
    pt: 'Alimentos verdes guardados para consultar offline',
  },
  favAddBtn: { 'zh-TW': '加入安心常買清單', en: 'Save to Grocery List', pt: 'Guardar na Lista Segura' },
  favAddedBtn: { 'zh-TW': '已加入安心常買', en: 'Saved to List', pt: 'Guardado na Lista' },
  favAddedToast: { 'zh-TW': '已加入安心常買清單', en: 'Added to Safe Grocery List', pt: 'Adicionado à Lista Segura' },
  favRemovedToast: { 'zh-TW': '已移出安心常買清單', en: 'Removed from Safe Grocery List', pt: 'Removido da Lista Segura' },
  favViewList: { 'zh-TW': '查看安心常買清單', en: 'Open Safe Grocery List', pt: 'Abrir Lista de Compras Seguras' },
  favPageTitle: { 'zh-TW': '安心常買清單', en: 'Safe Grocery List', pt: 'Lista de Compras Seguras' },
  favPageSubtitle: {
    'zh-TW': '超市採買不用重新拍照，點開即可確認成分與營養數值。',
    en: 'Saved green-light products ready for quick offline review while shopping.',
    pt: 'Produtos seguros guardados para consulta rápida offline no supermercado.',
  },
  favSearchPlaceholder: { 'zh-TW': '搜尋食品名稱或病症…', en: 'Search food name or condition…', pt: 'Pesquisar alimento ou condição…' },
  favEmptyTitle: { 'zh-TW': '尚未收藏安心食品', en: 'No saved foods yet', pt: 'Ainda sem alimentos guardados' },
  favEmptyBody: {
    'zh-TW': '掃描食品後，只要結果為「綠燈／適合食用」，就能一鍵加入安心常買清單。',
    en: 'Scan any product — when it gets a Green verdict, tap Save to keep it here for future shopping.',
    pt: 'Quando um alimento tiver veredicto Verde, toque em Guardar para o manter aqui.',
  },
  favEmptyCta: { 'zh-TW': '去看營養標籤', en: 'Check a Label', pt: 'Analisar um Rótulo' },
  favCheckedWith: { 'zh-TW': '當時把關病症', en: 'Checked for conditions', pt: 'Verificado para' },
  favConditionChangedHint: {
    'zh-TW': '您後來新增了把關病症，建議下次購買時重掃包裝複核一次。',
    en: 'You added new health conditions since saving this — consider rescanning next time.',
    pt: 'Adicionou novas condições desde que guardou este item — recomenda-se nova análise.',
  },
  favRemoveBtn: { 'zh-TW': '移出清單', en: 'Remove', pt: 'Remover' },
  favCopyBtn: { 'zh-TW': '複製清單給家人', en: 'Copy List', pt: 'Copiar Lista' },
  favCopiedToast: { 'zh-TW': '已複製安心常買清單', en: 'Grocery list copied', pt: 'Lista copiada' },
  favClearBtn: { 'zh-TW': '清空安心常買清單', en: 'Clear Saved List', pt: 'Limpar Lista' },
  favClearConfirm: {
    'zh-TW': '確定要清空所有安心常買收藏嗎？清除後無法復原。',
    en: 'Clear all saved safe foods? This cannot be undone.',
    pt: 'Limpar todos os alimentos guardados? Esta acção é irreversível.',
  },
  favHomeCount: { 'zh-TW': '{n} 項常買', en: '{n} saved', pt: '{n} guardados' },
  favSortRecent: { 'zh-TW': '最近收藏', en: 'Newest', pt: 'Mais recentes' },
  favSortName: { 'zh-TW': '依名稱', en: 'Name', pt: 'Nome' },
  favSortReview: { 'zh-TW': '待重掃優先', en: 'Needs Review', pt: 'Rever primeiro' },
  favCatAll: { 'zh-TW': '全部', en: 'All', pt: 'Todos' },
  favCatBeverage: { 'zh-TW': '飲品乳品', en: 'Drinks & Dairy', pt: 'Bebidas e Lacticínios' },
  favCatGrain: { 'zh-TW': '穀物麵食', en: 'Grains & Noodles', pt: 'Cereais e Massas' },
  favCatSnack: { 'zh-TW': '零食點心', en: 'Snacks', pt: 'Snacks' },
  favCatSeasoning: { 'zh-TW': '調味湯品', en: 'Sauces & Soup', pt: 'Molhos e Sopas' },
  favCatOther: { 'zh-TW': '其他食品', en: 'Other', pt: 'Outros' },
  favConditionGeneral: { 'zh-TW': '一般健康把關', en: 'General check', pt: 'Verificação geral' },
  favConditionMatchBadge: { 'zh-TW': '符合目前設定', en: 'Matches current settings', pt: 'Compatível' },
  favConditionReviewBadge: { 'zh-TW': '設定已變更・建議重掃', en: 'Settings changed · Rescan', pt: 'Rever análise' },
  favEmptyFilter: {
    'zh-TW': '找不到符合條件的收藏食品，可切換「全部」分類或清除關鍵字。',
    en: 'No matching saved foods. Try clearing the search or choosing All.',
    pt: 'Nenhum item corresponde à pesquisa. Limpe o filtro ou escolha Todos.',
  },

  /* ── 抽屜選單與共用元件 ────────────────────────────────────── */
  appBrandTitle: { 'zh-TW': '營養放大鏡', en: 'LabelBuddy AI', pt: 'LabelBuddy AI' },
  menuScanLabel: { 'zh-TW': '看營養標籤', en: 'Check Label', pt: 'Analisar Rótulo' },
  menuScanHint: { 'zh-TW': '拍照或貼上食品標籤', en: 'Scan or paste nutrition label', pt: 'Fotografar ou colar rótulo' },
  menuHealthLabel: { 'zh-TW': '藍牙健康監測', en: 'Health Monitor', pt: 'Monitor de Saúde' },
  menuHealthHint: {
    'zh-TW': '血壓計／血氧儀／體溫計連線',
    en: 'Blood pressure, oximeter & thermometer',
    pt: 'Tensão arterial, oxímetro e termómetro',
  },
  menuFitnessLabel: { 'zh-TW': '健身專區', en: 'Fitness Zone', pt: 'Zona Fitness' },
  menuFitnessHint: { 'zh-TW': '課表、訓練紀錄與熱量估算', en: 'Plan, workouts & macros', pt: 'Plano, treinos e calorias' },
  learnGotItDone: { 'zh-TW': '已了解 ✓', en: 'Got it ✓', pt: 'Entendido ✓' },
  learnGotIt: { 'zh-TW': '我知道了', en: 'Got it', pt: 'Entendi' },
  quizCorrect: { 'zh-TW': '答對了！', en: 'Correct!', pt: 'Correcto!' },
  quizWhy: { 'zh-TW': '小解析：', en: 'Here is why:', pt: 'Explicação:' },
  quizNotQuite: { 'zh-TW': '再留意一下：', en: 'Not quite — here is why:', pt: 'Quase — eis o porquê:' },
  quizQuestionProgress: { 'zh-TW': '第 {i} / {n} 題', en: 'Question {i} / {n}', pt: 'Pergunta {i} / {n}' },
  nutrientDailyPercent: { 'zh-TW': '達到 {p}%', en: '{p}% of daily target', pt: '{p}% da meta diária' },

  /* ── 首頁藍牙健康裝置 ──────────────────────────────────────── */
  homeBleTitle: { 'zh-TW': '藍牙健康裝置', en: 'Bluetooth Health Devices', pt: 'Dispositivos Bluetooth' },
  homeBleManage: { 'zh-TW': '前往連線', en: 'Manage', pt: 'Gerir' },
  homeBleConnected: { 'zh-TW': '已連線', en: 'Connected', pt: 'Ligado' },
  homeBlePairedOff: { 'zh-TW': '已配對·離線', en: 'Paired·Off', pt: 'Emparelhado' },
  homeBleOffline: { 'zh-TW': '未連線', en: 'Offline', pt: 'Desligado' },
  homeBleViewTrend: { 'zh-TW': '查看多日趨勢對照', en: 'View multi-day comparison', pt: 'Ver comparação diária' },
  deviceBp: { 'zh-TW': '血壓計', en: 'BP Monitor', pt: 'Tensiómetro' },
  deviceOximeter: { 'zh-TW': '血氧儀', en: 'Oximeter', pt: 'Oxímetro' },
  deviceThermometer: { 'zh-TW': '體溫計', en: 'Thermometer', pt: 'Termómetro' },

  /* ── 結果頁 ────────────────────────────────────────────────── */
  resultRiskRed: { 'zh-TW': '不建議購買', en: 'Avoid', pt: 'Evitar' },
  resultRiskYellow: { 'zh-TW': '請注意成分', en: 'Caution', pt: 'Atenção' },
  resultRiskGreen: { 'zh-TW': '適合食用', en: 'Safe', pt: 'Adequado' },
  resultBleAlertTitle: { 'zh-TW': '藍牙健康監測聯動提醒', en: 'Bluetooth Health Alert', pt: 'Alerta de Saúde Bluetooth' },

  /* ── 歷史與週報 ────────────────────────────────────────────── */
  historyShareTitle: {
    'zh-TW': '我在營養放大鏡的本週飲食與健康週報',
    en: 'Check out my weekly food & health report on LabelBuddy AI',
    pt: 'O meu relatório semanal de saúde alimentar no LabelBuddy AI',
  },
  historyReportCopied: { 'zh-TW': '已複製本週健康週報', en: 'Weekly report copied', pt: 'Relatório semanal copiado' },
  historyPtsUnit: { 'zh-TW': '分', en: 'pts', pt: 'pts' },
  historyCopyReportBtn: { 'zh-TW': '複製週報', en: 'Copy Report', pt: 'Copiar Relatório' },
  historyShareBtn: { 'zh-TW': '轉發給家人', en: 'Share', pt: 'Partilhar' },
  historyTrendTitle: { 'zh-TW': '7 日趨勢與週對週進步', en: 'Weekly Trend & Progress', pt: 'Tendência Semanal' },
  historyScoreLabel: { 'zh-TW': '評分變化', en: 'Score', pt: 'Pontuação' },
  historyScoreUnit: { 'zh-TW': ' 分', en: '', pt: ' pts' },
  historyRedLabel: { 'zh-TW': '紅燈變化', en: 'Red Light', pt: 'Vermelhos' },
  historyRedUnit: { 'zh-TW': ' 次', en: '', pt: '' },
  historyGreenPctLabel: { 'zh-TW': '綠燈佔比', en: 'Green %', pt: '% Verde' },
  historyDailyScoreTitle: { 'zh-TW': '近 7 天每日健康分數趨勢', en: 'Daily Score Trend (7 Days)', pt: 'Pontuação Diária (7 Dias)' },
  historyVitalsTitle: { 'zh-TW': '飲食與生理指標多日對照', en: '7-Day Diet & Vitals', pt: 'Dieta e Sinais Vitais' },
  historyMeasureLink: { 'zh-TW': '去量測', en: 'Measure', pt: 'Medir' },
  historyVitalsEmpty: {
    'zh-TW': '掃描食品或透過藍牙量測血壓／體溫後，這裡會依日期並排顯示對照趨勢。',
    en: 'Scan food or take Bluetooth BP/temperature readings to compare daily trends.',
    pt: 'Analise alimentos ou registe medições Bluetooth para comparar tendências diárias.',
  },
  historyNoScans: { 'zh-TW': '無掃描', en: 'No scans', pt: 'Sem análises' },
  historyNoVitals: { 'zh-TW': '未量測', en: 'No vitals', pt: 'Sem medições' },

  /* ── 設定與引導補充 ────────────────────────────────────────── */
  settingsProfileTitle: { 'zh-TW': '身分', en: 'Profile', pt: 'Perfil' },
  profileFitnessSpecialHint: {
    'zh-TW': '含專屬「健身專區」特別功能',
    en: 'Unlocks Fitness Zone',
    pt: 'Inclui Zona Fitness',
  },
  settingsVolumeTitle: { 'zh-TW': '語音音量', en: 'Voice volume', pt: 'Volume da voz' },
  settingsVolumeMuted: { 'zh-TW': '0%（靜音）', en: '0% (Muted)', pt: '0% (Sem som)' },
  settingsVolumeLangHint: {
    'zh-TW': '目前語音輸出：繁體中文（隨介面語言同步）',
    en: 'Voice output: English (matches app language)',
    pt: 'Saída de voz: Português (acompanha o idioma)',
  },
  settingsVolumeTestBtn: { 'zh-TW': '試聽語音', en: 'Test voice', pt: 'Testar voz' },
  settingsVolumeStopBtn: { 'zh-TW': '停止試聽', en: 'Stop', pt: 'Parar' },
  settingsVolumeSample: {
    'zh-TW': '您好，這是營養放大鏡的繁體中文語音音量測試。',
    en: 'Hello, this is a LabelBuddy AI English voice volume test.',
    pt: 'Olá, este é o teste de volume em português do LabelBuddy AI.',
  },
  settingsVolumeMutedToast: {
    'zh-TW': '語音音量目前為 0%（靜音），請先調高音量',
    en: 'Voice volume is 0% (muted). Increase volume first.',
    pt: 'O volume está a 0% (sem som). Aumente primeiro o volume.',
  },
  settingsPrivacyTitle: { 'zh-TW': '私隱條款與法律聲明', en: 'Privacy Policy & Legal Notice', pt: 'Privacidade e Aviso Legal' },
  privacyApplicableLaw: { 'zh-TW': '適用法例：', en: 'Applicable Law: ', pt: 'Lei Aplicável: ' },
  onboardPrivacyReadBtn: {
    'zh-TW': '閱讀完整《私隱條款、免責聲明與法律聲明》（{v}）',
    en: 'Read Full Privacy Policy & Disclaimer ({v})',
    pt: 'Ler Política de Privacidade e Aviso Legal ({v})',
  },
  onboardPrivacyAgreeText: {
    'zh-TW': '我已閱讀並同意《私隱條款、免責聲明與法律聲明》（{v}）',
    en: 'I have read and agree to the Privacy Policy, Disclaimer & Legal Notice ({v})',
    pt: 'Li e concordo com a Política de Privacidade e Aviso Legal ({v})',
  },
  onboardProfileRequired: {
    'zh-TW': '請先點選一個最符合您的身分，才能繼續下一步。',
    en: 'Please select a profile that best fits you before continuing.',
    pt: 'Seleccione primeiro um perfil antes de continuar.',
  },

  /* ── 藍牙健康監測分包 ──────────────────────────────────────── */
  healthPageTitle: { 'zh-TW': '藍牙健康監測', en: 'Bluetooth Health Monitor', pt: 'Monitor de Saúde Bluetooth' },
  healthPageSubtitle: {
    'zh-TW': '連線 iREd 藍牙醫療設備（血壓計／血氧儀／體溫計），量測數值會自動連動食品把關、健康問答與健身提醒。',
    en: 'Connect iREd BLE devices. Readings automatically enhance food label warnings and health Q&A.',
    pt: 'Ligue dispositivos médicos BLE iREd. As medições reforçam alertas alimentares e perguntas de saúde.',
  },
  healthSimUnavailable: {
    'zh-TW': '目前環境不支援 WASM 藍牙（請以手機真機開啟）',
    en: 'Bluetooth unavailable in simulator',
    pt: 'Bluetooth indisponível no simulador (use telemóvel real)',
  },
  healthSdkInitFailed: { 'zh-TW': '藍牙 SDK 初始化失敗，請於真機使用', en: 'Bluetooth SDK init failed', pt: 'Falha ao iniciar SDK Bluetooth' },
  healthBpSaved: { 'zh-TW': '已儲存血壓量測結果', en: 'Blood pressure saved', pt: 'Tensão arterial guardada' },
  healthBpErr: { 'zh-TW': '量測發生錯誤，請重新綁好壓脈帶', en: 'Measurement error', pt: 'Erro na medição — ajuste a braçadeira' },
  healthOxSaved: { 'zh-TW': '已儲存血氧量測結果', en: 'Oximeter reading saved', pt: 'Oximetria guardada' },
  healthOxErr: { 'zh-TW': '血氧量測異常，請確認手指貼合', en: 'Oximeter read error', pt: 'Erro no oxímetro — ajuste o dedo' },
  healthTempSaved: { 'zh-TW': '已儲存體溫量測結果', en: 'Temperature saved', pt: 'Temperatura guardada' },
  healthTempErr: { 'zh-TW': '體溫量測異常，請再試一次', en: 'Thermometer error', pt: 'Erro no termómetro — tente de novo' },
  healthPairRealPhoneToast: {
    'zh-TW': '請於手機實機開啟藍牙後配對',
    en: 'Please use a real phone for Bluetooth',
    pt: 'Active o Bluetooth num telemóvel real para emparelhar',
  },
  healthSearching: { 'zh-TW': '正在搜尋附近的藍牙健康設備…', en: 'Searching for nearby device...', pt: 'A procurar dispositivos próximos…' },
  healthPairFailed: {
    'zh-TW': '配對失敗，請確認設備已開機並靠近手機。',
    en: 'Pairing failed. Make sure the device is on.',
    pt: 'Falha no emparelhamento. Confirme que o dispositivo está ligado.',
  },
  healthPairSuccess: { 'zh-TW': '配對成功！請點「連線量測」。', en: 'Paired! Tap Connect to start.', pt: 'Emparelhado! Toque em Ligar.' },
  healthPairTimeout: { 'zh-TW': '配對逾時（30 秒），請重新嘗試。', en: 'Pairing timed out (30s).', pt: 'Tempo esgotado (30s).' },
  healthConnecting: { 'zh-TW': '連線設備中…', en: 'Connecting...', pt: 'A ligar…' },
  healthConnectFailed: {
    'zh-TW': '連線失敗，請確認設備在待機或量測狀態',
    en: 'Connection failed',
    pt: 'Falha na ligação',
  },
  healthConnectedMsg: {
    'zh-TW': '已連線！請直接在設備上開始量測。',
    en: 'Connected! Start measuring on the device.',
    pt: 'Ligado! Inicie a medição no dispositivo.',
  },
  healthDisconnectedMsg: { 'zh-TW': '已斷開藍牙連線', en: 'Disconnected', pt: 'Desligado' },
  healthUnpairedMsg: { 'zh-TW': '已取消配對', en: 'Device unpaired', pt: 'Emparelhamento removido' },
  healthBodyMode: { 'zh-TW': '體溫模式', en: 'Body', pt: 'Corporal' },
  healthDemoSavedMsg: {
    'zh-TW': '已記錄示範數據（將自動連動結果頁與健康問答）',
    en: 'Demo reading saved (linked to Result & QA)',
    pt: 'Leitura de exemplo guardada (ligada a Resultados e Perguntas)',
  },
  healthActiveAlertsTitle: { 'zh-TW': '目前健康聯動提醒', en: 'Active Health Alerts', pt: 'Alertas de Saúde Activos' },
  healthDeviceStatusTitle: { 'zh-TW': '連線狀態', en: 'Device Status', pt: 'Estado do Dispositivo' },
  healthStatusPairedOffline: { 'zh-TW': '已配對（未連線）', en: 'Paired (Offline)', pt: 'Emparelhado (Offline)' },
  healthStatusNotPaired: { 'zh-TW': '尚未配對', en: 'Not Paired', pt: 'Não emparelhado' },
  healthBpPulseLabel: { 'zh-TW': '脈搏', en: 'Pulse', pt: 'Pulso' },
  healthOxPulseLabel: { 'zh-TW': '心率', en: 'Pulse', pt: 'Pulso' },
  healthTempReady: { 'zh-TW': '待機', en: 'Ready', pt: 'Pronto' },
  healthPairingBtn: { 'zh-TW': '配對中…', en: 'Pairing...', pt: 'A emparelhar…' },
  healthPairBtn: { 'zh-TW': '配對裝置', en: 'Pair', pt: 'Emparelhar' },
  healthDisconnectBtn: { 'zh-TW': '斷開連線', en: 'Disconnect', pt: 'Desligar' },
  healthConnectBtn: { 'zh-TW': '連線量測', en: 'Connect', pt: 'Ligar' },
  healthUnpairBtn: { 'zh-TW': '取消配對', en: 'Unpair Device', pt: 'Desemparelhar' },
  healthSimDemoBtn: {
    'zh-TW': '寫入示範量測數據（無設備可測試聯動）',
    en: 'Simulate Reading (Demo)',
    pt: 'Simular Leitura (Demo)',
  },
  healthRecentTitle: { 'zh-TW': '最近量測紀錄', en: 'Recent Readings', pt: 'Leituras Recentes' },
  healthClearBtn: { 'zh-TW': '清空', en: 'Clear', pt: 'Limpar' },
  healthNoReadings: { 'zh-TW': '尚無量測紀錄。', en: 'No readings yet.', pt: 'Ainda sem leituras.' },
  healthDemoBadge: { 'zh-TW': ' [示範]', en: ' [Demo]', pt: ' [Demo]' },

  /* ── 食育學堂分包 ──────────────────────────────────────────── */
  classroomResetTitle: { 'zh-TW': '重設學習進度', en: 'Reset progress', pt: 'Repor progresso' },
  classroomResetConfirm: {
    'zh-TW': '確定要清空已讀知識卡與測驗紀錄嗎？',
    en: 'Clear all read cards and quiz records?',
    pt: 'Limpar todos os cartões lidos e respostas?',
  },
  classroomTitle: { 'zh-TW': '食育學堂', en: 'Food Education Classroom', pt: 'Educação Alimentar' },
  classroomSubtitle: {
    'zh-TW': '目前身分：{p} · 離線也可完整閱讀與測驗',
    en: 'Tailored for {p} · Available offline',
    pt: 'Adaptado para {p} · Disponível offline',
  },
  classroomTabCards: { 'zh-TW': '知識卡', en: 'Cards', pt: 'Cartões' },
  classroomTabQuiz: { 'zh-TW': '小測驗', en: 'Quiz', pt: 'Questionário' },
  classroomTabProgress: { 'zh-TW': '我的進度', en: 'Progress', pt: 'Progresso' },
  classroomReadBadge: { 'zh-TW': '已讀', en: 'Read', pt: 'Lido' },
  classroomNextQuestion: { 'zh-TW': '下一題', en: 'Next question', pt: 'Seguinte' },
  classroomCardsRead: { 'zh-TW': '已讀知識卡', en: 'Cards read', pt: 'Cartões lidos' },
  classroomAccuracy: { 'zh-TW': '答對率（{c}/{t}）', en: 'Accuracy ({c}/{t})', pt: 'Acerto ({c}/{t})' },
  classroomResetBtn: { 'zh-TW': '重設學習進度', en: 'Reset learning progress', pt: 'Repor progresso' },

  /* ── 健身專區分包 ──────────────────────────────────────────── */
  fitnessTitle: { 'zh-TW': '健身專區', en: 'Fitness Zone', pt: 'Zona Fitness' },
  fitnessSubtitle: {
    'zh-TW': '個人化課表、訓練紀錄與熱量蛋白估算（全部存在本機）',
    en: 'Training plan, workout logs & estimated macros (stored locally)',
    pt: 'Plano de treino, registos e macros estimados (guardados localmente)',
  },
  fitnessSafetyAlertTitle: { 'zh-TW': '藍牙健康監測運動提醒', en: 'Workout Safety Alert', pt: 'Alerta de Segurança no Treino' },
  fitnessFeverSpo2Alert: {
    'zh-TW': '偵測到體溫偏高或血氧偏低（{s}），建議今日先暫停訓練、充分休息與補水。',
    en: 'Detected elevated temperature or low SpO2 ({s}). Rest and hydrate instead of exercising today.',
    pt: 'Detectada temperatura elevada ou SpO2 baixa ({s}). Descanse e hidrate-se hoje.',
  },
  fitnessBpAlert: {
    'zh-TW': '近期血壓偏高（{s}），建議避免高強度閉氣用力，改做輕鬆散步或伸展。',
    en: 'Recent blood pressure is elevated ({s}). Avoid heavy straining and stick to light walking or stretching.',
    pt: 'Tensão arterial recente elevada ({s}). Evite esforços máximos e prefira caminhada leve.',
  },
  fitnessVitalsOk: {
    'zh-TW': '生理指標正常（{s}），可安心訓練',
    en: 'Vitals OK ({s})',
    pt: 'Sinais vitais normais ({s})',
  },
  fitnessRemeasure: { 'zh-TW': '重新量測', en: 'Measure', pt: 'Medir' },
  fitnessCheckVitalsPrompt: {
    'zh-TW': '運動前先透過藍牙量測血壓／血氧／體溫',
    en: 'Check vitals via Bluetooth before workout',
    pt: 'Verifique os sinais vitais por Bluetooth antes de treinar',
  },
  fitnessTabPlan: { 'zh-TW': '課表', en: 'Plan', pt: 'Plano' },
  fitnessTabLogs: { 'zh-TW': '訓練紀錄', en: 'Workouts', pt: 'Treinos' },
  fitnessTabMacros: { 'zh-TW': '飲食熱量', en: 'Macros', pt: 'Macros' },
  fitnessGoalDaysTitle: { 'zh-TW': '訓練目標與每週天數', en: 'Goal & Weekly Days', pt: 'Objectivo e Dias/Semana' },
  fitnessDaysUnit: { 'zh-TW': '{d}天', en: '{d}d', pt: '{d}d' },
  fitnessDayPrefix: { 'zh-TW': '第 {n} 天：', en: 'Day {n}: ', pt: 'Dia {n}: ' },
  fitnessLogSetTitle: { 'zh-TW': '新增訓練紀錄', en: 'Log a set', pt: 'Registar série' },
  fitnessExercisePh: { 'zh-TW': '動作名稱（如：啞鈴臥推）', en: 'Exercise (e.g. Bench press)', pt: 'Exercício (ex.: Supino)' },
  fitnessWeightPh: { 'zh-TW': '重量 kg', en: 'kg', pt: 'kg' },
  fitnessSetsPh: { 'zh-TW': '組數', en: 'Sets', pt: 'Séries' },
  fitnessRepsPh: { 'zh-TW': '次數', en: 'Reps', pt: 'Reps' },
  fitnessSaveWorkoutBtn: { 'zh-TW': '記錄這一項', en: 'Save workout', pt: 'Guardar treino' },
  fitnessBodyStatsTitle: { 'zh-TW': '身體數值（估算每日目標）', en: 'Body stats (for macro estimate)', pt: 'Dados corporais (estimativa)' },
  fitnessWeightBodyPh: { 'zh-TW': '體重 kg', en: 'Weight kg', pt: 'Peso kg' },
  fitnessHeightPh: { 'zh-TW': '身高 cm', en: 'Height cm', pt: 'Altura cm' },
  fitnessAgePh: { 'zh-TW': '年齡', en: 'Age', pt: 'Idade' },
  fitnessMealNamePh: { 'zh-TW': '餐點名稱（如：雞胸肉便當）', en: 'Meal name', pt: 'Refeição' },
  fitnessKcalPh: { 'zh-TW': '熱量 kcal', en: 'kcal', pt: 'kcal' },
  fitnessProteinPh: { 'zh-TW': '蛋白質 g', en: 'Protein g', pt: 'Proteína g' },
  fitnessAddMealBtn: { 'zh-TW': '記錄飲食', en: 'Add meal', pt: 'Registar refeição' },
  fitnessWorkoutNameRequired: {
    'zh-TW': '請先輸入動作名稱，再新增訓練紀錄。',
    en: 'Please enter an exercise name before logging a workout.',
    pt: 'Introduza o nome do exercício antes de guardar.',
  },
  fitnessMealLabelRequired: {
    'zh-TW': '請先輸入餐點名稱，再記錄飲食。',
    en: 'Please enter a meal name before logging a meal.',
    pt: 'Introduza o nome da refeição antes de guardar.',
  },
  fitnessKcalUnit: { 'zh-TW': 'kcal', en: 'kcal', pt: 'kcal' },
  fitnessProteinLabel: { 'zh-TW': '蛋白質', en: 'Protein', pt: 'Proteína' },
  fitnessDailyTarget: {
    'zh-TW': '每日估算目標：{k} kcal',
    en: 'Daily target (estimate): {k} kcal',
    pt: 'Meta diária estimada: {k} kcal',
  },
  fitnessMacrosLine: {
    'zh-TW': '蛋白質 {p}g · 碳水 {c}g · 脂肪 {f}g',
    en: 'Protein {p}g · Carbs {c}g · Fat {f}g',
    pt: 'Proteína {p}g · Hidratos {c}g · Gordura {f}g',
  },
  fitnessTodayMealsTitle: {
    'zh-TW': '今日飲食（{k} kcal · 蛋白質 {p}g）',
    en: "Today's meals ({k} kcal · {p}g protein)",
    pt: 'Refeições de hoje ({k} kcal · {p}g proteína)',
  },

  /* ── 私隱與法律聲明分包 ────────────────────────────────────── */
  privacyLinkCopied: { 'zh-TW': '已複製聯絡網址', en: 'Contact link copied', pt: 'Ligação copiada' },
  privacyBackBtn: { 'zh-TW': '我已閱讀，返回', en: 'Back', pt: 'Voltar' },
  privacyHighlightsTitle: { 'zh-TW': '重點摘要', en: 'Key Privacy Commitments', pt: 'Resumo de Privacidade' },
  privacyContactTitle: { 'zh-TW': '快速聯絡我們', en: 'Contact Channel', pt: 'Contacto' },
  privacyCopyLinkBtn: { 'zh-TW': '複製聯絡網址', en: 'Copy GitHub Link', pt: 'Copiar ligação GitHub' },

  /* ── 通用 ─────────────────────────────────────────────────── */
  back: { 'zh-TW': '返回', en: 'Back', pt: 'Voltar' },
  done: { 'zh-TW': '完成', en: 'Done', pt: 'Concluído' },
  cancel: { 'zh-TW': '取消', en: 'Cancel', pt: 'Cancelar' },
  confirm: { 'zh-TW': '確定', en: 'OK', pt: 'OK' },
  readAloud: { 'zh-TW': '唸給我聽', en: 'Read aloud', pt: 'Ler em voz alta' },
  stopReading: { 'zh-TW': '停止', en: 'Stop', pt: 'Parar' },
  punctuationColon: { 'zh-TW': '：', en: ': ', pt: ': ' },
  punctuationPeriod: { 'zh-TW': '。', en: '. ', pt: '. ' },

  /* ── 頁面轉場 ─────────────────────────────────────────────── */
  transitionOpeningCamera: {
    'zh-TW': '正在開啟相機…',
    en: 'Opening camera…',
    pt: 'A abrir a câmara…',
  },
  transitionLoadingPage: {
    'zh-TW': '正在切換頁面…',
    en: 'Switching page…',
    pt: 'A mudar de página…',
  },
  transitionResultTitle: {
    'zh-TW': '營養把關結果',
    en: 'Nutrition Verdict',
    pt: 'Resultado Nutricional',
  },
} satisfies Record<string, Entry>;

export type LocalKey = keyof typeof DICT;

export function pick(
  language: AppLanguage,
  key: LocalKey,
  vars?: Record<string, string | number>,
): string {
  const entry = DICT[key];
  if (!entry) return String(key);
  const raw = entry[language] ?? entry['zh-TW'];
  if (!vars) return raw;
  let out = raw;
  for (const k of Object.keys(vars)) {
    out = out.split(`{${k}}`).join(String(vars[k]));
  }
  return out;
}

const CONDITIONS_TOGGLE = {
  open: { 'zh-TW': '▼ 顯示更多病症分類', en: '▼ Show more condition groups', pt: '▼ Mostrar mais categorias' },
  close: { 'zh-TW': '▲ 收起分類', en: '▲ Collapse groups', pt: '▲ Recolher categorias' },
} as const;

export function conditionsToggleLabel(language: AppLanguage, expanded: boolean): string {
  const entry = expanded ? CONDITIONS_TOGGLE.close : CONDITIONS_TOGGLE.open;
  return entry[language] ?? entry['zh-TW'];
}

export function customConditionPlaceholder(language: AppLanguage): string {
  if (language === 'pt') return 'ex.: gota, anemia, pedras nos rins…';
  return language === 'en'
    ? 'e.g. gout, anemia, kidney stones…'
    : '例如：痛風、貧血、腎結石…';
}

const PROFILE_SUMMARY_EN: Record<string, string> = {
  senior: 'Eat with peace of mind - keep blood pressure and blood sugar steady, without drowning in numbers',
  child: 'Wondering whether this snack affects growth, how much sugar and additives it has, and if it is an everyday thing',
  teen: 'Wondering how to pick drinks, instant noodles and late-night snacks with less burden, without hurting focus or growth',
  fitness: 'Wondering whether this product has enough protein, and whether the sugar and calories will set back the physique',
  young: 'Wondering which convenience-store or delivery option is lighter, and how to put a balanced meal together',
  student: 'Wondering how to pick snacks and drinks on a budget, without hurting growth or concentration in class',
  middle: 'Wanting to adjust eating while the health-check numbers are still borderline, before the three highs set in',
  pregnant: 'During pregnancy, "eating safely" matters more than "eating nutritiously" - the worry is eating the wrong thing',
};

const PROFILE_SUMMARY_PT: Record<string, string> = {
  senior: 'Comer com tranquilidade — manter a tensão arterial e a glicemia estáveis sem complicações',
  child: 'Saber se o lanche afecta o crescimento, quanto açúcar e aditivos contém e se é adequado ao dia a dia',
  teen: 'Escolher bebidas, snacks e refeições rápidas com menos excesso sem prejudicar o foco nem o crescimento',
  fitness: 'Confirmar se o produto tem proteína suficiente e se o açúcar e calorias comprometem a forma física',
  young: 'Identificar opções mais leves em refeições rápidas e compor refeições equilibradas fora de casa',
  student: 'Escolher lanches e bebidas com orçamento limitado sem prejudicar a concentração nem a saúde',
  middle: 'Ajustar a alimentação enquanto os valores das análises ainda estão no limite, prevenindo riscos futuros',
  pregnant: 'Na gravidez, comer com segurança importa ainda mais — evitar ingredientes de risco para mãe e bebé',
};

export function profileSummary(language: AppLanguage, id: string, fallback: string): string {
  if (language === 'pt') return PROFILE_SUMMARY_PT[id] ?? fallback;
  if (language === 'en') return PROFILE_SUMMARY_EN[id] ?? fallback;
  return fallback;
}
