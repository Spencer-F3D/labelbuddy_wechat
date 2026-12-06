/**
 * 掃描頁 —— 核心把關流程的入口。
 *
 * 【本頁與上游最大的差異：沒有 OCR】
 *   上游靠 tesseract.js 在瀏覽器裡把照片讀成文字。小程序跑不了，
 *   線上後端也明確拒絕圖片（`worker.ts:70` 刻意不提供 `recognizeImage`，
 *   回 400 `OCR_NOT_AVAILABLE`）。
 *
 *   所以本頁把「文字從哪來」明講清楚，並給三條路：
 *     ① 手動輸入／貼上營養標示文字（主力）
 *     ② 內建示範標籤（長者最容易上手的入口，也是驗收用的固定樣本）
 *     ③ 相機／相簿 —— **拍完只預覽，提示目前還不能辨識**
 *
 *   ⚠️ 為什麼第 ③ 條不直接隱藏：
 *      使用者的心智模型是「這是一個拍照 App」。把相機按鈕拿掉，
 *      他會以為 App 壞了。留著、拍完明確說明「還不能讀」，
 *      比假裝拍完就開始分析誠實得多。
 *
 * 【狀態機】
 *   idle      → 待輸入
 *   analyzing → 已送出，等待結果（顯示遮罩，禁止重複送出）
 *   error     → 失敗，顯示可重試的訊息
 */

