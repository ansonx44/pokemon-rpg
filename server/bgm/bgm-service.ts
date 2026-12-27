import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../data/store';

export type BgmSource = 'netease' | 'tencent' | 'enls' | 'local';

export interface BgmTrack {
  id: string;
  source: BgmSource;
  title: string;
  artist: string;
  album?: string;
  cover?: string;
  durationText?: string;
  /** Pre-known direct URL (ENLS / local file name / cached stream) */
  directUrl?: string;
  score?: number;
}

export interface BgmSearchResponse {
  query: string;
  parsedTitle: string;
  parsedArtist: string;
  tracks: BgmTrack[];
}

export interface BgmResolveResponse extends BgmSearchResponse {
  selected: BgmTrack | null;
  streamUrl: string | null;
  note?: string;
}

export const LOCAL_BGM_DIR = path.join(DATA_DIR, 'bgm');

/** Curated built-in quick tracks (including Card 14.5's original pre-looped Opening theme) */
export const CURATED_POKEMON_TRACKS: BgmTrack[] = [
  {
    id: 'enls_rby_opening',
    source: 'enls',
    title: 'Opening (Part 2) · 红绿蓝经典开局曲',
    artist: '増田順一 (Pre-Looped)',
    album: 'Pokémon Red / Blue / Yellow OST',
    directUrl: 'https://enls.eu/prelooped/downloads/RBY/RBY%20102%20Opening%20(Part%202).ogg',
  },
  {
    id: '29751865',
    source: 'netease',
    title: 'マサラタウンのテーマ（真新镇）',
    artist: '一之瀬剛',
    album: 'ポケットモンスター ファイアレッド・リーフグリーン',
  },
  {
    id: '1849510195',
    source: 'netease',
    title: 'Eterna City / Celestic Town（百代市·神和镇）',
    artist: 'Makir',
    album: 'Themes of Pokémon Diamond Pearl Platinum',
  },
  {
    id: '2654797109',
    source: 'netease',
    title: '神和镇（夜晚）',
    artist: 'NewPiano',
    album: '宝可梦原声钢琴版',
  },
  {
    id: '29748737',
    source: 'netease',
    title: '戦闘！チャンピオン（冠军战·竹兰）',
    artist: '増田順一',
    album: 'ポケットモンスター ダイヤモンド・パール',
  },
  {
    id: '414691595',
    source: 'netease',
    title: 'シオンタウンのテーマ（紫苑镇）',
    artist: '増田順一',
    album: 'ポケットモンスター 赤・緑',
  },
];

/**
 * Alias expansions for iconic Pokémon OST track names where Japanese/Chinese titles
 * are often indexed under English or paired-town titles on Netease/QQ Music.
 */
