import type { Language } from '../lib/src/i18n/translations';

export const LEGAL_VERSION = 'v1.1.0';
export const LEGAL_UPDATED_AT = '2026-12-06';
export const LEGAL_CONTACT_REPO = 'https://github.com/Spencer-F3D/labelbuddy_wechat';

export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
}

export interface PrivacyPolicyDocument {
  version: string;
  updatedAt: string;
  title: string;
  subtitle: string;
  operatorLabel: string;
  jurisdictionLabel: string;
  summaryPoints: string[];
  sections: LegalSection[];
}

const ZH_DOC: PrivacyPolicyDocument = {
  version: LEGAL_VERSION,
  updatedAt: LEGAL_UPDATED_AT,
  title: '私隱條款、免責聲明與法律聲明',
  subtitle:
    '營養放大鏡（LabelBuddy AI）重視您的個人資料與健康私隱。使用本小程序前，請詳細閱讀以下條款；您可在「設定」頁隨時查閱本文件之完整內容。',
  operatorLabel: '營養放大鏡（LabelBuddy AI）專案團隊',
  jurisdictionLabel: '澳門特別行政區第 8/2005 號《個人資料保護法》',
  summaryPoints: [
    '預設將您的身分、慢性病／過敏選項、飲食紀錄與藍牙量測數據儲存在您的手機本機。',
    '選擇「只在本機」模式時，標籤文字完全不會上傳至任何外部伺服器。',
    '不使用瀏覽器 Cookie 或第三方廣告追蹤 SDK，亦不會出售您的任何資料。',
    '本服務僅供日常飲食教育與健康管理參考，不構成醫療診斷、處方或治療建議。',
  ],
  sections: [
    {
      id: 'scope',
      title: '1. 總則與營運主體',
      paragraphs: [
        '本私隱條款及法律聲明適用於「營養放大鏡（LabelBuddy AI）」微信小程序（下稱「本服務」），由「營養放大鏡（LabelBuddy AI）專案團隊」（下稱「我們」）開發與維護。',
        '我們依據澳門特別行政區第 8/2005 號法律《個人資料保護法》之原則處理與保護您的資料，秉持合法、善意、目的限定及資料最小化原則。',
      ],
    },
    {
      id: 'collection',
      title: '2. 個人資料的收集範圍',
      paragraphs: [
        '我們僅收集為提供本服務核心功能所必需、且由您主動提供或授權產生的資料：',
        '• 健康設定資料：您自願選擇的使用者身分（如長者、兒童、孕婦、健身族群等）、慢性病或過敏原標籤及自填補充項目。',
        '• 標籤與問答內容：您主動拍攝、從相簿選取或貼上的食品包裝圖片／營養標示文字，以及您在「健康問答」輸入的問題。',
        '• 藍牙健康監測數據：僅當您主動前往「藍牙健康監測」頁面並授權定位／藍牙連線後，透過 iREd BLE 設備讀取的血壓、脈搏、血氧（SpO2）與體溫數據。',
        '• 裝置偏好與本地紀錄：字體大小、介面語言、分析模式設定、飲食紀錄與食育學堂學習進度。',
      ],
    },
    {
      id: 'usage',
      title: '3. 資料的使用目的',
      paragraphs: [
        '上述資料僅用於以下明確目的：',
        '• 依您設定的身分與健康條件，產生食品營養風險評估、白話說明與飲食替代建議。',
        '• 將您最近的藍牙生理量測結果與掃描結果頁、健康問答及健身專區聯動，提供個人化安全提醒。',
        '• 將您要求朗讀的摘要文字轉換為語音音訊播放，或彙整為本週飲食與健康週報供您複製／分享。',
        '• 我們絕不會將您的健康設定、飲食紀錄或生理量測數據用於廣告推播、商業行銷或信用評等。',
      ],
    },
    {
      id: 'storage',
      title: '4. 資料的儲存方式與保存期限',
      paragraphs: [
        '• 本機儲存為主：您的偏好設定、最近 60 筆飲食掃描紀錄、最近 60 筆藍牙量測紀錄、健身課表與學習進度皆透過微信 `wx.setStorageSync` 儲存在您的手機裝置本機。',
        '• 只在本機模式：當您切換至「只在本機」模式時，營養標籤分析與離線健康問答完全在您的裝置端完成，不會傳送任何資料至雲端。',
        '• 雲端即時處理：當您使用拍照辨識（OCR）、雲端文字分析、雲端健康問答或語音朗讀時，僅該次請求所需之圖片或文字會即時傳送至代理伺服器進行運算，我們的代理伺服器不建立使用者帳號資料庫，亦不持久化保存您的個人紀錄。',
        '• 保存期限：本機資料將持續保留至您主動刪除、清除小程序快取或解除安裝微信為止。',
      ],
    },
    {
      id: 'sharing',
      title: '5. 資料分享與第三方服務',
      paragraphs: [
        '我們不會出售、出租或交換您的個人資料予任何第三方。僅在執行您主動觸發之雲端功能時，透過加密連線串接以下必要技術服務：',
        '• Cloudflare Workers（`labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev`）：作為安全代理伺服器轉發請求並隔離金鑰。',
        '• DeepSeek API：僅於雲端 OCR 辨識、雲端營養標籤分析或雲端健康問答時，處理當次提交之圖片或問題文字。',
        '• 語音合成服務（Google Translate TTS / 有道詞典語音）：僅於您點擊「唸給我聽」時傳送該段朗讀文字以取得 MP3 音訊。',
        '• 騰訊微信平台與 iREd HealthKit BLE SDK：提供小程序運行環境、定位／藍牙權限授權與本機藍牙封包解析（`.wasm` 於裝置端執行）。',
      ],
    },
    {
      id: 'rights',
      title: '6. 用戶權利與資料刪除方式',
      paragraphs: [
        '依據澳門第 8/2005 號《個人資料保護法》，您就您的個人資料享有知情權、查閱權、更正權、反對權與刪除權：',
        '• 查閱與更正：您可隨時在「設定」頁修改您的身分、病症、語言、字體與分析模式。',
        '• 撤回同意：若您不同意雲端處理，可隨時於「設定 → 分析方式」切換為「只在本機」，或在手機系統設定中關閉微信的相機、相簿、定位與藍牙權限。',
        '• 即時刪除：您可點擊「設定 → 清除全部飲食與個人資料」一鍵清空飲食紀錄與設定，或在「藍牙健康監測 → 清空」刪除量測紀錄；亦可在微信中刪除本小程序以清除所有本機資料。',
      ],
    },
    {
      id: 'tracking',
      title: '7. Cookie、本地儲存與追蹤技術',
      paragraphs: [
        '本小程序運行於微信小程序容器內，不使用瀏覽器 Cookie，亦未嵌入任何第三方行為追蹤、跨站畫像或廣告歸因 SDK。',
        '我們僅使用微信提供的本地儲存（Local Storage）保存您的使用偏好、飲食紀錄、學習進度與健康監測紀錄，以維持離線可用性與連貫體驗。',
      ],
    },
    {
      id: 'security',
      title: '8. 資料安全措施',
      paragraphs: [
        '• 傳輸加密：所有雲端請求一律透過 HTTPS / TLS 加密傳輸。',
        '• 金鑰隔離：第三方 AI API 金鑰（`DEEPSEEK_API_KEY`）僅保存於 Cloudflare Workers Secret 環境變數中，絕不內嵌於小程序前端程式碼。',
        '• 權限最小化：僅在您點擊拍照／選圖或藍牙掃描時才請求對應系統權限，且不要求手機號碼、身分證件或微信登入授權。',
      ],
    },
    {
      id: 'disclaimer',
      title: '9. 醫療免責聲明、服務風險提示與責任限制',
      paragraphs: [
        '• 非醫療建議聲明：本服務提供的營養標籤判讀、紅黃綠燈分級、食育知識、健康問答、運動建議及藍牙數據提示，均僅供日常健康教育與生活參考，並非醫療診斷、臨床處方、治療或營養師專業諮詢。如有慢性病控制、用藥、過敏反應或身體不適，請務必諮詢合資格醫生或註冊營養師。',
        '• 服務風險提示：圖片 OCR 辨識、AI 語意模型、本機規則推算與藍牙設備傳輸皆可能因拍攝反光、文字模糊、包裝標示差異、網路波動或感測器誤差而產生遺漏或不準確結果。食用前請務必親自核對食品實體包裝上之「營養標示」與「成分／過敏原」原文。',
        '• 責任限制：在適用法律允許的最大範圍內，我們按「現狀」及「現有」基礎提供本服務，不對服務之不中斷性、即時性或特定健康結果作出明示或默示保證；對於因使用或無法使用本服務、或依賴本服務資訊而直接或間接引致之任何損害，我們概不承擔賠償責任（法律禁止免除之責任除外）。',
      ],
    },
    {
      id: 'updates',
      title: '10. 條款更新機制、適用法律與聯絡方式',
      paragraphs: [
        '• 條款更新機制：當本服務功能調整或相關法例修訂時，我們會同步更新本文件之版本號（目前為 v1.1.0）與更新日期，並於「設定 → 私隱條款與法律聲明」及引導頁即時呈現最新版本；若涉及重大變更，將於頁面明確提示。您繼續使用本服務即代表同意更新後之條款。',
        '• 適用法律：本條款受澳門特別行政區法律管轄並按其解釋（包含第 8/2005 號《個人資料保護法》）。',
        '• 聯絡方式：如對本私隱條款、資料處理或免責聲明有任何查詢、更正或意見回饋，請透過專案開源倉庫聯絡我們：https://github.com/Spencer-F3D/labelbuddy_wechat（請於 Issues 頁面提交）。',
      ],
    },
  ],
};

