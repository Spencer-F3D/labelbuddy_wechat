/**
 * 文字小工具 —— 上游 `App.tsx:532` 的 `stripLeadingEmoji` 等函式的移植。
 */

/**
 * 移除字串**開頭**的空白與 emoji。
 *
 * 【為什麼需要】
 *   後端回傳的 `warning_title` 長這樣：「⚠️ 鹽分含量偏高」。
 *   我們在結論卡上已經畫了一個 40px 的警示圖示，
 *   標題若再帶一次 emoji，畫面上就會有兩個驚嘆號排在一起，
 *   而且 emoji 的字級與我們設定的 20px 標題不一致，看起來像沒對齊。
 *
 *   實作只剝「開頭」，不動中間 —— 標題中間的 emoji 是有意義的強調，
 *   剝掉會讓句子讀起來不對。
 *
 * ⚠️ 小程序的基礎庫對 Unicode 屬性跳脫（`\p{Emoji}`）支援不一，
 *    所以這裡用上游原本的碼位範圍寫法，不用 `\p{...}`。
 */
export function stripLeadingEmoji(text: string): string {
  if (!text) return '';
  // 開頭的空白、emoji、變體選擇符、零寬連接符
  const leading = /^[\s\u200d\ufe0f\ufe00-\ufe0f\u2600-\u27bf\ud83c-\udbff\udc00-\udfff]+/;
  return text.replace(leading, '').trim();
}

/**
 * 把陣列轉成「甲、乙、丙」這種人看的清單。
 * 上游用 `common.listSeparator`（中文「、」／英文 ", "）。
 */
export function joinList(items: string[], separator: string): string {
  return items.filter(Boolean).join(separator);
}