const POKEMON_OST_ALIASES: { match: RegExp; queries: string[] }[] = [
  { match: /カンナギタウン|神和[镇鎮]|celestic/i, queries: ['Celestic Town', '神和镇 宝可梦', 'ハクタイシティ ポケモン'] },
  { match: /ハクタイシティ|百代市|eterna\s*city/i, queries: ['Eterna City', 'ハクタイシティ', '百代市 宝可梦'] },
  { match: /マサラタウン|真新[镇鎮]|pallet\s*town/i, queries: ['マサラタウンのテーマ', '真新镇 宝可梦', 'Pallet Town'] },
  { match: /フタバタウン|双叶[镇鎮]|雙葉[镇鎮]|twinleaf/i, queries: ['Twinleaf Town', 'フタバタウン', '双叶镇 宝可梦'] },
  { match: /マサゴタウン|真砂[镇鎮]|sandgem/i, queries: ['Sandgem Town', 'マサゴタウン', '真砂镇 宝可梦'] },
  { match: /コトブキシティ|祝庆市|祝慶市|jubilife/i, queries: ['Jubilife City', 'コトブキシティ', '祝庆市 宝可梦'] },
  { match: /ミシロタウン|未白[镇鎮]|littleroot/i, queries: ['Littleroot Town', 'ミシロタウン', '未白镇 宝可梦'] },
  { match: /ワカバタウン|若叶[镇鎮]|若葉[镇鎮]|new\s*bark/i, queries: ['New Bark Town', 'ワカバタウン', '若叶镇 宝可梦'] },
  { match: /トキワのもり|常[磐青]森林|viridian\s*forest/i, queries: ['Viridian Forest', 'トキワのもり', '常磐森林 宝可梦'] },
  { match: /シオンタウン|紫苑[镇鎮]|lavender\s*town/i, queries: ['シオンタウンのテーマ', 'Lavender Town', '紫苑镇'] },
  { match: /ポケモンセンター|宝可梦中心|寶可夢中心|pokemon\s*center/i, queries: ['ポケモンセンター', 'Pokemon Center Theme', '宝可梦中心'] },
  { match: /チャンピオン|冠军|冠軍|シロナ|竹兰|竹蘭|cynthia/i, queries: ['戦闘！チャンピオン', 'Cynthia Theme Pokemon', '竹兰 战斗'] },
  { match: /ジムリーダー|道[馆館][主战戰]|gym\s*leader/i, queries: ['戦闘！ジムリーダー', 'Gym Leader Battle Pokemon', '道馆馆主 战斗'] },
  { match: /野生ポケモン|野生宝可梦|wild\s*pokemon/i, queries: ['戦闘！野生ポケモン', 'Wild Pokemon Battle'] },
  { match: /トレーナー|训练家战|訓練家戰|trainer\s*battle/i, queries: ['戦闘！トレーナー', 'Trainer Battle Pokemon'] },
  { match: /四天王|elite\s*four/i, queries: ['戦闘！四天王', 'Elite Four Battle Pokemon'] },
  { match: /ライバル|劲敌|勁敵|rival/i, queries: ['戦闘！ライバル', 'Rival Battle Pokemon'] },
  { match: /201番道路|route\s*201/i, queries: ['Route 201 Pokemon', '201番道路 ポケモン'] },
  { match: /101番道路|route\s*101/i, queries: ['101番道路', 'Route 101 Pokemon'] },
  { match: /タイトル|オープニング|opening|开局/i, queries: ['メインタイトル ポケモン', 'Pokemon Opening'] },
];

const AUDIOBOOK_NOISE_RE = /喜马拉雅|喜馬拉雅|小酷说书|说书|說書|有声书|有聲書|广播剧|廣播劇|第\s*\d+\s*[集章回话話]|评书|評書|相声|相聲|催眠助眠|白噪音/i;
const POKEMON_BONUS_RE = /pokemon|pokémon|ポケットモンスター|ポケモン|宝可梦|寶可夢|口袋妖怪|神奇宝贝|神奇寶貝|増田順一|一之瀬剛|一之濑刚|景山将太|佐藤仁美|青木森一|宮崎慎二/i;

const ALLOWED_PROXY_HOSTS = [
  'music.126.net',
  'qqmusic.qq.com',
  'qq.com',
  'kuwo.cn',
  'enls.eu',
  'injahow.cn',
  'qijieya.cn',
  'gdstudio.xyz',
  'vincentzyu233.cn',
  'kugou.com',
  'migu.cn',
  'myqcloud.com',
];

export function isAllowedAudioProxyUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_PROXY_HOSTS.some(suffix => host === suffix || host.endsWith('.' + suffix));
  } catch {
    return false;
  }
}

const resolvedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export function parseBgmTagQuery(raw: string): { title: string; cleanTitle: string; artist: string } {
  const cleaned = (raw || '')
    .replace(/^<\/?bgm[^>]*>/gi, '')
    .replace(/<\/?bgm[^>]*>$/gi, '')
    .replace(/^🎵\s*/, '')
    .replace(/[《》「」『』""'']/g, '')
    .trim();

  let title = cleaned;
  let artist = '';
  const pipeSplit = cleaned.split(/\s*[|｜]\s*/);
  if (pipeSplit.length >= 2) {
    title = pipeSplit[0].trim();
    artist = pipeSplit.slice(1).join(' ').trim();
  } else {
    const dashSplit = cleaned.split(/\s+[-—–]\s+/);
    if (dashSplit.length >= 2) {
      title = dashSplit[0].trim();
      artist = dashSplit.slice(1).join(' ').trim();
    }
  }

  const cleanTitle = title
    .replace(/[（(][^）)]{1,18}[）)]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return { title, cleanTitle: cleanTitle || title, artist };
}

