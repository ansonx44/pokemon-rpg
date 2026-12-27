"""
Import & sanitize assets from Card 14.5 PNG and Utaha 1029 preset JSON.
Set CARD_PNG_PATH / UTAHA_JSON_PATH environment variables before running.
Outputs clean structured JSON files into <repo>/data/world and <repo>/data/presets.
"""
import base64
import json
import os
import re
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CARD_PNG = os.environ.get('CARD_PNG_PATH', os.path.join(ROOT, 'card145.png'))
UTAHA_JSON = os.environ.get('UTAHA_JSON_PATH', os.path.join(ROOT, 'utaha_1029.json'))
WORLD_DIR = os.path.join(ROOT, 'data', 'world')
PRESET_DIR = os.path.join(ROOT, 'data', 'presets')
os.makedirs(WORLD_DIR, exist_ok=True)
os.makedirs(PRESET_DIR, exist_ok=True)


def extract_png_card(png_path: str) -> dict:
    with open(png_path, 'rb') as f:
        assert f.read(8) == b'\x89PNG\r\n\x1a\n'
        chunks = {}
        while True:
            hdr = f.read(8)
            if len(hdr) < 8:
                break
            length, ctype = struct.unpack('>I4s', hdr)
            data = f.read(length)
            f.read(4)
            ct = ctype.decode('latin1')
            if ct == 'tEXt':
                k, v = data.split(b'\x00', 1)
                chunks[k.decode('latin1')] = v.decode('latin1')
            elif ct == 'iTXt':
                k, rest = data.split(b'\x00', 1)
                comp = rest[0]
                rest = rest[2:]
                _, rest = rest.split(b'\x00', 1)
                _, text = rest.split(b'\x00', 1)
                if comp:
                    text = zlib.decompress(text)
                chunks[k.decode('latin1')] = text.decode('utf-8', errors='replace')
            elif ct == 'zTXt':
                k, rest = data.split(b'\x00', 1)
                chunks[k.decode('latin1')] = zlib.decompress(rest[1:]).decode('utf-8', errors='replace')
    key = 'ccv3' if 'ccv3' in chunks else 'chara'
    return json.loads(base64.b64decode(chunks[key]).decode('utf-8'))


REGION_TAGS = ['关都', '城都', '丰缘', '神奥', '合众', '卡洛斯', '阿罗拉', '伽勒尔', '帕底亚', '橘子群岛', '欧雷', '菲欧雷', '阿尔米亚', '奥卜利比亚']


def detect_region(text: str, keys: list[str]) -> str:
    joined = text + ' ' + ' '.join(keys)
    for r in REGION_TAGS:
        if r in joined:
            return r
    return '跨地区/其他'


def detect_role_tier(comment: str, content: str) -> str:
    blob = comment + '\n' + content[:200]
    if '冠军' in blob:
        return '冠军'
    if '四天王' in blob or '天王' in blob:
        return '天王'
    if '馆主' in blob or '道馆' in blob or '岛屿之王' in blob or '岛屿女王' in blob or '队长' in blob:
        return '馆主'
    if '劲敌' in blob:
        return '劲敌'
    if any(x in blob for x in ['火箭队', '银河队', '熔岩队', '海洋队', '等离子队', '闪焰队', '骷髅队', '天星队', '探索者队', '干部', '首领', '老大']):
        return '反派/组织'
    if '博士' in blob or '老师' in blob or '校长' in blob:
        return '学者/导师'
    return '重要人物'


def clean_name(comment: str) -> str:
    s = re.sub(r'^[\[【](?:角色|人物|地区|地点|势力)[\]】]\s*[:：]?\s*', '', comment.strip())
    s = re.sub(r'[（(][^）)]*[）)]\s*$', '', s).strip()
    return s


