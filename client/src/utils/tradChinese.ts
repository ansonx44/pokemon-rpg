import * as OpenCC from 'opencc-js';
import type { AppLanguage } from '@shared/types';

let twConverter: ((text: string) => string) | null = null;
let activeObserver: MutationObserver | null = null;
let flushTimer: number | null = null;
let currentLang: AppLanguage = 'zh-CN';

const pendingNodes = new Set<Node>();

// Store exact original simplified strings so switching back to zh-CN is 100% lossless
const textOriginals = new WeakMap<Text, { orig: string; converted: string }>();
const attrOriginals = new WeakMap<Element, Record<string, { orig: string; converted: string }>>();

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE']);
const INPUT_SKIP_TAGS = new Set(['INPUT', 'TEXTAREA']);
const CONVERT_ATTRS = ['title', 'placeholder', 'aria-label'] as const;

// High-precision Pokémon & RPG terminology normalization after OpenCC cn->tw
const POKEMON_TW_FIXES: [RegExp, string][] = [
  [/宝可梦/g, '寶可夢'],
  [/圖鑒/g, '圖鑑'],
  [/图鉴/g, '圖鑑'],
  [/精靈球/g, '精靈球'],
  [/華麗大賽/g, '華麗大賽'],
  [/招式學習器/g, '招式學習器'],
  [/技能機/g, '技能機'],
  [/好傷藥/g, '好傷藥'],
  [/厲害傷藥/g, '厲害傷藥'],
  [/全復藥/g, '全復藥'],
  [/全複藥/g, '全復藥'],
  [/寶可夢中心/g, '寶可夢中心'],
  [/洛托姆/g, '洛托姆'],
  [/由克希/g, '由克希'],
  [/美洛耶塔/g, '美洛耶塔'],
  [/索罗亚克/g, '索羅亞克'],
  [/個體值/g, '個體值'],
  [/努力值/g, '努力值'],
  [/種族值/g, '種族值'],
  [/親密度/g, '親密度'],
  [/神奧/g, '神奧'],
  [/關都/g, '關都'],
  [/城都/g, '城都'],
  [/豐緣/g, '豐緣'],
  [/合眾/g, '合眾'],
  [/合衆/g, '合眾'],
  [/卡洛斯/g, '卡洛斯'],
  [/阿羅拉/g, '阿羅拉'],
  [/伽勒爾/g, '伽勒爾'],
  [/帕底亞/g, '帕底亞'],
  [/氣場/g, '氣場'],
  [/搭檔/g, '搭檔'],
  [/只寶可夢/g, '隻寶可夢'],
  [/隻宝可梦/g, '隻寶可夢'],
  [/(\d+)\s*只\b/g, '$1隻'],
  [/默認/g, '預設'],
  [/保存/g, '儲存'],
  [/刷新/g, '重新整理'],
  [/設置/g, '設定'],
  [/內置/g, '內建'],
  [/存檔/g, '存檔'],
  [/載入/g, '載入'],
  [/軟件/g, '軟體'],
  [/文件/g, '檔案'],
];

const CJK_RE = /[\u4e00-\u9fff]/;

function getConverter(): (text: string) => string {
  if (!twConverter) {
    twConverter = OpenCC.Converter({ from: 'cn', to: 'tw' });
  }
  return twConverter;
}

export function convertToTraditionalChinese(input: string): string {
  if (!input || !CJK_RE.test(input)) return input;
  let out = getConverter()(input);
  for (const [re, rep] of POKEMON_TW_FIXES) {
    out = out.replace(re, rep);
  }
  return out;
}

function isInsideSkippedElement(node: Node | null, forAttr = false): boolean {
  let el: Element | null = node instanceof Element ? node : node?.parentElement || null;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (!forAttr && INPUT_SKIP_TAGS.has(el.tagName)) return true;
    if (el.getAttribute('data-no-tconv') === '1') return true;
    if ((el as HTMLElement).isContentEditable) return true;
    el = el.parentElement;
  }
  return false;
}

function convertTextNode(node: Text) {
  const val = node.nodeValue || '';
  if (!val || !CJK_RE.test(val)) return;
  if (isInsideSkippedElement(node, false)) return;

  const rec = textOriginals.get(node);
  if (rec && val === rec.converted) return; // Already converted

  const orig = val;
  const converted = convertToTraditionalChinese(orig);
  if (converted !== orig) {
    textOriginals.set(node, { orig, converted });
    node.nodeValue = converted;
  }
}