export function listLocalBgmTracks(): BgmTrack[] {
  try {
    if (!fs.existsSync(LOCAL_BGM_DIR)) return [];
    const exts = new Set(['.mp3', '.ogg', '.flac', '.wav', '.m4a', '.aac', '.webm']);
    return fs
      .readdirSync(LOCAL_BGM_DIR)
      .filter(f => exts.has(path.extname(f).toLowerCase()))
      .map(file => {
        const base = path.basename(file, path.extname(file));
        const parsed = parseBgmTagQuery(base);
        return {
          id: `local_${file}`,
          source: 'local' as const,
          title: parsed.title || base,
          artist: parsed.artist || '本地曲库',
          album: 'data/bgm',
          directUrl: file,
        };
      });
  } catch {
    return [];
  }
}

async function fetchJsonSafe(url: string, timeoutMs = 5500): Promise<any | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json, text/plain, */*',
      },
    });
    if (!res.ok) return null;
    const text = await res.text();
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function searchLuoyue(source: 'netease' | 'tencent', keyword: string): Promise<BgmTrack[]> {
  if (!keyword.trim()) return [];
  const url = `https://luoyue-api-cf.vincentzyu233.cn/v2/music/${source}?word=${encodeURIComponent(keyword.trim())}`;
  const json = await fetchJsonSafe(url, 6000);
  const rows = Array.isArray(json?.data) ? json.data : [];
  return rows.slice(0, 8).map((row: any): BgmTrack => ({
    id: String(source === 'tencent' ? row.mid || row.id || '' : row.id || ''),
    source,
    title: String(row.song || row.name || '').trim(),
    artist: String(row.singer || row.artist || '').trim(),
    album: row.album ? String(row.album).trim() : undefined,
    cover: row.cover ? String(row.cover).replace(/^http:\/\//i, 'https://') : undefined,
    durationText: row.interval ? String(row.interval) : undefined,
  })).filter((t: BgmTrack) => Boolean(t.id && t.title));
}

async function searchGdStudio(keyword: string): Promise<BgmTrack[]> {
  if (!keyword.trim()) return [];
  const url = `https://music-api.gdstudio.xyz/api.php?types=search&source=netease&name=${encodeURIComponent(keyword.trim())}&count=6`;
  const rows = await fetchJsonSafe(url, 3200);
  if (!Array.isArray(rows)) return [];
  return rows
    .slice(0, 6)
    .map((row: any): BgmTrack => ({
      id: String(row.id || ''),
      source: 'netease',
      title: String(row.name || '').trim(),
      artist: Array.isArray(row.artist) ? row.artist.join(' / ') : String(row.artist || '').trim(),
      album: row.album ? String(row.album).trim() : undefined,
    }))
    .filter((t: BgmTrack) => Boolean(t.id && t.title));
}

function normStr(s: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/[\s\-_!！?？.,，。·・()（）\[\]【】'"`~～:：]/g, '');
}

function scoreTrack(
  track: BgmTrack,
  parsedTitle: string,
  cleanTitle: string,
  parsedArtist: string,
  isPokemonContext: boolean,
): number {
  const full = `${track.title} ${track.artist} ${track.album || ''}`;
  if (AUDIOBOOK_NOISE_RE.test(full)) return -200;

  let score = 0;
  const nt = normStr(track.title);
  const na = normStr(track.artist);
  const qt = normStr(parsedTitle);
  const qct = normStr(cleanTitle);
  const qa = normStr(parsedArtist);

  if (qt && nt === qt) score += 120;
  else if (qct && nt === qct) score += 105;
  else if (qt && nt.includes(qt)) score += 85;
  else if (qct && nt.includes(qct)) score += 72;
  else if (qct && qct.includes(nt) && nt.length >= 3) score += 45;

  if (qa && na) {
    if (na === qa) score += 70;
    else if (na.includes(qa) || qa.includes(na)) score += 45;
  }

  // Reward matching any alias keyword for Pokemon OSTs
  if (isPokemonContext && POKEMON_BONUS_RE.test(full)) {
    score += 50;
  }
  // Slightly prefer Netease/local/enls over generic QQ audio matches
  if (track.source === 'local') score += 35;
  if (track.source === 'enls') score += 30;
  if (track.source === 'netease') score += 10;

  // Token overlap bonus for English/multi-word queries
  const tokens = cleanTitle
    .toLowerCase()
    .split(/[\s\-_|/]+/)
    .filter(w => w.length >= 2);
  let hits = 0;
  for (const tok of tokens) {
    if (full.toLowerCase().includes(tok)) hits++;
  }
  score += hits * 14;

  return score;
}

export async function searchBgmTracks(rawQuery: string): Promise<BgmSearchResponse> {
  const { title, cleanTitle, artist } = parseBgmTagQuery(rawQuery);
  const queryText = rawQuery.trim();
  if (!queryText) {
    return { query: '', parsedTitle: '', parsedArtist: '', tracks: [...listLocalBgmTracks(), ...CURATED_POKEMON_TRACKS] };
  }

  const isPokemonContext =
    POKEMON_BONUS_RE.test(queryText) || POKEMON_OST_ALIASES.some(a => a.match.test(queryText));

  // Build deduplicated search phrases
  const searchTerms: string[] = [];
  const pushTerm = (s: string) => {
    const t = s.trim();
    if (t && !searchTerms.includes(t)) searchTerms.push(t);
  };

  if (title && artist) pushTerm(`${title} ${artist}`);
  if (cleanTitle && cleanTitle !== title && artist) pushTerm(`${cleanTitle} ${artist}`);
  if (cleanTitle) pushTerm(cleanTitle);

  // Add Pokémon OST alias queries if matched (e.g. カンナギタウン -> Celestic Town / 神和镇 宝可梦)
  for (const entry of POKEMON_OST_ALIASES) {
    if (entry.match.test(queryText)) {
      for (const q of entry.queries) pushTerm(q);
    }
  }

  // Local + Curated matches first
  const localMatches = listLocalBgmTracks().filter(t => {
    const hay = normStr(`${t.title} ${t.artist}`);
    return hay.includes(normStr(cleanTitle)) || (artist && hay.includes(normStr(artist)));
  });

  const curatedMatches = CURATED_POKEMON_TRACKS.filter(t => {
    const hay = `${t.title} ${t.artist} ${t.album || ''}`.toLowerCase();
    if (normStr(hay).includes(normStr(cleanTitle))) return true;
    for (const entry of POKEMON_OST_ALIASES) {
      if (entry.match.test(queryText) && entry.match.test(hay)) return true;
    }
    return false;
  });

  // Execute parallel online searches (primary terms + alias fallbacks, capped at 5 requests for snappy speed)
  const jobs: Promise<BgmTrack[]>[] = [];
  const primaryTerms = searchTerms.slice(0, 3);
  for (const term of primaryTerms) {
    jobs.push(searchLuoyue('netease', term));
  }
  // Add 1 Tencent query & 1 fast GDStudio query as cross-platform fallbacks
  jobs.push(searchLuoyue('tencent', searchTerms[searchTerms.length > 2 ? 2 : 0] || cleanTitle));
  if (searchTerms.length > 3) {
    jobs.push(searchLuoyue('netease', searchTerms[3]));
  }
  jobs.push(searchGdStudio(cleanTitle));

  const batches = await Promise.all(jobs);
  const merged = [...localMatches, ...curatedMatches, ...batches.flat()];

  // Deduplicate by (source + id) and score
  const byKey = new Map<string, BgmTrack>();
  for (const t of merged) {
    const key = `${t.source}:${t.id}`;
    const sc = scoreTrack(t, title, cleanTitle, artist, isPokemonContext);
    if (sc < -100) continue; // drop audiobooks
    const prev = byKey.get(key);
    if (!prev || sc > (prev.score ?? -999)) {
      byKey.set(key, { ...t, score: sc });
    }
  }

  let ranked = [...byKey.values()].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  // If still completely empty, try one broad fallback query
  if (ranked.length === 0 && artist) {
    const fb = await searchLuoyue('netease', artist);
    ranked = fb
      .map(t => ({ ...t, score: scoreTrack(t, title, cleanTitle, artist, isPokemonContext) }))
      .filter(t => (t.score ?? 0) > -100)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  }

  return {
    query: queryText,
    parsedTitle: title,
    parsedArtist: artist,
    tracks: ranked.slice(0, 12),
  };
}

export async function resolveTrackDirectUrl(track: BgmTrack): Promise<string | null> {
  if (track.source === 'local') {
    const file = path.basename(track.directUrl || track.id.replace(/^local_/, ''));
    const fullPath = path.join(LOCAL_BGM_DIR, file);
    if (fs.existsSync(fullPath)) return `/api/bgm/local/${encodeURIComponent(file)}`;
    return null;
  }
  if (track.source === 'enls' && track.directUrl) {
    return track.directUrl;
  }

  const cacheKey = `${track.source}:${track.id}`;
  const cached = resolvedUrlCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.url;
  }

  let resolved: string | null = null;

  if (track.source === 'netease') {
    // 1. Luoyue Cloudflare Netease (HQ 320k -> Standard fallback)
    for (const q of [4, 2]) {
      const j = await fetchJsonSafe(
        `https://luoyue-api-cf.vincentzyu233.cn/v2/music/netease?id=${encodeURIComponent(track.id)}&quality=${q}`,
        6000,
      );
      if (typeof j?.data?.url === 'string' && /^https?:\/\//i.test(j.data.url)) {
        resolved = j.data.url;
        break;
      }
    }

    // 2. Fallback: Meting Injahow redirect URL
    if (!resolved) {
      try {
        const res = await fetch(
          `https://api.injahow.cn/meting/?server=netease&type=url&id=${encodeURIComponent(track.id)}`,
          { redirect: 'manual', signal: AbortSignal.timeout(5500), headers: { 'User-Agent': 'Mozilla/5.0' } },
        );
        const loc = res.headers.get('location');
        if (loc && /^https?:\/\//i.test(loc) && !/\/404/i.test(loc)) {
          resolved = loc;
        }
      } catch {
        // ignore
      }
    }

    // 3. Fallback: Netease public outer url (works for non-VIP tracks)
    if (!resolved) {
      try {
        const probe = `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(track.id)}.mp3`;
        const res = await fetch(probe, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
        const loc = res.headers.get('location');
        if (loc && /^https?:\/\//i.test(loc) && !/\/404/i.test(loc)) {
          resolved = loc;
        }
      } catch {
        // ignore
      }
    }
  } else if (track.source === 'tencent') {
    for (const q of [4, 2]) {
      const param = /^\d+$/.test(track.id) ? `id=${encodeURIComponent(track.id)}` : `mid=${encodeURIComponent(track.id)}`;
      const j = await fetchJsonSafe(
        `https://luoyue-api-cf.vincentzyu233.cn/v2/music/tencent?${param}&quality=${q}`,
        6000,
      );
      if (typeof j?.data?.url === 'string' && /^https?:\/\//i.test(j.data.url)) {
        resolved = j.data.url;
        break;
      }
    }
  }

  if (resolved) {
    resolvedUrlCache.set(cacheKey, { url: resolved, expiresAt: Date.now() + 12 * 60 * 1000 });
  }
  return resolved;
}

export function buildProxyStreamUrl(directUrl: string): string {
  if (directUrl.startsWith('/api/bgm/')) return directUrl;
  return `/api/bgm/stream?url=${encodeURIComponent(directUrl)}`;
}

export async function resolveBgmForPlay(opts: { query?: string; track?: BgmTrack }): Promise<BgmResolveResponse> {
  if (opts.track) {
    const direct = await resolveTrackDirectUrl(opts.track);
    return {
      query: opts.query || `${opts.track.title} | ${opts.track.artist}`,
      parsedTitle: opts.track.title,
      parsedArtist: opts.track.artist,
      tracks: [opts.track],
      selected: direct ? opts.track : null,
      streamUrl: direct ? buildProxyStreamUrl(direct) : null,
      note: direct ? undefined : '该版本暂时无法获取可播放音频流，请切换其他候选版本',
    };
  }

  const searchRes = await searchBgmTracks(opts.query || '');
  // Try top 4 ranked candidates until one yields a real playable URL
  for (const cand of searchRes.tracks.slice(0, 4)) {
    const direct = await resolveTrackDirectUrl(cand);
    if (direct) {
      return {
        ...searchRes,
        selected: cand,
        streamUrl: buildProxyStreamUrl(direct),
      };
    }
  }

  return {
    ...searchRes,
    selected: null,
    streamUrl: null,
    note: searchRes.tracks.length > 0 ? '候选曲目均暂时无可用直链，可尝试手动换词搜索' : '未检索到匹配曲目，可尝试输入英文/中文曲名手动搜索',
  };
}