def run():
    card = extract_png_card(CARD_PNG)
    d = card['data']
    entries = d.get('character_book', {}).get('entries', [])
    if isinstance(entries, dict):
        entries = list(entries.values())

    regions = []
    locations = []
    factions = []
    characters = []
    mechanics = []
    clean_entries = []

    skipped_acu = 0
    for idx, e in enumerate(entries):
        comment = (e.get('comment') or '').strip()
        if comment.startswith('TavernDB-ACU'):
            skipped_acu += 1
            continue

        content = (e.get('content') or '').strip()
        keys = [str(k).strip() for k in (e.get('keys') or []) if str(k).strip()]
        enabled = bool(e.get('enabled', not e.get('disable', False)))
        constant = bool(e.get('constant', False))
        order = int(e.get('insertion_order', e.get('order', 100)) or 100)
        has_ejs = '<%' in content

        base_entry = {
            'id': f'wb_{idx}',
            'comment': comment,
            'keys': keys,
            'enabled': enabled,
            'constant': constant,
            'order': order,
            'hasEjs': has_ejs,
            'content': content,
        }
        clean_entries.append(base_entry)

        if comment.startswith('[地区]'):
            rname = clean_name(comment)
            regions.append({
                'id': f'region_{len(regions)+1}',
                'name': rname,
                'title': comment,
                'keys': keys,
                'summary': content[:220].replace('\n', ' '),
                'content': content,
            })
        elif comment.startswith('[地点]'):
            locations.append({
                'id': f'loc_{len(locations)+1}',
                'name': clean_name(comment),
                'title': comment,
                'region': detect_region(comment + content[:120], keys),
                'keys': keys,
                'content': content,
            })
        elif comment.startswith('[势力]'):
            factions.append({
                'id': f'fac_{len(factions)+1}',
                'name': clean_name(comment),
                'title': comment,
                'region': detect_region(comment + content[:160], keys),
                'keys': keys,
                'content': content,
            })
        elif comment.startswith(('[角色]', '[人物]', '【角色', '[人物】')) or comment in ('碧蓝', '青绿（关都常青）'):
            cname = clean_name(comment)
            subtitle_m = re.search(r'[（(]([^）)]+)[）)]', comment)
            characters.append({
                'id': f'char_{len(characters)+1}',
                'name': cname,
                'subtitle': subtitle_m.group(1) if subtitle_m else '',
                'title': comment,
                'region': detect_region(comment + ' ' + content[:120], keys),
                'tier': detect_role_tier(comment, content),
                'keys': keys,
                'content': content,
            })
        else:
            mechanics.append(base_entry)

    # Extract slug -> CN name map from tavern_helper script 变量触发世界书@弦九
    cn_name_map = {}
    for s in d.get('extensions', {}).get('tavern_helper', {}).get('scripts', []):
        if '变量触发世界书' in (s.get('name') or ''):
            m = re.search(r'const\s+NAME_MAP\s*=\s*(\{[\s\S]*?\});', s.get('content', ''))
            if m:
                try:
                    cn_name_map = json.loads(m.group(1))
                except Exception as ex:
                    print('NAME_MAP parse warning:', ex)

    # Extract canonical auras table from [机制] 气场 for built-in battle engine presets
    aura_entry = next((m for m in mechanics if m['comment'] == '[机制] 气场'), None)
    partner_entry = next((m for m in mechanics if m['comment'] == '[机制] 搭档与机制'), None)

    with open(os.path.join(WORLD_DIR, 'regions.json'), 'w', encoding='utf-8') as f:
        json.dump({'regions': regions, 'specialLocations': locations}, f, ensure_ascii=False, indent=2)
    with open(os.path.join(WORLD_DIR, 'characters.json'), 'w', encoding='utf-8') as f:
        json.dump(characters, f, ensure_ascii=False, indent=2)
    with open(os.path.join(WORLD_DIR, 'factions.json'), 'w', encoding='utf-8') as f:
        json.dump(factions, f, ensure_ascii=False, indent=2)
    with open(os.path.join(WORLD_DIR, 'mechanics.json'), 'w', encoding='utf-8') as f:
        json.dump(mechanics, f, ensure_ascii=False, indent=2)
    with open(os.path.join(WORLD_DIR, 'clean_worldbook.json'), 'w', encoding='utf-8') as f:
        json.dump({
            'sourceCard': d.get('name', '宝可梦战斗爽14.5'),
            'description': d.get('description', ''),
            'entries': clean_entries,
        }, f, ensure_ascii=False, indent=2)
    with open(os.path.join(WORLD_DIR, 'card_cn_slug_map.json'), 'w', encoding='utf-8') as f:
        json.dump(cn_name_map, f, ensure_ascii=False, indent=2)

    print(f'[Card 14.5] Skipped ACU={skipped_acu} | Regions={len(regions)} | Locations={len(locations)} | Factions={len(factions)} | Chars={len(characters)} | Mechanics={len(mechanics)} | CN slug map={len(cn_name_map)}')

    # Import Utaha_1029 preset
    if os.path.exists(UTAHA_JSON):
        with open(UTAHA_JSON, 'r', encoding='utf-8') as f:
            preset = json.load(f)
        orders = preset.get('prompt_order', [])
        active = next((o.get('order', []) for o in orders if o.get('character_id') == 100001), orders[-1].get('order', []) if orders else [])
        pmap = {p['identifier']: p for p in preset.get('prompts', [])}

        # Curated essential modules for Pokemon RPG (keeping full raw import too)
        ordered_prompts = []
        for idx, item in enumerate(active):
            pid = item.get('identifier')
            p = pmap.get(pid, {})
            content = p.get('content', '') or ''
            ordered_prompts.append({
                'index': idx,
                'id': pid,
                'name': p.get('name', pid),
                'role': p.get('role', 'system'),
                'enabled': bool(item.get('enabled', False)),
                'marker': bool(p.get('marker', False)),
                'injection_position': p.get('injection_position', 0),
                'injection_depth': p.get('injection_depth', 4),
                'content': content,
            })

        # Extract named modules we want easy one-click toggles for in UI
        def find_content(substr: str) -> str:
            for item in ordered_prompts:
                if substr in item['name'] and item['content'].strip():
                    return item['content'].strip()
            return ''

        utaha_curated = {
            'source': os.path.basename(UTAHA_JSON),
            'defaultParams': {
                'temperature': preset.get('temperature', 1.0),
                'top_p': preset.get('top_p', 1.0),
                'max_tokens': min(int(preset.get('openai_max_tokens', 16384) or 16384), 32768),
                'reasoning_effort': preset.get('reasoning_effort', 'low'),
            },
            'modules': {
                'style_pokemon_anime': find_content('🎆文风-宝可梦'),
                'style_adaptive_live': find_content('🎆文风-自适应叙事'),
                'pokemon_trpg_core': find_content('🎒宝可梦跑团核心规则'),
                'pokemon_anime_canon': find_content('🤔宝可梦同人增强-动画优先'),
                'writing_guidance': find_content('🔴指南（可改）'),
                'ban_words': find_content('实验禁词表'),
                'ban_words_nsfw': find_content('禁词表NSFW配件'),
                'anti_omniscience': find_content('⚡️防全知·暴力版'),
                'anti_godmode': find_content('⚡️防神化'),
                'anti_stereotype': find_content('⚡️防刻板人设'),
                'character_motivation': find_content('⚡️人物动机'),
                'anti_steal_agency': find_content('⚡️防抢话'),
                'natural_dialogue': find_content('💬口语自然化'),
                'summary_new': find_content('🏷新摘要'),
                'special_status_female': find_content('👾特殊状态栏-女性'),
                'tl_patch_proofread': find_content('🛠️【引擎】尾段文字自校'),
                'self_review_patch': find_content('✨【引擎】正文自审精修'),
                'nsfw_gentle': find_content('🔵NSFW加强（温柔）'),
                'nsfw_guide': find_content('😍NSFW指导-黑森森'),
                'cot_pokemon': find_content('思维链-宝可梦'),
                'cot_default': find_content('思维链-默认'),
                'persona_utaha_core': find_content('💾主提示下半'),
            },
        }
        with open(os.path.join(PRESET_DIR, 'utaha_1029_curated.json'), 'w', encoding='utf-8') as f:
            json.dump(utaha_curated, f, ensure_ascii=False, indent=2)
        print(f'[Utaha 1029] Exported {len(ordered_prompts)} raw items & {sum(1 for v in utaha_curated["modules"].values() if v)}/{len(utaha_curated["modules"])} curated modules.')


if __name__ == '__main__':
    run()