import { useCallback, useState } from 'react';
import { Text, Textarea, View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { AnalyzeError, analyze } from '../../services/analyze';
import { OcrError, recognizeLabelWithDeepSeek } from '../../services/ocr';
import { compressImageToDataUrl, pickImage, type ImageSource } from '../../platform/image';
import {CARD_BASE, TONES, TYPE, WEIGHT} from '../../lib/src/theme';
import { getLearnerProfile } from '../../lib/src/data/learnerProfiles';
import { profileDisplayName } from '../../lib/src/data/bilingualContent';
import { getDemoLabel } from '../../data/demoLabels';

type Phase = 'idle' | 'recognizing' | 'analyzing' | 'error';

function ScanPage() {
  const { t, language } = useI18n();
  const { settings, setLastAnalysis } = useApp();

  const [phase, setPhase] = useState<Phase>('idle');
  const [text, setText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const profile = getLearnerProfile(settings.profileId);
  /**
   * ⚠️ `settings.profileId` 的型別是 `LearnerProfileId | null`
   *    （「還沒選身分」是合法狀態），但 `AnalyzeRequest.profileId` 是 `string`。
   *    直接把可為 null 的值傳下去，`tsc` 報 TS2322。
   *    這裡用**已解析過的 profile.id** 送出去：`getLearnerProfile()`
   *    對 null / 不存在的 id 一律退回 `DEFAULT_PROFILE_ID`，
   *    所以 `profile.id` 必定是合法的 `LearnerProfileId`，
   *    而且送出去的身分正好就是畫面上顯示給使用者的那一個（兩者不會分岔）。
   */
  const resolvedProfileId = profile.id;
  const profileName = profileDisplayName(profile.id, profile.name, language);

  /** 回到本頁時若已完成引導就自動刷新身分顯示（身分可能在設定頁改過） */
  useDidShow(
    useCallback(() => {
      /* 身分由 store 提供，useDidShow 只是確保頁面重新渲染 */
    }, []),
  );

  const runAnalyze = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean) {
        setPhase('error');
        setErrorMsg(pick(language, 'manualEmpty'));
        return;
      }

      setPhase('analyzing');
      setErrorMsg('');

      try {
        const result = await analyze({
          ocrText: clean,
          conditionIds: settings.selectedConditions,
          customCondition: settings.customCondition,
          profileId: resolvedProfileId,
          language,
          mode: settings.analysisMode,
        });

        /** 先把結果放進 store，結果頁才讀得到（navigateTo 不帶大物件） */
        setLastAnalysis(result, clean);
        setPhase('idle');
        Taro.navigateTo({ url: '/pages/result/index' });
      } catch (e) {
        setPhase('error');
        if (e instanceof AnalyzeError) {
          setErrorMsg(e.message);
        } else {
          setErrorMsg(e instanceof Error ? e.message : pick(language, 'modeUnavailable'));
        }
      }
    },
    [language, settings, setLastAnalysis],
  );

  const handlePickPhoto = useCallback(
    async (source: ImageSource) => {
      if (phase === 'recognizing' || phase === 'analyzing') return;
      try {
        const picked = await pickImage(source);
        if (!picked) return;

        setPhase('recognizing');
        setErrorMsg('');

        const compressed = await compressImageToDataUrl(picked.path, 1024, 0.8);
        const recognized = await recognizeLabelWithDeepSeek(compressed.base64, language);
        setText(recognized);

        await runAnalyze(recognized);
      } catch (e: any) {
        if (e?.needAuth) {
          setPhase('idle');
          Taro.showModal({
            title: pick(language, 'needAuthTitle'),
            content: pick(language, 'needAuthBody'),
            showCancel: false,
            confirmText: pick(language, 'confirm'),
          });
          return;
        }
        setPhase('error');
        if (e instanceof OcrError || e instanceof AnalyzeError) {
          setErrorMsg(e.message);
        } else {
          setErrorMsg(e instanceof Error ? e.message : pick(language, 'modeUnavailable'));
        }
      }
    },
    [language, phase, runAnalyze],
  );

  const handleDemo = useCallback(
    (kind: 'ramen' | 'oat') => {
      const demo = getDemoLabel(language, kind);
      setText(demo.text);
      void runAnalyze(demo.text);
    },
    [language, runAnalyze],
  );

  const isLocal = settings.analysisMode === 'local_only';
  const busy = phase === 'recognizing' || phase === 'analyzing';

  const footer = (
    <View
      className={`w-full min-h-[60px] px-[16px] py-[10px] rounded-[14px] flex flex-row items-center justify-center gap-[10px] ${
        busy ? 'bg-slate-500' : 'bg-[#185FA5]'
      }`}
      hoverClass="opacity-85"
      hoverStayTime={100}
      onClick={() => {
        if (!busy) void runAnalyze(text);
      }}
    >
      {busy ? (
        <View className="lb-spin shrink-0">
          <Icon name="loader-2" size={22} style={{ color: '#ffffff' }} />
        </View>
      ) : (
        <Icon name="sparkles" size={22} style={{ color: '#ffffff' }} />
      )}
      <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white`}>
        {phase === 'recognizing'
          ? pick(language, 'scanRecognizing')
          : phase === 'analyzing'
            ? pick(language, 'analyzing')
            : pick(language, 'manualSubmit')}
      </Text>
    </View>
  );

  return (
    <Page footer={footer}>
      {/* ── 身分列 ─────────────────────────────────────────────── */}
      <View
        className={`${CARD_BASE} px-[16px] py-[10px] flex flex-row items-center justify-between gap-[12px]`}
        onClick={() => Taro.navigateTo({ url: '/pages/settings/index' })}
      >
        <View className="flex flex-col gap-[2px] flex-1">
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600`}>
            {t('home.currentProfile')}
          </Text>
          <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-900`}>
            {profile.emoji} {profileName}
          </Text>
        </View>
        <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C] shrink-0`}>
          {t('scan.switchProfile')}
        </Text>
      </View>

      {/* ── 拍照與相簿 OCR ────────────────────────────────────── */}
      <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
        <View className="flex flex-row items-center gap-[8px]">
          <Icon name="camera" size={26} style={{ color: '#185FA5' }} />
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
            {pick(language, 'scanPhotoTitle')}
          </Text>
        </View>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 leading-snug`}>
          {pick(language, 'scanPhotoBody')}
        </Text>
        <View className="flex flex-row flex-wrap gap-[10px]">
          <View
            className="flex-1 min-w-[140px] min-h-[58px] px-[14px] py-[10px] rounded-[12px] flex flex-row items-center justify-center gap-[10px] bg-[#185FA5]"
            hoverClass="opacity-85"
            hoverStayTime={100}
            onClick={() => void handlePickPhoto('camera')}
          >
            <View className="w-[32px] h-[32px] rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <Icon name="camera" size={20} style={{ color: '#ffffff' }} />
            </View>
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-white leading-tight`}>
              {t('footer.scanCamera')}
            </Text>
          </View>
          <View
            className="flex-1 min-w-[140px] min-h-[58px] px-[14px] py-[10px] rounded-[12px] flex flex-row items-center justify-center gap-[10px] border-[2px] border-[#185FA5] bg-[#E6F1FB]"
            hoverClass="opacity-85"
            hoverStayTime={100}
            onClick={() => void handlePickPhoto('album')}
          >
            <View className="w-[32px] h-[32px] rounded-full bg-white border border-blue-200 flex items-center justify-center shrink-0">
              <Icon name="file-image" size={20} style={{ color: '#0C447C' }} />
            </View>
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C] leading-tight`}>
              {pick(language, 'scanPickAlbum')}
            </Text>
          </View>
        </View>
      </View>

      {/* ── 手動輸入 ───────────────────────────────────────────── */}
      <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[12px]`}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
          {pick(language, 'manualTitle')}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 leading-snug`}>
          {pick(language, 'manualHint')}
        </Text>
        <Textarea
          className="box-border w-full max-w-full min-w-0 rounded-[12px] border border-slate-300 bg-slate-50 p-[12px] text-[16px] leading-snug"
          style={{ minHeight: '200px', boxSizing: 'border-box' }}
          value={text}
          // ⚠️ 小程序 Textarea 的 onInput 回傳事件物件，值在 detail.value
          onInput={(e) => setText(e.detail.value)}
          placeholder={pick(language, 'manualPlaceholder')}
          placeholderClass="text-[16px] text-slate-400"
          maxlength={-1}
          disableDefaultPadding
        />
      </View>

      {/* ── 示範標籤 ───────────────────────────────────────────── */}
      <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
          {pick(language, 'demoTitle')}
        </Text>
        <View className="flex flex-col gap-[8px]">
          <View
            className="min-h-[64px] rounded-[12px] bg-slate-50 border-[2px] border-slate-300 px-[14px] flex flex-row items-center justify-between gap-[10px]"
            onClick={() => handleDemo('ramen')}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900`}>
              {pick(language, 'demoRamen')}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: TONES.danger.text }}>
              {pick(language, 'demoRamenTag')}
            </Text>
          </View>
          <View
            className="min-h-[64px] rounded-[12px] bg-slate-50 border-[2px] border-slate-300 px-[14px] flex flex-row items-center justify-between gap-[10px]"
            onClick={() => handleDemo('oat')}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900`}>
              {pick(language, 'demoOat')}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: TONES.safe.text }}>
              {pick(language, 'demoOatTag')}
            </Text>
          </View>
        </View>
      </View>

      {/* ── 錯誤訊息 ───────────────────────────────────────────── */}
      {phase === 'error' ? (
        <View
          className="w-full rounded-[16px] border-[3px] p-[16px] flex flex-row items-start gap-[10px]"
          style={{ backgroundColor: TONES.danger.bg, borderColor: TONES.danger.border }}
        >
          <Icon name="alert-circle" size={28} style={{ color: TONES.danger.solid }} />
          <Text
            className={`${TYPE.body} ${WEIGHT.normal} leading-snug flex-1`}
            style={{ color: TONES.danger.text }}
          >
            {errorMsg}
          </Text>
        </View>
      ) : null}

      {/* ── 分析中遮罩 ─────────────────────────────────────────── */}
      {busy ? (
        <View className="w-full rounded-[16px] bg-slate-800 px-[16px] py-[14px] flex flex-row items-center gap-[12px]">
          <View className="lb-spin shrink-0">
            <Icon name="loader-2" size={24} style={{ color: '#93c5fd' }} />
          </View>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-white leading-snug flex-1 min-w-0`}>
            {phase === 'recognizing'
              ? pick(language, 'scanRecognizing')
              : isLocal
                ? t('loading.localOnly')
                : pick(language, 'analyzingCloud')}
          </Text>
          <View className="flex flex-row items-center gap-[4px] shrink-0">
            <View className="w-[6px] h-[6px] rounded-full bg-blue-300 lb-dot-1" />
            <View className="w-[6px] h-[6px] rounded-full bg-blue-300 lb-dot-2" />
            <View className="w-[6px] h-[6px] rounded-full bg-blue-300 lb-dot-3" />
          </View>
        </View>
      ) : null}

      <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500 text-center leading-snug`}>
        {isLocal ? pick(language, 'modeLocalOnlyNote') : t('loading.typical')}
      </Text>
    </Page>
  );
}

export default ScanPage;