const EN_DOC: PrivacyPolicyDocument = {
  version: LEGAL_VERSION,
  updatedAt: LEGAL_UPDATED_AT,
  title: 'Privacy Policy, Disclaimer & Legal Notice',
  subtitle:
    'LabelBuddy AI values your privacy and health data. Please review these terms carefully before use. You can access the full text anytime in Settings.',
  operatorLabel: 'LabelBuddy AI Project Team',
  jurisdictionLabel: 'Macau Personal Data Protection Act (Law No. 8/2005)',
  summaryPoints: [
    'Your profile, health conditions, diet records, and Bluetooth readings are stored locally on your device by default.',
    'In "On-device only" mode, nutrition label text never leaves your device.',
    'No browser cookies, ad trackers, or data sales are used anywhere in this Mini Program.',
    'This service is for daily food education and wellness reference only—never medical diagnosis or treatment.',
  ],
  sections: [
    {
      id: 'scope',
      title: '1. General & Operator',
      paragraphs: [
        'This Privacy Policy and Legal Notice applies to the LabelBuddy AI WeChat Mini Program ("the Service"), developed and maintained by the LabelBuddy AI Project Team ("we", "us").',
        'We handle personal data in accordance with the principles of the Macau Personal Data Protection Act (Law No. 8/2005), following lawfulness, good faith, purpose limitation, and data minimization.',
      ],
    },
    {
      id: 'collection',
      title: '2. Personal Data Collected',
      paragraphs: [
        'We only process data voluntarily provided or authorized by you to deliver core features:',
        '• Health Profile & Conditions: Your chosen user profile (e.g., older adult, child, pregnant, fitness), chronic conditions/allergens, and custom notes.',
        '• Label & Q&A Input: Food package photos, nutrition label text, and health questions you submit.',
        '• Bluetooth Health Readings: Blood pressure, pulse rate, SpO2, and body temperature read via iREd BLE devices only when you open the Bluetooth Health Monitor and grant permission.',
        '• App Preferences & Local History: Language, font size, analysis mode, diet scan history, and learning progress.',
      ],
    },
    {
      id: 'usage',
      title: '3. Purpose of Use',
      paragraphs: [
        'Your data is used solely to:',
        '• Generate personalized nutrition risk ratings (Red/Yellow/Green), plain-language summaries, and food alternatives.',
        '• Link your latest Bluetooth health readings to scan results, Health Q&A, and Fitness safety alerts.',
        '• Convert summaries into spoken audio via Text-to-Speech or format weekly health reports for copying/sharing.',
        '• We never use your health data for advertising, profiling, or commercial resale.',
      ],
    },
    {
      id: 'storage',
      title: '4. Data Storage & Retention',
      paragraphs: [
        '• Local-first storage: Settings, up to 60 recent diet scans, up to 60 Bluetooth readings, fitness logs, and learning progress are stored locally on your phone via WeChat `wx.setStorageSync`.',
        '• On-device only mode: Label analysis and offline Q&A run completely locally with zero network uploads.',
        '• Cloud real-time processing: When using Cloud OCR, Cloud Analysis, Cloud Q&A, or TTS, only the current request payload is sent to the proxy for immediate processing; our proxy does not maintain user accounts or persistent databases.',
        '• Retention: Local data remains on your device until you clear it in Settings or delete the Mini Program.',
      ],
    },
    {
      id: 'sharing',
      title: '5. Data Sharing & Third-Party Services',
      paragraphs: [
        'We do not sell or rent your personal data. When you trigger cloud or hardware features, the Service connects only to:',
        '• Cloudflare Workers (`labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev`) for encrypted API proxying.',
        '• DeepSeek API for real-time OCR transcription, nutrition analysis, and health Q&A.',
        '• TTS Providers (Google Translate TTS / Youdao DictVoice) solely to generate MP3 audio for the text you ask to read aloud.',
        '• Tencent WeChat runtime & iREd HealthKit BLE SDK (`.wasm` executed locally on device) for Mini Program execution and Bluetooth device parsing.',
      ],
    },
    {
      id: 'rights',
      title: '6. User Rights & Data Deletion',
      paragraphs: [
        'Under Macau Law No. 8/2005, you have the right to access, rectify, object to, and erase your personal data:',
        '• Access & Correction: Update your profile, conditions, language, font size, or mode anytime in Settings.',
        '• Withdraw Consent: Switch to "On-device only" mode in Settings or revoke camera/album/location/Bluetooth permissions in system settings.',
        '• Immediate Deletion: Tap "Clear all diet & personal data" in Settings, tap "Clear" in Bluetooth Health Monitor, or remove the Mini Program from WeChat.',
      ],
    },
    {
      id: 'tracking',
      title: '7. Cookies & Tracking Technologies',
      paragraphs: [
        'This Mini Program does not use browser cookies, third-party analytics trackers, or ad attribution SDKs.',
        'Only WeChat Local Storage is used to persist your preferences, scan records, learning progress, and health measurements.',
      ],
    },
    {
      id: 'security',
      title: '8. Data Security Measures',
      paragraphs: [
        '• Encryption in transit: All cloud requests use HTTPS / TLS encryption.',
        '• Secret isolation: Third-party AI keys (`DEEPSEEK_API_KEY`) are stored strictly in Cloudflare Workers Secrets, never in Mini Program client code.',
        '• Least privilege: No phone number, ID number, or WeChat account login is required.',
      ],
    },
    {
      id: 'disclaimer',
      title: '9. Medical Disclaimer, Service Risks & Limitation of Liability',
      paragraphs: [
        '• Not Medical Advice: Nutrition ratings, food education, Q&A answers, workout guidance, and Bluetooth alerts are for informational and educational purposes only and do not constitute medical diagnosis, prescription, or professional medical advice. Always consult a qualified physician or dietitian for medical decisions.',
        '• Service Risks: Photo OCR, AI models, rule-based parsing, and Bluetooth sensors may be affected by glare, blurry text, packaging differences, network instability, or sensor variance. Always verify the physical Nutrition Facts and Ingredients printed on the package before eating.',
        '• Limitation of Liability: To the maximum extent permitted by applicable law, the Service is provided "as is" and "as available" without warranties of any kind. We are not liable for any direct or indirect damages arising from reliance on the Service, except where liability cannot be excluded by law.',
      ],
    },
    {
      id: 'updates',
      title: '10. Policy Updates, Governing Law & Contact',
      paragraphs: [
        '• Updates: When features or laws change, we update the version number (currently v1.1.0) and effective date in both Onboarding and Settings. Continued use after updates constitutes acceptance of the revised terms.',
        '• Governing Law: These terms are governed by the laws of the Macau Special Administrative Region, including Law No. 8/2005 (Personal Data Protection Act).',
        '• Contact: For privacy inquiries, data requests, or feedback, please contact us via GitHub Issues at: https://github.com/Spencer-F3D/labelbuddy_wechat',
      ],
    },
  ],
};

export function getPrivacyPolicy(language: Language): PrivacyPolicyDocument {
  return language === 'en' ? EN_DOC : ZH_DOC;
}
