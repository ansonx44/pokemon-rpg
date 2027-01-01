import React, { useEffect, useRef, useState } from 'react';
import {
  Smartphone,
  QrCode,
  RefreshCw,
  Copy,
  Download,
  Upload,
  ShieldAlert,
  ArrowLeftRight,
  Wifi,
  WifiOff,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import type {
  LanShareStatus,
  SyncBundleV1,
  SyncConflictStrategy,
  SyncExportOptions,
  SyncMergeReport,
} from '@shared/types';
import { api } from '../api';
import { useAppStore } from '../store';
import { sfx } from '../utils/sfx';
import { isMobileStandaloneMode } from '../utils/mobile-runtime';

const DEFAULT_OPTS: SyncExportOptions = {
  includeSaves: true,
  includePersonas: true,
  includeHome: true,
  includeDiy: true,
  includeWorldbook: true,
  includeArenaTeams: true,
  includeUiPrefs: true,
  includeApiKeys: false,
  includePrivatePresets: false,
  includeIllustrations: false,
};

const CORE_OPTION_LABELS: { key: keyof SyncExportOptions; label: string }[] = [
  { key: 'includeSaves', label: '冒险存档与剧情记录' },
  { key: 'includePersonas', label: '训练家玩家档案' },
  { key: 'includeHome', label: '宝可梦云仓 (HOME)' },
  { key: 'includeDiy', label: 'DIY 工坊（角色/宝可梦/招式/特性/道具）' },
  { key: 'includeWorldbook', label: '世界书启用覆盖与自定义条目' },
  { key: 'includeArenaTeams', label: '独立对战版自建队伍' },
  { key: 'includeUiPrefs', label: 'UI 主题、正文字号与音乐盒开关' },
];

export const MobileSyncPanel: React.FC = () => {
  const {
    refreshAfterExternalSync,
    showToast,
  } = useAppStore();

  const [lanStatus, setLanStatus] = useState<LanShareStatus | null>(null);
  const [lanBusy, setLanBusy] = useState(false);
  const [lanError, setLanError] = useState<string | null>(null);
  const [lastLanNotice, setLastLanNotice] = useState<{
    revision: number;
    at: string;
    sourceDevice: string;
    summaryText: string;
  } | null>(null);

  const [opts, setOpts] = useState<SyncExportOptions>(DEFAULT_OPTS);
  const [strategy, setStrategy] = useState<SyncConflictStrategy>('latest');
  const [exportBusy, setExportBusy] = useState(false);
  const [exportedInfo, setExportedInfo] = useState<{
    fileName: string;
    displayPath: string;
    sizeBytes: number;
    jsonText: string;
  } | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [lastReport, setLastReport] = useState<SyncMergeReport | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');

  const [remoteUrl, setRemoteUrl] = useState(() => {
    try {
      return window.localStorage.getItem('pokemon_rpg_last_lan_url') || '';
    } catch {
      return '';
    }
  });
  const [remotePin, setRemotePin] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [remoteReport, setRemoteReport] = useState<SyncMergeReport | null>(null);
  const isMobileApp = isMobileStandaloneMode();

  const fetchLanStatus = async () => {
    try {
      const [s, rev] = await Promise.all([
        api.getLanStatus(),
        api.getSyncRevision().catch(() => null),
      ]);
      setLanStatus(s);
      if (rev?.lastNotice) setLastLanNotice(rev.lastNotice);
      setLanError(null);
    } catch (err: any) {
      setLanError(err?.message || '无法读取局域网状态');
    }
  };

  useEffect(() => {
    void fetchLanStatus();
  }, []);

  const afterSyncRefresh = async () => {
    await refreshAfterExternalSync();
  };

  const handleToggleLan = async (enabled: boolean) => {
    setLanBusy(true);
    try {
      const s = await api.toggleLanShare({ enabled });
      setLanStatus(s);
      setLanError(null);
      sfx.play(enabled ? 'confirm' : 'click');
      showToast(enabled ? '📱 局域网直连已开启！用手机扫码或打开地址即可游玩' : '已关闭局域网直连服务');
    } catch (err: any) {
      setLanError(err?.message || '切换失败');
      showToast(`切换局域网服务失败：${err?.message || err}`);
    } finally {
      setLanBusy(false);
    }
  };

  const handleSwitchIp = async (ip: string) => {
    setLanBusy(true);
    try {
      const s = await api.toggleLanShare({ selectedIp: ip });
      setLanStatus(s);
      sfx.play('click');
    } catch (err: any) {
      showToast(`切换网卡失败：${err?.message || err}`);
    } finally {
      setLanBusy(false);
    }
  };

  const handleRotatePin = async () => {
    setLanBusy(true);
    try {
      const s = await api.toggleLanShare({ rotatePin: true });
      setLanStatus(s);
      sfx.play('click');
      showToast('已刷新 6 位配对码与扫码令牌（旧链接已失效）');
    } catch (err: any) {
      showToast(`刷新配对码失败：${err?.message || err}`);
    } finally {
      setLanBusy(false);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      sfx.play('click');
      showToast(`已复制${label}`);
    } catch {
      showToast('复制失败，请手动选中复制');
    }
  };

  const toggleOpt = (key: keyof SyncExportOptions) => {
    setOpts(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const getNativeFilePlugin = () => {
    const cap = (globalThis as any).Capacitor;
    return cap?.isNativePlatform?.() ? cap?.Plugins?.LocalFilePicker : null;
  };

  const handleExportBundle = async () => {
    setExportBusy(true);
    try {
      const bundle = await api.exportSyncBundle(opts);
      const jsonText = JSON.stringify(bundle);
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      const fileName = `pokemon-rpg-sync-${stamp}.json`;
      const sizeBytes = new Blob([jsonText]).size;

      const nativePlugin = getNativeFilePlugin();
      if (nativePlugin && typeof nativePlugin.saveToDownloads === 'function') {
        const res = (await nativePlugin.saveToDownloads({ fileName, text: jsonText })) as {
          ok?: boolean;
          fileName?: string;
          displayPath?: string;
          size?: number;
        };
        const displayPath = res?.displayPath || `内部存储 / Download / PokemonRPG / ${fileName}`;
        setExportedInfo({
          fileName: res?.fileName || fileName,
          displayPath,
          sizeBytes: res?.size || sizeBytes,
          jsonText,
        });
        sfx.play('confirm');
        showToast(`📦 已保存到手机：${displayPath}`);
        return;
      }

      // Desktop / standard browser fallback
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      setExportedInfo({
        fileName,
        displayPath: `浏览器/系统默认下载目录 / ${fileName}`,
        sizeBytes,
        jsonText,
      });
      sfx.play('confirm');
      const extras: string[] = [];
      if (opts.includeApiKeys) extras.push('含API密钥');
      if (opts.includePrivatePresets) extras.push('含私有预设');
      if (opts.includeIllustrations) extras.push('含插图原图');
      showToast(`📦 已导出整库同步包${extras.length ? `（${extras.join('、')}）` : '（纯净不含密钥/私有预设）'}`);
    } catch (err: any) {
      showToast(`导出同步包失败：${err?.message || err}`);
    } finally {
      setExportBusy(false);
    }
  };

  const handleSaveAsPicker = async () => {
    if (!exportedInfo) return;
    const nativePlugin = getNativeFilePlugin();
    if (!nativePlugin || typeof nativePlugin.saveDocumentPicker !== 'function') {
      showToast('仅 Android 客户端支持调用系统「另存为」选择器');
      return;
    }
    try {
      const res = (await nativePlugin.saveDocumentPicker({
        fileName: exportedInfo.fileName,
        text: exportedInfo.jsonText,
      })) as { canceled?: boolean; displayPath?: string };
      if (res?.canceled) return;
      setExportedInfo(prev => (prev ? { ...prev, displayPath: res?.displayPath || prev.displayPath } : prev));
      sfx.play('confirm');
      showToast(`📁 ${res?.displayPath || '已另存到指定位置！'}`);
    } catch (err: any) {
      showToast(`另存为失败：${err?.message || err}`);
    }
  };

  const handleShareExported = async () => {
    if (!exportedInfo) return;
    const nativePlugin = getNativeFilePlugin();
    if (nativePlugin && typeof nativePlugin.shareJsonFile === 'function') {
      try {
        await nativePlugin.shareJsonFile({
          fileName: exportedInfo.fileName,
          text: exportedInfo.jsonText,
        });
        return;
      } catch (err: any) {
        showToast(`调用系统分享失败：${err?.message || err}`);
        return;
      }
    }
    await handleCopyText(exportedInfo.jsonText, '同步包 JSON');
  };

  const readFileAsUtf8 = async (file: File): Promise<string> => {
    let text = '';
    try {
      text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(reader.error || new Error('FileReader 读取失败'));
        reader.readAsText(file, 'utf-8');
      });
    } catch {
      text = '';
    }
    if (!text) {
      try {
        text = await file.text();
      } catch {
        text = '';
      }
    }
    text = text.replace(/^\uFEFF/, '');
    if (!text.trim()) {
      throw new Error(`读取到的文件内容为空（${file.name || '未命名文件'}，${file.size || 0} 字节），请确认文件已完整下载到手机本地后重试`);
    }
    return text;
  };

  const applyImportedJsonText = async (rawText: string, fileLabel: string, byteSize?: number) => {
    const cleaned = rawText.replace(/^\uFEFF/, '');
    if (!cleaned.trim()) {
      const sizeInfo = typeof byteSize === 'number' ? `，实际大小 ${byteSize} 字节` : '';
      throw new Error(
        `该文件在手机上的内容为空（${fileLabel}${sizeInfo}），很可能是下载没完成或客户端保存成了空文件，请重新保存原文件（正常约 1.4 MB）后再试`,
      );
    }
    const parsed = JSON.parse(cleaned) as SyncBundleV1;
    const effectiveApplyOpts: SyncExportOptions = {
      ...opts,
      includePrivatePresets: opts.includePrivatePresets || Boolean(parsed.privatePresets),
      includeApiKeys: opts.includeApiKeys || Boolean(parsed.apiKeys),
      includeIllustrations:
        opts.includeIllustrations || Boolean(parsed.illustrations && Object.keys(parsed.illustrations).length > 0),
    };
    const report = await api.importSyncBundle({
      bundle: parsed,
      strategy,
      applyOptions: effectiveApplyOpts,
    });
    setLastReport(report);
    await afterSyncRefresh();
    await fetchLanStatus();
    sfx.play('confirm');
    showToast(`✅ 同步包合并完成：${report.summaryText}`);
  };

  const handleImportBundleClick = async () => {
    const cap = (globalThis as any).Capacitor;
    const nativePicker = cap?.isNativePlatform?.() ? cap?.Plugins?.LocalFilePicker : null;
    if (nativePicker && typeof nativePicker.pickJsonText === 'function') {
      setImportBusy(true);
      try {
        const res = (await nativePicker.pickJsonText()) as {
          canceled?: boolean;
          name?: string;
          size?: number;
          text?: string;
        };
        if (res?.canceled) return;
        await applyImportedJsonText(res?.text || '', res?.name || 'sync.json', res?.size);
        return;
      } catch (err: any) {
        showToast(`导入同步包失败：${err?.message || err}`);
        return;
      } finally {
        setImportBusy(false);
      }
    }
    importInputRef.current?.click();
  };

  const handleImportBundleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) return;
    setImportBusy(true);
    try {
      const rawText = await readFileAsUtf8(file);
      await applyImportedJsonText(rawText, file.name || 'sync.json', file.size);
    } catch (err: any) {
      showToast(`导入同步包失败：${err?.message || err}`);
    } finally {
      inputEl.value = '';
      setImportBusy(false);
    }
  };

  const handleImportPastedJson = async () => {
    if (!pasteDraft.trim()) {
      showToast('请先粘贴同步包 JSON 内容');
      return;
    }
    setImportBusy(true);
    try {
      await applyImportedJsonText(pasteDraft, '粘贴文本', pasteDraft.length);
      setPasteDraft('');
      setPasteOpen(false);
    } catch (err: any) {
      showToast(`粘贴导入失败：${err?.message || err}`);
    } finally {
      setImportBusy(false);
    }
  };

  const handleRemoteExchange = async (
    direction: 'bidirectional' | 'push_to_remote' | 'pull_from_remote' = 'bidirectional',
  ) => {
    const trimmedUrl = remoteUrl.trim();
    const trimmedPin = remotePin.trim();
    const hasUrlToken = /[?&](?:pairToken|pair)=[^&]+/i.test(trimmedUrl);
    if (!trimmedUrl || (!trimmedPin && !hasUrlToken)) {
      showToast('请先填写对端局域网地址与 6 位配对码（或直接粘贴含 ?pairToken= 的完整网址）');
      return;
    }
    try {
      window.localStorage.setItem('pokemon_rpg_last_lan_url', trimmedUrl);
    } catch {
      // ignore
    }
    setSyncBusy(true);
    try {
      const res = await api.remoteExchangeSync({
        remoteUrl: trimmedUrl,
        pin: trimmedPin,
        strategy,
        options: opts,
        direction,
      });
      setLastReport(res.localReport);
      setRemoteReport(res.remoteReport);
      await afterSyncRefresh();
      await fetchLanStatus();
      sfx.play('confirm');
      const modeLabel =
        direction === 'push_to_remote'
          ? '已以本机为准推送到对端'
          : direction === 'pull_from_remote'
            ? '已从对端拉取覆盖本机'
            : '双端智能同步完成';
      showToast(`🔄 ${modeLabel}！本机：${res.localReport.summaryText}`);
    } catch (err: any) {
      let msg = err?.message || String(err);
      if (typeof msg === 'string' && msg.trim().startsWith('{')) {
        try {
          const parsedErr = JSON.parse(msg);
          if (parsedErr?.error) msg = String(parsedErr.error);
        } catch {
          // keep raw
        }
      }
      showToast(`双端同步失败：${msg}`);
    } finally {
      setSyncBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Card 1: LAN Share QR Direct Play (PC Host only; hidden inside standalone Android APK) */}
      {isMobileApp ? (
        <div className="card" style={{ padding: 14, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
          📱 当前正在运行 <strong>Android 独立离线版</strong>（全部存档、图鉴与 <code>@pkmn/sim</code> 战斗引擎均保存在本机）。
          回到电脑旁同一 Wi-Fi 后，在电脑端打开「手机与同步 → 开启局域网直连」，把地址与 6 位配对码填到下方即可一键双向同步；出门在外也可直接导入/导出整库 <code>.json</code> 同步包。
        </div>
      ) : (
      <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 900, fontSize: 15 }}>
              <Smartphone size={17} color="var(--accent)" />
              <span>Android 手机局域网扫码直连（第一期）</span>
              <span className="tag-badge" style={{ fontSize: 11 }}>
                {lanStatus?.enabled ? '● 运行中' : '○ 未开启'}
              </span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
              电脑和手机连同一个 Wi-Fi，扫码即可直接用手机竖屏游玩当前存档、触发双打战斗与生图；无需安装任何额外软件，也可在浏览器菜单点「添加到主屏幕」像 App 一样打开。
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {lanStatus?.enabled && (
              <button type="button" className="btn" disabled={lanBusy} onClick={handleRotatePin}>
                <RefreshCw size={14} /> 刷新配对码
              </button>
            )}
            <button
              type="button"
              className={`btn ${lanStatus?.enabled ? 'btn-danger' : 'btn-primary'}`}
              disabled={lanBusy}
              onClick={() => handleToggleLan(!lanStatus?.enabled)}
            >
              {lanBusy ? <Loader2 size={14} className="spin" /> : lanStatus?.enabled ? <WifiOff size={14} /> : <Wifi size={14} />}
              {lanStatus?.enabled ? '关闭局域网直连' : '开启局域网直连'}
            </button>
          </div>
        </div>

        {lanError && (
          <div style={{ fontSize: 12, color: 'var(--danger)' }}>状态异常：{lanError}</div>
        )}

        {lanStatus?.enabled ? (
          <div className="mobile-sync-qr-grid">
            <div className="mobile-sync-qr-box">
              {lanStatus.qrSvgDataUrl ? (
                <img
                  src={lanStatus.qrSvgDataUrl}
                  alt="手机扫码直连二维码"
                  style={{ width: 184, height: 184, borderRadius: 10, background: '#fff', padding: 6 }}
                />
              ) : (
                <QrCode size={64} />
              )}
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', textAlign: 'center' }}>
                手机相机 / 浏览器扫码直连
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minWidth: 240 }}>
              {lanStatus.ips.length > 1 && (
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    选择局域网网卡 IP（如果手机连不上，请换另一个）：
                  </div>
                  <select
                    className="input"
                    value={lanStatus.selectedIp}
                    onChange={e => handleSwitchIp(e.target.value)}
                  >
                    {lanStatus.ips.map(ip => (
                      <option key={`${ip.name}_${ip.address}`} value={ip.address}>
                        {ip.address} ({ip.name}{ip.isVirtual ? ' · 虚拟网卡' : ''})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>直连地址（含自动配对令牌）：</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input className="input" readOnly value={lanStatus.url} style={{ flex: 1, fontSize: 12 }} />
                  <button type="button" className="btn" onClick={() => handleCopyText(lanStatus.url, '直连地址')}>
                    <Copy size={13} /> 复制
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>6 位数字配对码（手动输入备用）：</div>
                <strong
                  style={{
                    fontSize: 22,
                    letterSpacing: 4,
                    padding: '4px 12px',
                    borderRadius: 8,
                    background: 'var(--bg-panel)',
                    border: '1px solid var(--accent)',
                    color: 'var(--accent)',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {lanStatus.pin}
                </strong>
                <button type="button" className="btn" onClick={() => handleCopyText(lanStatus.pin, '配对码')}>
                  <Copy size={13} /> 复制
                </button>
              </div>

              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                💡 首次开启若 Windows 弹出「防火墙是否允许访问」，请勾选<strong>专用网络</strong>并允许。手机同步完成后，本机界面会在 3 秒内自动热刷新最新存档与人设。
              </div>
              {lastLanNotice && (
                <div style={{ fontSize: 11.5, padding: '6px 10px', borderRadius: 8, background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.35)' }}>
                  📲 最近收到同步（{new Date(lastLanNotice.at).toLocaleTimeString()} · {lastLanNotice.sourceDevice}）：{lastLanNotice.summaryText}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '10px 12px', borderRadius: 8, background: 'var(--bg-panel)', border: '1px dashed var(--border-color)' }}>
            默认处于关闭状态以保护隐私（仅本机 <code>127.0.0.1</code> 可访问）。需要用手机游玩或与另一台设备局域网同步时，点击上方「开启局域网直连」即可生成专属二维码与一次性配对码。
          </div>
        )}
      </div>
      )}

      {/* Card 2: Export / Import Sync Bundle with Optional Sensitive Toggles */}
      <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontWeight: 900, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Download size={16} color="var(--gold)" /> 整库同步包导出 / 导入（可选敏感项开关）
          </div>
          {lanStatus?.stats && (
            <span className="tag-badge" style={{ fontSize: 11 }}>
              存档 {lanStatus.stats.saves} · 档案 {lanStatus.stats.personas} · 云仓 {lanStatus.stats.home} · DIY {lanStatus.stats.diyTotal} · 插图 {lanStatus.stats.illustrations}
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
          {CORE_OPTION_LABELS.map(item => (
            <label
              key={item.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 10px',
                borderRadius: 8,
                background: 'var(--bg-panel)',
                border: '1px solid var(--border-color)',
                fontSize: 12.5,
                cursor: 'pointer',
              }}
            >
              <input type="checkbox" checked={opts[item.key]} onChange={() => toggleOpt(item.key)} />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        {/* Sensitive / Large Opt-in Toggles */}
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            border: '1px solid rgba(245, 158, 11, 0.45)',
            background: 'rgba(245, 158, 11, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, color: 'var(--gold)' }}>
            <ShieldAlert size={14} /> 以下敏感与大文件项默认关闭（按需勾选才导出/导入/同步）
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input type="checkbox" checked={opts.includeApiKeys} onChange={() => toggleOpt('includeApiKeys')} />
              <span>🔑 包含 AI 接口配置与 API Key（含 OpenAI / Google / Vertex / Claude / NAI Token）</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={opts.includePrivatePresets}
                onChange={() => toggleOpt('includePrivatePresets')}
              />
              <span>📜 包含私有剧情预设包与生图画风 / 上下文预设（不含 API Key）</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={opts.includeIllustrations}
                onChange={() => toggleOpt('includeIllustrations')}
              />
              <span>🖼️ 包含本地剧情插图原图（文件体积较大，上限 48MB）</span>
            </label>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span style={{ color: 'var(--text-secondary)' }}>合并策略：</span>
            <select
              className="input"
              style={{ width: 'auto', padding: '5px 8px', fontSize: 12 }}
              value={strategy}
              onChange={e => setStrategy(e.target.value as SyncConflictStrategy)}
            >
              <option value="latest">按进度与最新时间合并（推荐 · 保留楼层更多）</option>
              <option value="keep_both">冲突存档自动保留副本（最稳）</option>
              <option value="overwrite_local">以导入/对端为准强制覆盖本地</option>
            </select>
          </div>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            覆盖前自动备份至 data/saves/.sync-backups
          </span>
          <div style={{ flex: 1 }} />
          <button type="button" className="btn btn-primary" disabled={exportBusy} onClick={handleExportBundle}>
            {exportBusy ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
            导出整库同步包 (.json)
          </button>
          <button
            type="button"
            className="btn"
            disabled={importBusy}
            onClick={() => void handleImportBundleClick()}
          >
            {importBusy ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
            导入同步包合并
          </button>
          <button
            type="button"
            className="btn"
            disabled={importBusy}
            onClick={() => setPasteOpen(v => !v)}
          >
            📋 {pasteOpen ? '收起粘贴导入' : '粘贴 JSON 导入'}
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json,text/plain,*/*"
            style={{ display: 'none' }}
            onChange={handleImportBundleFile}
          />
        </div>

        {exportedInfo && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(16, 185, 129, 0.42)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#10b981' }}>
              <CheckCircle2 size={15} />
              <span>同步包已保存（{(exportedInfo.sizeBytes / 1024 / 1024).toFixed(2)} MB）</span>
            </div>
            <div style={{ wordBreak: 'break-all', color: 'var(--text-primary)' }}>
              <strong>保存位置：</strong>
              <code>{exportedInfo.displayPath}</code>
            </div>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
              {isMobileApp && (
                <>
                  <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 11.5 }} onClick={() => void handleShareExported()}>
                    📤 分享到微信 / QQ / 电脑
                  </button>
                  <button type="button" className="btn" style={{ padding: '5px 10px', fontSize: 11.5 }} onClick={() => void handleSaveAsPicker()}>
                    📁 另存为到指定文件夹
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn"
                style={{ padding: '5px 10px', fontSize: 11.5 }}
                onClick={() => void handleCopyText(exportedInfo.jsonText, '同步包 JSON')}
              >
                <Copy size={12} /> 复制完整 JSON
              </button>
            </div>
          </div>
        )}

        {pasteOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10, borderRadius: 8, background: 'var(--bg-panel)', border: '1px dashed var(--border-color)' }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              如果手机文件管理器选文件读到 0 字节，可直接把同步包内容复制粘贴到下面导入：
            </div>
            <textarea
              className="input"
              rows={5}
              placeholder='粘贴以 {"schemaVersion":1,... 开头的同步包 JSON'
              value={pasteDraft}
              onChange={e => setPasteDraft(e.target.value)}
              style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setPasteOpen(false)}>取消</button>
              <button type="button" className="btn btn-primary" disabled={importBusy || !pasteDraft.trim()} onClick={() => void handleImportPastedJson()}>
                立即解析并合并
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Card 3: Dual-End LAN Bidirectional Sync */}
      <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontWeight: 900, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
          <ArrowLeftRight size={16} color="var(--accent)" /> 双端局域网一键双向同步
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          输入另一台电脑（或后续独立 Android APK）显示的局域网地址与 6 位配对码，自动按上方勾选项与合并策略完成双向对齐，无需网盘和第三方服务器。
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            className="input"
            style={{ flex: 2, minWidth: 200 }}
            placeholder="对端地址（支持直接粘贴带 ?pairToken= 的完整网址）"
            value={remoteUrl}
            onChange={e => setRemoteUrl(e.target.value)}
          />
          <input
            className="input"
            style={{ width: 170 }}
            placeholder="6 位配对码（网址含 token 可留空）"
            maxLength={6}
            value={remotePin}
            onChange={e => setRemotePin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <button type="button" className="btn btn-gold" disabled={syncBusy} onClick={() => void handleRemoteExchange('bidirectional')}>
            {syncBusy ? <Loader2 size={14} className="spin" /> : <ArrowLeftRight size={14} />}
            双向智能同步
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ fontSize: 12, padding: '5px 11px' }}
            disabled={syncBusy}
            title="强制将本机存档与勾选项推送覆盖对端（对端覆盖前自动备份到 .sync-backups）"
            onClick={() => void handleRemoteExchange('push_to_remote')}
          >
            ⬆️ 以本机为准推给对端
          </button>
          <button
            type="button"
            className="btn"
            style={{ fontSize: 12, padding: '5px 11px' }}
            disabled={syncBusy}
            title="强制从对端拉取最新存档覆盖本机（本机覆盖前自动备份到 .sync-backups）"
            onClick={() => void handleRemoteExchange('pull_from_remote')}
          >
            ⬇️ 从对端拉取覆盖本机
          </button>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            提示：若你在某台设备删楼重打过，建议直接点上方单向强制推/拉，双方均会自动备份旧档防丢。
          </span>
        </div>

        {(lastReport || remoteReport) && (
          <div
            style={{
              marginTop: 4,
              padding: '9px 12px',
              borderRadius: 8,
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              fontSize: 12,
              lineHeight: 1.6,
            }}
          >
            {lastReport && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} color="#10b981" />
                <span><strong>本机合并结果：</strong>{lastReport.summaryText}</span>
              </div>
            )}
            {remoteReport && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                <CheckCircle2 size={14} color="#10b981" />
                <span><strong>对端合并结果：</strong>{remoteReport.summaryText}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