function restoreTextNode(node: Text) {
  const rec = textOriginals.get(node);
  if (!rec) return;
  if (node.nodeValue === rec.converted) {
    node.nodeValue = rec.orig;
  }
  textOriginals.delete(node);
}

function convertElementAttrs(el: Element) {
  if (isInsideSkippedElement(el, true)) return;
  let map = attrOriginals.get(el);
  for (const attr of CONVERT_ATTRS) {
    const val = el.getAttribute(attr);
    if (!val || !CJK_RE.test(val)) continue;
    const prev = map?.[attr];
    if (prev && val === prev.converted) continue;
    const converted = convertToTraditionalChinese(val);
    if (converted !== val) {
      if (!map) {
        map = {};
        attrOriginals.set(el, map);
      }
      map[attr] = { orig: val, converted };
      el.setAttribute(attr, converted);
    }
  }
}

function restoreElementAttrs(el: Element) {
  const map = attrOriginals.get(el);
  if (!map) return;
  for (const attr of Object.keys(map)) {
    const rec = map[attr];
    if (el.getAttribute(attr) === rec.converted) {
      el.setAttribute(attr, rec.orig);
    }
  }
  attrOriginals.delete(el);
}

function walkAndConvert(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    convertTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;

  if (root instanceof Element) {
    if (SKIP_TAGS.has(root.tagName) || root.getAttribute('data-no-tconv') === '1') return;
    convertElementAttrs(root);
    if (INPUT_SKIP_TAGS.has(root.tagName)) return;
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let cur: Node | null = walker.nextNode();
  while (cur) {
    if (cur.nodeType === Node.TEXT_NODE) {
      convertTextNode(cur as Text);
    } else if (cur.nodeType === Node.ELEMENT_NODE) {
      convertElementAttrs(cur as Element);
    }
    cur = walker.nextNode();
  }
}

function walkAndRestore(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    restoreTextNode(root as Text);
    return;
  }
  if (root instanceof Element) {
    restoreElementAttrs(root);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let cur: Node | null = walker.nextNode();
  while (cur) {
    if (cur.nodeType === Node.TEXT_NODE) {
      restoreTextNode(cur as Text);
    } else if (cur.nodeType === Node.ELEMENT_NODE) {
      restoreElementAttrs(cur as Element);
    }
    cur = walker.nextNode();
  }
}

function flushPendingMutations() {
  flushTimer = null;
  if (currentLang !== 'zh-TW' || pendingNodes.size === 0) {
    pendingNodes.clear();
    return;
  }
  const batch = Array.from(pendingNodes);
  pendingNodes.clear();
  for (const node of batch) {
    if (node.isConnected) {
      walkAndConvert(node);
    }
  }
}

function startObserver() {
  if (activeObserver || typeof document === 'undefined' || !document.body) return;
  activeObserver = new MutationObserver(mutations => {
    if (currentLang !== 'zh-TW') return;
    for (const m of mutations) {
      if (m.type === 'characterData') {
        pendingNodes.add(m.target);
      } else if (m.type === 'attributes' && m.target instanceof Element) {
        pendingNodes.add(m.target);
      } else if (m.type === 'childList') {
        for (const added of m.addedNodes) {
          pendingNodes.add(added);
        }
      }
    }
    if (pendingNodes.size > 0 && flushTimer === null) {
      flushTimer = window.setTimeout(flushPendingMutations, 16);
    }
  });

  activeObserver.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['title', 'placeholder', 'aria-label'],
  });
}

export function stopAppLanguageObserver() {
  if (activeObserver) {
    activeObserver.disconnect();
    activeObserver = null;
  }
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  pendingNodes.clear();
}

export function applyAppLanguageToDom(lang: AppLanguage) {
  currentLang = lang === 'zh-TW' ? 'zh-TW' : 'zh-CN';
  if (typeof document === 'undefined' || !document.body) return;

  if (currentLang === 'zh-TW') {
    document.documentElement.lang = 'zh-TW';
    document.title = '寶可夢RPG';
    walkAndConvert(document.body);
    startObserver();
  } else {
    stopAppLanguageObserver();
    document.documentElement.lang = 'zh-CN';
    document.title = '宝可梦RPG';
    walkAndRestore(document.body);
  }
}
