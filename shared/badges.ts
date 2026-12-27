// Complete Card 14.5 9-Region (80 Official Badges) + All-Route Honor Medals (85 Medals) Catalog & Smart Matching Engine
// Auto-synced from xianjiu0926/Pokemon badges.json + badge-rules.json + Card 14.5 multi-route recognition system
import {
  ALL_HONOR_MEDALS,
  BADGE_GALLERY_TABS,
  TOTAL_HONOR_MEDAL_COUNT,
  type CareerSubGroupId,
  type HonorGalleryMeta,
  type HonorMedalDef,
  type HonorMedalShape,
  type MedalUnlockMode,
} from './honor-medals';
import type { BadgeGalleryCategoryId } from './identity-ui';

export {
  ALL_HONOR_MEDALS,
  BADGE_GALLERY_TABS,
  TOTAL_HONOR_MEDAL_COUNT,
  type CareerSubGroupId,
  type HonorGalleryMeta,
  type HonorMedalDef,
  type HonorMedalShape,
  type MedalUnlockMode,
};

export interface OfficialBadgeDef {
  id: string;
  region: string;
  regionFull: string;
  dir: string;
  no: number;
  nameCn: string;
  altNameCn?: string;
  nameEn: string;
  nameJp: string;
  typeCn: string;
  cityCn: string;
  locationDetailCn: string;
  giverCn: string;
  effectCn: string;
  aliases: string[];
}

export interface BadgeRegionGroup {
  id: string;
  region: string;
  regionFull: string;
  leagueCn: string;
  genCn: string;
  genNum: number;
  dir: string;
  badges: OfficialBadgeDef[];
}

export const BADGE_CDN_BASES = [
  'https://cdn.jsdelivr.net/gh/xianjiu0926/Pokemon@main/badges/',
  'https://fastly.jsdelivr.net/gh/xianjiu0926/Pokemon@main/badges/',
  'https://raw.githubusercontent.com/xianjiu0926/Pokemon/main/badges/',
] as const;

export const BADGE_REGION_GROUPS: BadgeRegionGroup[] = [
  {
    "id": "guandu",
    "region": "关都",
    "regionFull": "关都地区",
    "leagueCn": "石英联盟",
    "genCn": "第一世代",
    "genNum": 1,
    "dir": "guandu",
    "badges": [
      {
        "id": "guandu_1",
        "region": "关都",
        "regionFull": "关都地区",
        "dir": "guandu",
        "no": 1,
        "nameCn": "灰色徽章",
        "nameEn": "Boulder Badge",
        "nameJp": "グレーバッジ",
        "typeCn": "岩石",
        "cityCn": "深灰市",
        "locationDetailCn": "深灰市",
        "giverCn": "小刚",
        "effectCn": "无",
        "aliases": [
          "灰色徽章",
          "灰色",
          "深灰市",
          "深灰",
          "尼比市",
          "岩石徽章",
          "小刚"
        ]
      },
      {
        "id": "guandu_2",
        "region": "关都",
        "regionFull": "关都地区",
        "dir": "guandu",
        "no": 2,
        "nameCn": "蓝色徽章",
        "nameEn": "Cascade Badge",
        "nameJp": "ブルーバッジ",
        "typeCn": "水",
        "cityCn": "华蓝市",
        "locationDetailCn": "华蓝市",
        "giverCn": "小霞",
        "effectCn": "等级30以下",
        "aliases": [
          "蓝色徽章",
          "蓝色",
          "华蓝市",
          "华蓝",
          "小霞"
        ]
      },
      {
        "id": "guandu_3",
        "region": "关都",
        "regionFull": "关都地区",
        "dir": "guandu",
        "no": 3,
        "nameCn": "橙色徽章",
        "nameEn": "Thunder Badge",
        "nameJp": "オレンジバッジ",
        "typeCn": "电",
        "cityCn": "枯叶市",
        "locationDetailCn": "枯叶市",
        "giverCn": "马志士",
        "effectCn": "无",
        "aliases": [
          "橙色徽章",
          "橙色",
          "枯叶市",
          "枯叶",
          "雷电徽章",
          "马志士"
        ]
      },
      {
        "id": "guandu_4",
        "region": "关都",
        "regionFull": "关都地区",
        "dir": "guandu",
        "no": 4,
        "nameCn": "彩虹徽章",
        "nameEn": "Rainbow Badge",
        "nameJp": "レインボーバッジ",
        "typeCn": "草",
        "cityCn": "玉虹市",
        "locationDetailCn": "玉虹市",
        "giverCn": "莉佳",
        "effectCn": "等级50以下(红/绿/蓝/皮卡丘/火红/叶绿)",
        "aliases": [
          "彩虹徽章",
          "彩虹",
          "玉虹市",
          "玉虹",
          "彩虹市",
          "莉佳"
        ]
      },
      {
        "id": "guandu_5",
        "region": "关都",
        "regionFull": "关都地区",
        "dir": "guandu",
        "no": 5,
        "nameCn": "粉红徽章",
        "nameEn": "Soul Badge",
        "nameJp": "ピンクバッジ",
        "typeCn": "毒",
        "cityCn": "浅红市",
        "locationDetailCn": "浅红市",
        "giverCn": "阿桔(红/绿/蓝/皮卡丘/火红/叶绿/Let's Go！皮卡丘/Let's Go！伊布) / 阿杏(金/银/水晶/心金/魂银)",
        "effectCn": "无",
        "aliases": [
          "粉红徽章",
          "粉红",
          "浅红市",
          "浅红",
          "浅红镇",
          "阿杏",
          "阿桔"
        ]
      },
      {
        "id": "guandu_6",
        "region": "关都",
        "regionFull": "关都地区",
        "dir": "guandu",
        "no": 6,
        "nameCn": "金黄徽章",
        "altNameCn": "金色徽章",
        "nameEn": "Marsh Badge",
        "nameJp": "ゴールドバッジ",
        "typeCn": "超能力",
        "cityCn": "金黄市",
        "locationDetailCn": "金黄市",
        "giverCn": "娜姿",
        "effectCn": "等级70级以下(红/绿/蓝/皮卡丘/火红/叶绿)",
        "aliases": [
          "金黄徽章",
          "金黄",
          "金色徽章",
          "金色",
          "金黄市",
          "黄金徽章",
          "娜姿"
        ]
      },
      {
        "id": "guandu_7",
        "region": "关都",
        "regionFull": "关都地区",
        "dir": "guandu",
        "no": 7,
        "nameCn": "深红徽章",
        "nameEn": "Volcano Badge",
        "nameJp": "クリムゾンバッジ",
        "typeCn": "火",
        "cityCn": "红莲镇",
        "locationDetailCn": "红莲镇(红/绿/蓝/皮卡丘/火红/叶绿/Let's Go！皮卡丘/Let's Go！伊布) / 双子岛(金/银/水晶/心金/魂银)",
        "giverCn": "夏伯",
        "effectCn": "无",
        "aliases": [
          "深红徽章",
          "深红",
          "红莲镇",
          "红莲",
          "红莲岛",
          "双子岛",
          "夏伯"
        ]
      },
      {
        "id": "guandu_8",
        "region": "关都",
        "regionFull": "关都地区",
        "dir": "guandu",
        "no": 8,
        "nameCn": "绿色徽章",
        "nameEn": "Earth Badge",
        "nameJp": "グリーンバッジ",
        "typeCn": "地面",
        "cityCn": "常青市",
        "locationDetailCn": "常青市",
        "giverCn": "坂木(红/绿/蓝/皮卡丘/火红/叶绿/Let's Go！皮卡丘/Let's Go！伊布) / 青绿(金/银/水晶/心金/魂银)",
        "effectCn": "等级100以下(红/绿/蓝/皮卡丘/火红/叶绿)",
        "aliases": [
          "绿色徽章",
          "绿色",
          "常青市",
          "常青",
          "常磐市",
          "大地徽章",
          "青绿",
          "坂木"
        ]
      }
    ]
  },
  {
    "id": "chengdu",
    "region": "城都",
    "regionFull": "城都地区",
    "leagueCn": "城都联盟",
    "genCn": "第二世代",
    "genNum": 2,
    "dir": "chengdu",
    "badges": [
      {
        "id": "chengdu_1",
        "region": "城都",
        "regionFull": "城都地区",
        "dir": "chengdu",
        "no": 1,
        "nameCn": "飞翼徽章",
        "nameEn": "Zephyr Badge",
        "nameJp": "ウイングバッジ",
        "typeCn": "飞行",
        "cityCn": "桔梗市",
        "locationDetailCn": "桔梗市",
        "giverCn": "阿速",
        "effectCn": "等级20以下(心金/魂银)",
        "aliases": [
          "飞翼徽章",
          "飞翼",
          "桔梗市",
          "桔梗",
          "阿速"
        ]
      },
      {
        "id": "chengdu_2",
        "region": "城都",
        "regionFull": "城都地区",
        "dir": "chengdu",
        "no": 2,
        "nameCn": "昆虫徽章",
        "nameEn": "Hive Badge",
        "nameJp": "インセクトバッジ",
        "typeCn": "虫",
        "cityCn": "桧皮镇",
        "locationDetailCn": "桧皮镇",
        "giverCn": "阿笔",
        "effectCn": "等级30以下",
        "aliases": [
          "昆虫徽章",
          "昆虫",
          "桧皮镇",
          "桧皮",
          "阿笔"
        ]
      },
      {
        "id": "chengdu_3",
        "region": "城都",
        "regionFull": "城都地区",
        "dir": "chengdu",
        "no": 3,
        "nameCn": "常规徽章",
        "altNameCn": "标准徽章",
        "nameEn": "Plain Badge",
        "nameJp": "レギュラーバッジ",
        "typeCn": "一般",
        "cityCn": "满金市",
        "locationDetailCn": "满金市",
        "giverCn": "小茜",
        "effectCn": "无",
        "aliases": [
          "常规徽章",
          "常规",
          "标准徽章",
          "标准",
          "满金市",
          "满金",
          "小茜"
        ]
      },
      {
        "id": "chengdu_4",
        "region": "城都",
        "regionFull": "城都地区",
        "dir": "chengdu",
        "no": 4,
        "nameCn": "幻影徽章",
        "altNameCn": "魅影徽章",
        "nameEn": "Fog Badge",
        "nameJp": "ファントムバッジ",
        "typeCn": "幽灵",
        "cityCn": "圆珠市",
        "locationDetailCn": "缘朱市",
        "giverCn": "松叶",
        "effectCn": "等级50以下",
        "aliases": [
          "幻影徽章",
          "幻影",
          "魅影徽章",
          "魅影",
          "圆珠市",
          "圆珠",
          "松叶"
        ]
      },
      {
        "id": "chengdu_5",
        "region": "城都",
        "regionFull": "城都地区",
        "dir": "chengdu",
        "no": 5,
        "nameCn": "打击徽章",
        "nameEn": "Storm Badge",
        "nameJp": "ショックバッジ",
        "typeCn": "格斗",
        "cityCn": "湛蓝市",
        "locationDetailCn": "湛蓝市",
        "giverCn": "阿四",
        "effectCn": "等级70以下(金/银/水晶)",
        "aliases": [
          "打击徽章",
          "打击",
          "湛蓝市",
          "湛蓝",
          "阿四"
        ]
      },
      {
        "id": "chengdu_6",
        "region": "城都",
        "regionFull": "城都地区",
        "dir": "chengdu",
        "no": 6,
        "nameCn": "钢铁徽章",
        "nameEn": "Mineral Badge",
        "nameJp": "スチールバッジ",
        "typeCn": "钢",
        "cityCn": "浅葱市",
        "locationDetailCn": "浅葱市",
        "giverCn": "阿蜜",
        "effectCn": "等级70级以下(心金/魂银)",
        "aliases": [
          "钢铁徽章",
          "钢铁",
          "浅葱市",
          "浅葱",
          "阿蜜"
        ]
      },
      {
        "id": "chengdu_7",
        "region": "城都",
        "regionFull": "城都地区",
        "dir": "chengdu",
        "no": 7,
        "nameCn": "冰雪徽章",
        "altNameCn": "冰冻徽章",
        "nameEn": "Glacier Badge",
        "nameJp": "アイスバッジ",
        "typeCn": "冰",
        "cityCn": "卡吉镇",
        "locationDetailCn": "卡吉镇",
        "giverCn": "柳伯",
        "effectCn": "无",
        "aliases": [
          "冰雪徽章",
          "冰雪",
          "冰冻徽章",
          "冰冻",
          "卡吉镇",
          "卡吉",
          "柳伯"
        ]
      },
      {
        "id": "chengdu_8",
        "region": "城都",
        "regionFull": "城都地区",
        "dir": "chengdu",
        "no": 8,
        "nameCn": "升龙徽章",
        "nameEn": "Rising Badge",
        "nameJp": "ライジングバッジ",
        "typeCn": "龙",
        "cityCn": "烟墨市",
        "locationDetailCn": "烟墨市",
        "giverCn": "小椿",
        "effectCn": "等级100以下",
        "aliases": [
          "升龙徽章",
          "升龙",
          "烟墨市",
          "烟墨",
          "小椿"
        ]
      }
    ]
  },
  {
    "id": "fengyuan",
    "region": "丰缘",
    "regionFull": "丰缘地区",
    "leagueCn": "丰缘联盟",
    "genCn": "第三世代",
    "genNum": 3,
    "dir": "fengyuan",
    "badges": [
      {
        "id": "fengyuan_1",
        "region": "丰缘",
        "regionFull": "丰缘地区",
        "dir": "fengyuan",
        "no": 1,
        "nameCn": "岩石徽章",
        "nameEn": "Stone Badge",
        "nameJp": "ストーンバッジ",
        "typeCn": "岩石",
        "cityCn": "卡那兹市",
        "locationDetailCn": "卡那兹市",
        "giverCn": "杜娟",
        "effectCn": "等级20以下(欧米伽红宝石/阿尔法蓝宝石)",
        "aliases": [
          "岩石徽章",
          "岩石",
          "卡那兹市",
          "卡那兹",
          "杜娟"
        ]
      },
      {
        "id": "fengyuan_2",
        "region": "丰缘",
        "regionFull": "丰缘地区",
        "dir": "fengyuan",
        "no": 2,
        "nameCn": "拳击徽章",
        "nameEn": "Knuckle Badge",
        "nameJp": "ナックルバッジ",
        "typeCn": "格斗",
        "cityCn": "武斗镇",
        "locationDetailCn": "武斗镇",
        "giverCn": "藤树",
        "effectCn": "等级30以下",
        "aliases": [
          "拳击徽章",
          "拳击",
          "武斗镇",
          "武斗",
          "藤树"
        ]
      },
      {
        "id": "fengyuan_3",
        "region": "丰缘",
        "regionFull": "丰缘地区",
        "dir": "fengyuan",
        "no": 3,
        "nameCn": "电力徽章",
        "nameEn": "Dynamo Badge",
        "nameJp": "ダイナモバッジ",
        "typeCn": "电",
        "cityCn": "紫堇市",
        "locationDetailCn": "紫堇市",
        "giverCn": "铁旋",
        "effectCn": "等级40以下(欧米伽红宝石/阿尔法蓝宝石)",
        "aliases": [
          "电力徽章",
          "电力",
          "紫堇市",
          "紫堇",
          "铁旋"
        ]
      },
      {
        "id": "fengyuan_4",
        "region": "丰缘",
        "regionFull": "丰缘地区",
        "dir": "fengyuan",
        "no": 4,
        "nameCn": "烈焰徽章",
        "nameEn": "Heat Badge",
        "nameJp": "ヒートバッジ",
        "typeCn": "火",
        "cityCn": "釜炎镇",
        "locationDetailCn": "釜炎镇",
        "giverCn": "亚莎",
        "effectCn": "等级50以下",
        "aliases": [
          "烈焰徽章",
          "烈焰",
          "釜炎镇",
          "釜炎",
          "亚莎"
        ]
      },
      {
        "id": "fengyuan_5",
        "region": "丰缘",
        "regionFull": "丰缘地区",
        "dir": "fengyuan",
        "no": 5,
        "nameCn": "天秤徽章",
        "nameEn": "Balance Badge",
        "nameJp": "バランスバッジ",
        "typeCn": "一般",
        "cityCn": "橙华市",
        "locationDetailCn": "橙华市",
        "giverCn": "千里",
        "effectCn": "等级60以下(欧米伽红宝石/阿尔法蓝宝石)",
        "aliases": [
          "天秤徽章",
          "天秤",
          "橙华市",
          "橙华",
          "千里"
        ]
      },
      {
        "id": "fengyuan_6",
        "region": "丰缘",
        "regionFull": "丰缘地区",
        "dir": "fengyuan",
        "no": 6,
        "nameCn": "白羽徽章",
        "nameEn": "Feather Badge",
        "nameJp": "フェザーバッジ",
        "typeCn": "飞行",
        "cityCn": "茵郁市",
        "locationDetailCn": "茵郁市",
        "giverCn": "娜琪",
        "effectCn": "等级70级以下",
        "aliases": [
          "白羽徽章",
          "白羽",
          "茵郁市",
          "茵郁",
          "娜琪"
        ]
      },
      {
        "id": "fengyuan_7",
        "region": "丰缘",
        "regionFull": "丰缘地区",
        "dir": "fengyuan",
        "no": 7,
        "nameCn": "心灵徽章",
        "nameEn": "Mind Badge",
        "nameJp": "マインドバッジ",
        "typeCn": "超能力",
        "cityCn": "绿岭市",
        "locationDetailCn": "绿岭市",
        "giverCn": "小枫和小南",
        "effectCn": "等级80以下(欧米伽红宝石/阿尔法蓝宝石)",
        "aliases": [
          "心灵徽章",
          "心灵",
          "绿岭市",
          "绿岭",
          "枫与南"
        ]
      },
      {
        "id": "fengyuan_8",
        "region": "丰缘",
        "regionFull": "丰缘地区",
        "dir": "fengyuan",
        "no": 8,
        "nameCn": "雨滴徽章",
        "nameEn": "Rain Badge",
        "nameJp": "レインバッジ",
        "typeCn": "水",
        "cityCn": "琉璃市",
        "locationDetailCn": "琉璃市",
        "giverCn": "米可利(红宝石/蓝宝石/欧米伽红宝石/阿尔法蓝宝石) / 亚当(绿宝石)",
        "effectCn": "等级100以下",
        "aliases": [
          "雨滴徽章",
          "雨滴",
          "琉璃市",
          "琉璃",
          "米可利",
          "亚当"
        ]
      }
    ]
  },
  {
    "id": "shenao",
    "region": "神奥",
    "regionFull": "神奥地区",
    "leagueCn": "神奥联盟",
    "genCn": "第四世代",
    "genNum": 4,
    "dir": "shenao",
    "badges": [
      {
        "id": "shenao_1",
        "region": "神奥",
        "regionFull": "神奥地区",
        "dir": "shenao",
        "no": 1,
        "nameCn": "石炭徽章",
        "nameEn": "Coal Badge",
        "nameJp": "コールバッジ",
        "typeCn": "岩石",
        "cityCn": "黑金市",
        "locationDetailCn": "黑金市",
        "giverCn": "瓢太",
        "effectCn": "无",
        "aliases": [
          "石炭徽章",
          "石炭",
          "黑金市",
          "黑金",
          "黑金道馆",
          "瓢太"
        ]
      },
      {
        "id": "shenao_2",
        "region": "神奥",
        "regionFull": "神奥地区",
        "dir": "shenao",
        "no": 2,
        "nameCn": "森林徽章",
        "nameEn": "Forest Badge",
        "nameJp": "フォレストバッジ",
        "typeCn": "草",
        "cityCn": "百代市",
        "locationDetailCn": "百代市",
        "giverCn": "菜种",
        "effectCn": "无",
        "aliases": [
          "森林徽章",
          "森林",
          "百代市",
          "百代",
          "菜种"
        ]
      },
      {
        "id": "shenao_3",
        "region": "神奥",
        "regionFull": "神奥地区",
        "dir": "shenao",
        "no": 3,
        "nameCn": "铺石徽章",
        "altNameCn": "圆石徽章",
        "nameEn": "Cobble Badge",
        "nameJp": "コボルバッジ",
        "typeCn": "格斗",
        "cityCn": "帷幕市",
        "locationDetailCn": "帷幕市",
        "giverCn": "阿李",
        "effectCn": "无",
        "aliases": [
          "铺石徽章",
          "铺石",
          "圆石徽章",
          "圆石",
          "帷幕市",
          "帷幕",
          "阿李"
        ]
      },
      {
        "id": "shenao_4",
        "region": "神奥",
        "regionFull": "神奥地区",
        "dir": "shenao",
        "no": 4,
        "nameCn": "湿地徽章",
        "altNameCn": "沼泽徽章",
        "nameEn": "Fen Badge",
        "nameJp": "フェンバッジ",
        "typeCn": "水",
        "cityCn": "野原市",
        "locationDetailCn": "湿原市",
        "giverCn": "吉宪",
        "effectCn": "无",
        "aliases": [
          "湿地徽章",
          "湿地",
          "沼泽徽章",
          "沼泽",
          "野原市",
          "野原",
          "湿原市",
          "吉宪"
        ]
      },
      {
        "id": "shenao_5",
        "region": "神奥",
        "regionFull": "神奥地区",
        "dir": "shenao",
        "no": 5,
        "nameCn": "遗迹徽章",
        "nameEn": "Relic Badge",
        "nameJp": "レリックバッジ",
        "typeCn": "幽灵",
        "cityCn": "家缘市",
        "locationDetailCn": "家缘市",
        "giverCn": "梅丽莎",
        "effectCn": "无",
        "aliases": [
          "遗迹徽章",
          "遗迹",
          "家缘市",
          "家缘",
          "缘之市",
          "梅丽莎"
        ]
      },
      {
        "id": "shenao_6",
        "region": "神奥",
        "regionFull": "神奥地区",
        "dir": "shenao",
        "no": 6,
        "nameCn": "矿山徽章",
        "nameEn": "Mine Badge",
        "nameJp": "マインバッジ",
        "typeCn": "钢",
        "cityCn": "水脉市",
        "locationDetailCn": "水脉市",
        "giverCn": "东瓜",
        "effectCn": "无",
        "aliases": [
          "矿山徽章",
          "矿山",
          "水脉市",
          "水脉",
          "东瓜"
        ]
      },
      {
        "id": "shenao_7",
        "region": "神奥",
        "regionFull": "神奥地区",
        "dir": "shenao",
        "no": 7,
        "nameCn": "冰河徽章",
        "nameEn": "Icicle Badge",
        "nameJp": "グレイシャバッジ",
        "typeCn": "冰",
        "cityCn": "雪峰市",
        "locationDetailCn": "雪峰市",
        "giverCn": "小菘",
        "effectCn": "无",
        "aliases": [
          "冰河徽章",
          "冰河",
          "雪峰市",
          "雪峰",
          "小菘"
        ]
      },
      {
        "id": "shenao_8",
        "region": "神奥",
        "regionFull": "神奥地区",
        "dir": "shenao",
        "no": 8,
        "nameCn": "灯塔徽章",
        "nameEn": "Beacon Badge",
        "nameJp": "ビーコンバッジ",
        "typeCn": "电",
        "cityCn": "滨海市",
        "locationDetailCn": "滨海市",
        "giverCn": "电次",
        "effectCn": "无",
        "aliases": [
          "灯塔徽章",
          "灯塔",
          "滨海市",
          "滨海",
          "电次"
        ]
      }
    ]
  },
  {
    "id": "hezhong",
    "region": "合众",
    "regionFull": "合众地区",
    "leagueCn": "合众联盟",
    "genCn": "第五世代",
    "genNum": 5,
    "dir": "hezhong",
    "badges": [
      {
        "id": "hezhong_1",
        "region": "合众",
        "regionFull": "合众地区",
        "dir": "hezhong",
        "no": 1,
        "nameCn": "三元徽章",
        "nameEn": "Trio Badge",
        "nameJp": "トライバッジ",
        "typeCn": "草/火/水",
        "cityCn": "三曜市",
        "locationDetailCn": "三曜市",
        "giverCn": "天桐、伯特、寇恩",
        "effectCn": "等级20以下",
        "aliases": [
          "三元徽章",
          "三元",
          "三曜市",
          "三曜",
          "三耀市",
          "天桐",
          "伯特",
          "寇恩"
        ]
      },
      {
        "id": "hezhong_2",
        "region": "合众",
        "regionFull": "合众地区",
        "dir": "hezhong",
        "no": 2,
        "nameCn": "基础徽章",
        "nameEn": "Basic Badge",
        "nameJp": "ベーシックバッジ",
        "typeCn": "一般",
        "cityCn": "七宝市",
        "locationDetailCn": "七宝市(黑/白) / 桧扇市(黑2/白2)",
        "giverCn": "芦荟(黑/白) / 黑连(黑2/白2)",
        "effectCn": "等级30以下(黑/白) / 等级20以下(黑2/白2)",
        "aliases": [
          "基础徽章",
          "基础",
          "七宝市",
          "七宝",
          "桧扇市",
          "芦荟",
          "黑连"
        ]
      },
      {
        "id": "hezhong_3",
        "region": "合众",
        "regionFull": "合众地区",
        "dir": "hezhong",
        "no": 3,
        "nameCn": "毒烟徽章",
        "altNameCn": "毒性徽章",
        "nameEn": "Toxic Badge",
        "nameJp": "トキシックバッジ",
        "typeCn": "毒",
        "cityCn": "立涌市",
        "locationDetailCn": "立涌市",
        "giverCn": "霍米加",
        "effectCn": "等级30以下",
        "aliases": [
          "毒烟徽章",
          "毒烟",
          "毒性徽章",
          "毒性",
          "立涌市",
          "立涌",
          "霍米加"
        ]
      },
      {
        "id": "hezhong_4",
        "region": "合众",
        "regionFull": "合众地区",
        "dir": "hezhong",
        "no": 4,
        "nameCn": "甲虫徽章",
        "nameEn": "Insect Badge",
        "nameJp": "ビートルバッジ",
        "typeCn": "虫",
        "cityCn": "飞云市",
        "locationDetailCn": "飞云市",
        "giverCn": "亚堤",
        "effectCn": "等级40以下",
        "aliases": [
          "甲虫徽章",
          "甲虫",
          "飞云市",
          "飞云",
          "亚堤"
        ]
      },
      {
        "id": "hezhong_5",
        "region": "合众",
        "regionFull": "合众地区",
        "dir": "hezhong",
        "no": 5,
        "nameCn": "伏特徽章",
        "nameEn": "Bolt Badge",
        "nameJp": "ボルトバッジ",
        "typeCn": "电",
        "cityCn": "雷文市",
        "locationDetailCn": "雷文市",
        "giverCn": "小菊儿",
        "effectCn": "等级50以下",
        "aliases": [
          "伏特徽章",
          "伏特",
          "雷文市",
          "雷文",
          "小菊儿"
        ]
      },
      {
        "id": "hezhong_6",
        "region": "合众",
        "regionFull": "合众地区",
        "dir": "hezhong",
        "no": 6,
        "nameCn": "震动徽章",
        "nameEn": "Quake Badge",
        "nameJp": "クェイクバッジ",
        "typeCn": "地面",
        "cityCn": "帆巴市",
        "locationDetailCn": "帆巴市",
        "giverCn": "菊老大",
        "effectCn": "等级60以下",
        "aliases": [
          "震动徽章",
          "震动",
          "帆巴市",
          "帆巴",
          "菊老大"
        ]
      },
      {
        "id": "hezhong_7",
        "region": "合众",
        "regionFull": "合众地区",
        "dir": "hezhong",
        "no": 7,
        "nameCn": "喷射徽章",
        "nameEn": "Jet Badge",
        "nameJp": "ジェットバッジ",
        "typeCn": "飞行",
        "cityCn": "吹寄市",
        "locationDetailCn": "吹寄市",
        "giverCn": "风露",
        "effectCn": "等级70以下",
        "aliases": [
          "喷射徽章",
          "喷射",
          "吹寄市",
          "吹寄",
          "风露"
        ]
      },
      {
        "id": "hezhong_8",
        "region": "合众",
        "regionFull": "合众地区",
        "dir": "hezhong",
        "no": 8,
        "nameCn": "冰柱徽章",
        "nameEn": "Freeze Badge",
        "nameJp": "アイシクルバッジ",
        "typeCn": "冰",
        "cityCn": "雪花市",
        "locationDetailCn": "雪花市",
        "giverCn": "哈奇库",
        "effectCn": "等级80以下",
        "aliases": [
          "冰柱徽章",
          "冰柱",
          "雪花市",
          "雪花",
          "哈奇库"
        ]
      },
      {
        "id": "hezhong_9",
        "region": "合众",
        "regionFull": "合众地区",
        "dir": "hezhong",
        "no": 9,
        "nameCn": "传说徽章",
        "nameEn": "Legend Badge",
        "nameJp": "レジェンドバッジ",
        "typeCn": "龙",
        "cityCn": "双龙市",
        "locationDetailCn": "双龙市",
        "giverCn": "夏卡(黑/黑2/白2) / 艾莉丝(白)",
        "effectCn": "等级100以下(黑/白) / 等级80以下(黑2/白2)",
        "aliases": [
          "传说徽章",
          "传说",
          "双龙市",
          "双龙",
          "夏卡",
          "艾莉丝"
        ]
      },
      {
        "id": "hezhong_10",
        "region": "合众",
        "regionFull": "合众地区",
        "dir": "hezhong",
        "no": 10,
        "nameCn": "海浪徽章",
        "nameEn": "Wave Badge",
        "nameJp": "ウェーブバッジ",
        "typeCn": "水",
        "cityCn": "青海波市",
        "locationDetailCn": "青海波市",
        "giverCn": "西子伊",
        "effectCn": "等级100以下",
        "aliases": [
          "海浪徽章",
          "海浪",
          "青海波市",
          "青海波",
          "西子伊"
        ]
      }
    ]
  },
  {
    "id": "kaluosi",
    "region": "卡洛斯",
    "regionFull": "卡洛斯地区",
    "leagueCn": "卡洛斯联盟",
    "genCn": "第六世代",
    "genNum": 6,
    "dir": "kaluosi",
    "badges": [
      {
        "id": "kaluosi_1",
        "region": "卡洛斯",
        "regionFull": "卡洛斯地区",
        "dir": "kaluosi",
        "no": 1,
        "nameCn": "虫虫徽章",
        "altNameCn": "虫子徽章",
        "nameEn": "Bug Badge",
        "nameJp": "バグバッジ",
        "typeCn": "虫",
        "cityCn": "白檀市",
        "locationDetailCn": "白檀市",
        "giverCn": "紫罗兰",
        "effectCn": "等级30以下",
        "aliases": [
          "虫虫徽章",
          "虫虫",
          "虫子徽章",
          "虫子",
          "白檀市",
          "白檀",
          "紫罗兰"
        ]
      },
      {
        "id": "kaluosi_2",
        "region": "卡洛斯",
        "regionFull": "卡洛斯地区",
        "dir": "kaluosi",
        "no": 2,
        "nameCn": "崖壁徽章",
        "altNameCn": "岩壁徽章",
        "nameEn": "Cliff Badge",
        "nameJp": "ウォールバッジ",
        "typeCn": "岩石",
        "cityCn": "遥香市",
        "locationDetailCn": "遥香市",
        "giverCn": "查克洛",
        "effectCn": "等级40以下",
        "aliases": [
          "崖壁徽章",
          "崖壁",
          "岩壁徽章",
          "岩壁",
          "遥香市",
          "遥香",
          "查克洛"
        ]
      },
      {
        "id": "kaluosi_3",
        "region": "卡洛斯",
        "regionFull": "卡洛斯地区",
        "dir": "kaluosi",
        "no": 3,
        "nameCn": "战斗徽章",
        "nameEn": "Rumble Badge",
        "nameJp": "ファイトバッジ",
        "typeCn": "格斗",
        "cityCn": "娑罗市",
        "locationDetailCn": "娑罗市",
        "giverCn": "可尔妮",
        "effectCn": "等级50以下",
        "aliases": [
          "战斗徽章",
          "战斗",
          "娑罗市",
          "娑罗",
          "可尔妮"
        ]
      },
      {
        "id": "kaluosi_4",
        "region": "卡洛斯",
        "regionFull": "卡洛斯地区",
        "dir": "kaluosi",
        "no": 4,
        "nameCn": "植物徽章",
        "nameEn": "Plant Badge",
        "nameJp": "プラントバッジ",
        "typeCn": "草",
        "cityCn": "比翼市",
        "locationDetailCn": "比翼市",
        "giverCn": "福爷",
        "effectCn": "等级60以下",
        "aliases": [
          "植物徽章",
          "植物",
          "比翼市",
          "比翼",
          "福爷"
        ]
      },
      {
        "id": "kaluosi_5",
        "region": "卡洛斯",
        "regionFull": "卡洛斯地区",
        "dir": "kaluosi",
        "no": 5,
        "nameCn": "电压徽章",
        "nameEn": "Voltage Badge",
        "nameJp": "ボルテージバッジ",
        "typeCn": "电",
        "cityCn": "密阿雷市",
        "locationDetailCn": "密阿雷市",
        "giverCn": "希特隆",
        "effectCn": "等级70以下",
        "aliases": [
          "电压徽章",
          "电压",
          "密阿雷市",
          "密阿雷",
          "希特隆"
        ]
      },
      {
        "id": "kaluosi_6",
        "region": "卡洛斯",
        "regionFull": "卡洛斯地区",
        "dir": "kaluosi",
        "no": 6,
        "nameCn": "妖精徽章",
        "nameEn": "Fairy Badge",
        "nameJp": "フェアリーバッジ",
        "typeCn": "妖精",
        "cityCn": "香薰市",
        "locationDetailCn": "香薰市",
        "giverCn": "玛绣",
        "effectCn": "等级80以下",
        "aliases": [
          "妖精徽章",
          "妖精",
          "香薰市",
          "香薰",
          "玛绣"
        ]
      },
      {
        "id": "kaluosi_7",
        "region": "卡洛斯",
        "regionFull": "卡洛斯地区",
        "dir": "kaluosi",
        "no": 7,
        "nameCn": "幻彩徽章",
        "altNameCn": "灵力徽章",
        "nameEn": "Psychic Badge",
        "nameJp": "サイキックバッジ",
        "typeCn": "超能力",
        "cityCn": "百刻市",
        "locationDetailCn": "百刻市",
        "giverCn": "葛吉花",
        "effectCn": "等级90以下",
        "aliases": [
          "幻彩徽章",
          "幻彩",
          "灵力徽章",
          "灵力",
          "百刻市",
          "百刻",
          "葛吉花"
        ]
      },
      {
        "id": "kaluosi_8",
        "region": "卡洛斯",
        "regionFull": "卡洛斯地区",
        "dir": "kaluosi",
        "no": 8,
        "nameCn": "冰山徽章",
        "nameEn": "Iceberg Badge",
        "nameJp": "アイスバーグバッジ",
        "typeCn": "冰",
        "cityCn": "映雪市",
        "locationDetailCn": "映雪市",
        "giverCn": "得抚",
        "effectCn": "等级100以下",
        "aliases": [
          "冰山徽章",
          "冰山",
          "映雪市",
          "映雪",
          "得抚"
        ]
      }
    ]
  },
  {
    "id": "alola",
    "region": "阿罗拉",
    "regionFull": "阿罗拉地区",
    "leagueCn": "诸岛巡礼",
    "genCn": "第七世代",
    "genNum": 7,
    "dir": "alola",
    "badges": [
      {
        "id": "alola_1",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 1,
        "nameCn": "一般Ｚ",
        "nameEn": "Normalium Z",
        "nameJp": "ノーマルＺ",
        "typeCn": "一般",
        "cityCn": "葱郁洞窟",
        "locationDetailCn": "葱郁洞窟",
        "giverCn": "伊利马（考验）",
        "effectCn": "携带后可将一般属性的招式升级为Ｚ招式。",
        "aliases": [
          "一般Ｚ",
          "一般Z",
          "葱郁洞窟"
        ]
      },
      {
        "id": "alola_2",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 2,
        "nameCn": "格斗Ｚ",
        "nameEn": "Fightinium Z",
        "nameJp": "カクトウＺ",
        "typeCn": "格斗",
        "cityCn": "利利小镇",
        "locationDetailCn": "利利小镇",
        "giverCn": "哈拉（大考验）",
        "effectCn": "携带后可将格斗属性的招式升级为Ｚ招式。",
        "aliases": [
          "格斗Ｚ",
          "格斗Z",
          "利利小镇",
          "利利小"
        ]
      },
      {
        "id": "alola_3",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 3,
        "nameCn": "水Ｚ",
        "nameEn": "Waterium Z",
        "nameJp": "ミズＺ",
        "typeCn": "水",
        "cityCn": "潺潺之丘",
        "locationDetailCn": "潺潺之丘",
        "giverCn": "水莲（考验）",
        "effectCn": "携带后可将水属性的招式升级为Ｚ招式。",
        "aliases": [
          "水Ｚ",
          "水Z",
          "潺潺之丘"
        ]
      },
      {
        "id": "alola_4",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 4,
        "nameCn": "火Ｚ",
        "nameEn": "Firium Z",
        "nameJp": "ホノオＺ",
        "typeCn": "火",
        "cityCn": "维拉火山公园",
        "locationDetailCn": "维拉火山公园",
        "giverCn": "卡奇（考验）",
        "effectCn": "携带后可将火属性的招式升级为Ｚ招式。",
        "aliases": [
          "火Ｚ",
          "火Z",
          "维拉火山公园"
        ]
      },
      {
        "id": "alola_5",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 5,
        "nameCn": "草Ｚ",
        "nameEn": "Grassium Z",
        "nameJp": "クサＺ",
        "typeCn": "草",
        "cityCn": "树荫丛林",
        "locationDetailCn": "树荫丛林",
        "giverCn": "玛奥（考验）",
        "effectCn": "携带后可将草属性的招式升级为Ｚ招式。",
        "aliases": [
          "草Ｚ",
          "草Z",
          "树荫丛林"
        ]
      },
      {
        "id": "alola_6",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 6,
        "nameCn": "岩石Ｚ",
        "nameEn": "Rockium Z",
        "nameJp": "イワＺ",
        "typeCn": "岩石",
        "cityCn": "生命遗迹",
        "locationDetailCn": "生命遗迹",
        "giverCn": "丽姿（大考验）",
        "effectCn": "携带后可将岩石属性的招式升级为Ｚ招式。",
        "aliases": [
          "岩石Ｚ",
          "岩石Z",
          "生命遗迹"
        ]
      },
      {
        "id": "alola_7",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 7,
        "nameCn": "电Ｚ",
        "nameEn": "Electrium Z",
        "nameJp": "デンキＺ",
        "typeCn": "电",
        "cityCn": "辉克拉尼天文台",
        "locationDetailCn": "辉克拉尼天文台",
        "giverCn": "马玛内（考验）",
        "effectCn": "携带后可将电属性的招式升级为Ｚ招式。",
        "aliases": [
          "电Ｚ",
          "电Z",
          "辉克拉尼天文台"
        ]
      },
      {
        "id": "alola_8",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 8,
        "nameCn": "幽灵Ｚ",
        "nameEn": "Ghostium Z",
        "nameJp": "ゴーストＺ",
        "typeCn": "幽灵",
        "cityCn": "超值超市旧址",
        "locationDetailCn": "超值超市旧址",
        "giverCn": "阿塞萝拉（考验）",
        "effectCn": "携带后可将幽灵属性的招式升级为Ｚ招式。",
        "aliases": [
          "幽灵Ｚ",
          "幽灵Z",
          "超值超市旧址"
        ]
      },
      {
        "id": "alola_9",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 9,
        "nameCn": "恶Ｚ",
        "nameEn": "Darkinium Z",
        "nameJp": "アクＺ",
        "typeCn": "恶",
        "cityCn": "马利埃静市",
        "locationDetailCn": "马利埃静市",
        "giverCn": "默丹（大考验）",
        "effectCn": "携带后可将恶属性的招式升级为Ｚ招式。",
        "aliases": [
          "恶Ｚ",
          "恶Z",
          "马利埃静市",
          "马利埃静"
        ]
      },
      {
        "id": "alola_10",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 10,
        "nameCn": "龙Ｚ",
        "nameEn": "Dragonium Z",
        "nameJp": "ドラゴンＺ",
        "typeCn": "龙",
        "cityCn": "波尼大峡谷",
        "locationDetailCn": "波尼大峡谷",
        "giverCn": "考验",
        "effectCn": "携带后可将龙属性的招式升级为Ｚ招式。",
        "aliases": [
          "龙Ｚ",
          "龙Z",
          "波尼大峡谷"
        ]
      },
      {
        "id": "alola_11",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 11,
        "nameCn": "妖精Ｚ",
        "nameEn": "Fairium Z",
        "nameJp": "フェアリーＺ",
        "typeCn": "妖精",
        "cityCn": "海洋居民之村",
        "locationDetailCn": "海洋居民之村",
        "giverCn": "茉莉（考验）",
        "effectCn": "携带后可将妖精属性的招式升级为Ｚ招式。",
        "aliases": [
          "妖精Ｚ",
          "妖精Z",
          "海洋居民之村",
          "海洋居民之"
        ]
      },
      {
        "id": "alola_12",
        "region": "阿罗拉",
        "regionFull": "阿罗拉地区",
        "dir": "alola",
        "no": 12,
        "nameCn": "地面Ｚ",
        "nameEn": "Groundium Z",
        "nameJp": "ジメンＺ",
        "typeCn": "地面",
        "cityCn": "波尼大峡谷／椰蛋树岛",
        "locationDetailCn": "波尼大峡谷／椰蛋树岛",
        "giverCn": "哈普乌（大考验）",
        "effectCn": "携带后可将地面属性的招式升级为Ｚ招式。",
        "aliases": [
          "地面Ｚ",
          "地面Z",
          "波尼大峡谷／椰蛋树岛",
          "波尼大峡谷／椰蛋树"
        ]
      }
    ]
  },
  {
    "id": "jialeer",
    "region": "伽勒尔",
    "regionFull": "伽勒尔地区",
    "leagueCn": "伽勒尔联盟",
    "genCn": "第八世代",
    "genNum": 8,
    "dir": "jialeer",
    "badges": [
      {
        "id": "jialeer_1",
        "region": "伽勒尔",
        "regionFull": "伽勒尔地区",
        "dir": "jialeer",
        "no": 1,
        "nameCn": "草之徽章",
        "nameEn": "Grass Badge",
        "nameJp": "くさバッジ",
        "typeCn": "草",
        "cityCn": "草路镇",
        "locationDetailCn": "草路镇",
        "giverCn": "亚洛",
        "effectCn": "等级30以下 / 可以收服等级25以下的宝可梦",
        "aliases": [
          "草之徽章",
          "草之",
          "草路镇",
          "草路",
          "亚洛"
        ]
      },
      {
        "id": "jialeer_2",
        "region": "伽勒尔",
        "regionFull": "伽勒尔地区",
        "dir": "jialeer",
        "no": 2,
        "nameCn": "水之徽章",
        "nameEn": "Water Badge",
        "nameJp": "みずバッジ",
        "typeCn": "水",
        "cityCn": "水舟镇",
        "locationDetailCn": "水舟镇",
        "giverCn": "露璃娜",
        "effectCn": "等级40以下 / 可以收服等级30以下的宝可梦",
        "aliases": [
          "水之徽章",
          "水之",
          "水舟镇",
          "水舟",
          "露璃娜"
        ]
      },
      {
        "id": "jialeer_3",
        "region": "伽勒尔",
        "regionFull": "伽勒尔地区",
        "dir": "jialeer",
        "no": 3,
        "nameCn": "火之徽章",
        "nameEn": "Fire Badge",
        "nameJp": "ほのおバッジ",
        "typeCn": "火",
        "cityCn": "机擎市",
        "locationDetailCn": "机擎市",
        "giverCn": "卡芜",
        "effectCn": "等级50以下 / 可以收服等级35以下的宝可梦",
        "aliases": [
          "火之徽章",
          "火之",
          "机擎市",
          "机擎",
          "卡芜"
        ]
      },
      {
        "id": "jialeer_4",
        "region": "伽勒尔",
        "regionFull": "伽勒尔地区",
        "dir": "jialeer",
        "no": 4,
        "nameCn": "格斗徽章",
        "nameEn": "Fighting Badge",
        "nameJp": "かくとうバッジ",
        "typeCn": "格斗",
        "cityCn": "溯传镇",
        "locationDetailCn": "溯传镇",
        "giverCn": "彩豆",
        "effectCn": "等级60以下 / 可以收服等级40以下的宝可梦",
        "aliases": [
          "格斗徽章",
          "格斗",
          "溯传镇",
          "溯传",
          "彩豆"
        ]
      },
      {
        "id": "jialeer_5",
        "region": "伽勒尔",
        "regionFull": "伽勒尔地区",
        "dir": "jialeer",
        "no": 5,
        "nameCn": "幽灵徽章",
        "nameEn": "Ghost Badge",
        "nameJp": "ゴーストバッジ",
        "typeCn": "幽灵",
        "cityCn": "溯传镇",
        "locationDetailCn": "溯传镇",
        "giverCn": "欧尼奥",
        "effectCn": "等级60以下 / 可以收服等级40以下的宝可梦",
        "aliases": [
          "幽灵徽章",
          "幽灵",
          "溯传镇",
          "溯传",
          "欧尼奥"
        ]
      },
      {
        "id": "jialeer_6",
        "region": "伽勒尔",
        "regionFull": "伽勒尔地区",
        "dir": "jialeer",
        "no": 6,
        "nameCn": "妖精徽章",
        "nameEn": "Fairy Badge",
        "nameJp": "フェアリーバッジ",
        "typeCn": "妖精",
        "cityCn": "舞姿镇",
        "locationDetailCn": "舞姿镇",
        "giverCn": "波普菈",
        "effectCn": "等级70以下 / 可以收服等级45以下的宝可梦",
        "aliases": [
          "妖精徽章",
          "妖精",
          "舞姿镇",
          "舞姿",
          "波普菈"
        ]
      },
      {
        "id": "jialeer_7",
        "region": "伽勒尔",
        "regionFull": "伽勒尔地区",
        "dir": "jialeer",
        "no": 7,
        "nameCn": "岩石徽章",
        "nameEn": "Rock Badge",
        "nameJp": "いわバッジ",
        "typeCn": "岩石",
        "cityCn": "战竞镇",
        "locationDetailCn": "战竞镇",
        "giverCn": "玛瓜",
        "effectCn": "等级80以下 / 可以收服等级50以下的宝可梦",
        "aliases": [
          "岩石徽章",
          "岩石",
          "战竞镇",
          "战竞",
          "玛瓜"
        ]
      },
      {
        "id": "jialeer_8",
        "region": "伽勒尔",
        "regionFull": "伽勒尔地区",
        "dir": "jialeer",
        "no": 8,
        "nameCn": "冰之徽章",
        "nameEn": "Ice Badge",
        "nameJp": "こおりバッジ",
        "typeCn": "冰",
        "cityCn": "战竞镇",
        "locationDetailCn": "战竞镇",
        "giverCn": "美蓉",
        "effectCn": "等级80以下 / 可以收服等级50以下的宝可梦",
        "aliases": [
          "冰之徽章",
          "冰之",
          "战竞镇",
          "战竞",
          "美蓉"
        ]
      },
      {
        "id": "jialeer_9",
        "region": "伽勒尔",
        "regionFull": "伽勒尔地区",
        "dir": "jialeer",
        "no": 9,
        "nameCn": "恶之徽章",
        "nameEn": "Dark Badge",
        "nameJp": "あくバッジ",
        "typeCn": "恶",
        "cityCn": "尖钉镇",
        "locationDetailCn": "尖钉镇",
        "giverCn": "聂梓",
        "effectCn": "等级90以下 / 可以收服等级55以下的宝可梦",
        "aliases": [
          "恶之徽章",
          "恶之",
          "尖钉镇",
          "尖钉",
          "聂梓"
        ]
      },
      {
        "id": "jialeer_10",
        "region": "伽勒尔",
        "regionFull": "伽勒尔地区",
        "dir": "jialeer",
        "no": 10,
        "nameCn": "龙之徽章",
        "nameEn": "Dragon Badge",
        "nameJp": "ドラゴンバッジ",
        "typeCn": "龙",
        "cityCn": "拳关市",
        "locationDetailCn": "拳关市",
        "giverCn": "奇巴纳",
        "effectCn": "等级100以下 / 可以收服等级100以下的宝可梦",
        "aliases": [
          "龙之徽章",
          "龙之",
          "拳关市",
          "拳关",
          "奇巴纳"
        ]
      }
    ]
  },
  {
    "id": "padiya",
    "region": "帕底亚",
    "regionFull": "帕底亚地区",
    "leagueCn": "帕底亚联盟",
    "genCn": "第九世代",
    "genNum": 9,
    "dir": "padiya",
    "badges": [
      {
        "id": "padiya_1",
        "region": "帕底亚",
        "regionFull": "帕底亚地区",
        "dir": "padiya",
        "no": 1,
        "nameCn": "虫之徽章",
        "altNameCn": "道馆徽章(虫)",
        "nameEn": "Gym Badge",
        "nameJp": "ジムバッジ",
        "typeCn": "虫",
        "cityCn": "圆模镇",
        "locationDetailCn": "圆模镇",
        "giverCn": "阿枫",
        "effectCn": "等级30以下",
        "aliases": [
          "虫之徽章",
          "虫之",
          "道馆徽章(虫)",
          "圆模镇",
          "圆模",
          "阿枫"
        ]
      },
      {
        "id": "padiya_2",
        "region": "帕底亚",
        "regionFull": "帕底亚地区",
        "dir": "padiya",
        "no": 2,
        "nameCn": "草之徽章",
        "altNameCn": "道馆徽章(草)",
        "nameEn": "Gym Badge",
        "nameJp": "ジムバッジ",
        "typeCn": "草",
        "cityCn": "深钵镇",
        "locationDetailCn": "深钵镇",
        "giverCn": "寇沙",
        "effectCn": "等级40以下",
        "aliases": [
          "草之徽章",
          "草之",
          "道馆徽章(草)",
          "深钵镇",
          "深钵",
          "寇沙"
        ]
      },
      {
        "id": "padiya_3",
        "region": "帕底亚",
        "regionFull": "帕底亚地区",
        "dir": "padiya",
        "no": 3,
        "nameCn": "水之徽章",
        "altNameCn": "道馆徽章(水)",
        "nameEn": "Gym Badge",
        "nameJp": "ジムバッジ",
        "typeCn": "水",
        "cityCn": "玻瓶市",
        "locationDetailCn": "玻瓶市",
        "giverCn": "海岱",
        "effectCn": "等级50以下",
        "aliases": [
          "水之徽章",
          "水之",
          "道馆徽章(水)",
          "玻瓶市",
          "玻瓶",
          "海岱"
        ]
      },
      {
        "id": "padiya_4",
        "region": "帕底亚",
        "regionFull": "帕底亚地区",
        "dir": "padiya",
        "no": 4,
        "nameCn": "电之徽章",
        "altNameCn": "道馆徽章(电)",
        "nameEn": "Gym Badge",
        "nameJp": "ジムバッジ",
        "typeCn": "电",
        "cityCn": "酿光市",
        "locationDetailCn": "酿光市",
        "giverCn": "奇树",
        "effectCn": "等级60以下",
        "aliases": [
          "电之徽章",
          "电之",
          "道馆徽章(电)",
          "酿光市",
          "酿光",
          "奇树"
        ]
      },
      {
        "id": "padiya_5",
        "region": "帕底亚",
        "regionFull": "帕底亚地区",
        "dir": "padiya",
        "no": 5,
        "nameCn": "一般徽章",
        "altNameCn": "道馆徽章(一般)",
        "nameEn": "Gym Badge",
        "nameJp": "ジムバッジ",
        "typeCn": "一般",
        "cityCn": "锦汇市",
        "locationDetailCn": "锦汇镇",
        "giverCn": "青木",
        "effectCn": "等级70以下",
        "aliases": [
          "一般徽章",
          "一般",
          "道馆徽章(一般)",
          "锦汇市",
          "锦汇",
          "锦汇镇",
          "青木"
        ]
      },
      {
        "id": "padiya_6",
        "region": "帕底亚",
        "regionFull": "帕底亚地区",
        "dir": "padiya",
        "no": 6,
        "nameCn": "冰之徽章",
        "altNameCn": "道馆徽章(冰)",
        "nameEn": "Gym Badge",
        "nameJp": "ジムバッジ",
        "typeCn": "冰",
        "cityCn": "霜抹山",
        "locationDetailCn": "霜抹山",
        "giverCn": "古鲁夏",
        "effectCn": "等级80以下",
        "aliases": [
          "冰之徽章",
          "冰之",
          "道馆徽章(冰)",
          "霜抹山",
          "霜抹",
          "古鲁夏"
        ]
      },
      {
        "id": "padiya_7",
        "region": "帕底亚",
        "regionFull": "帕底亚地区",
        "dir": "padiya",
        "no": 7,
        "nameCn": "幽灵徽章",
        "altNameCn": "道馆徽章(幽灵)",
        "nameEn": "Gym Badge",
        "nameJp": "ジムバッジ",
        "typeCn": "幽灵",
        "cityCn": "冰柜镇",
        "locationDetailCn": "冰柜镇",
        "giverCn": "莱姆",
        "effectCn": "等级90以下",
        "aliases": [
          "幽灵徽章",
          "幽灵",
          "道馆徽章(幽灵)",
          "冰柜镇",
          "冰柜",
          "莱姆"
        ]
      },
      {
        "id": "padiya_8",
        "region": "帕底亚",
        "regionFull": "帕底亚地区",
        "dir": "padiya",
        "no": 8,
        "nameCn": "超能徽章",
        "altNameCn": "道馆徽章(超能力)",
        "nameEn": "Gym Badge",
        "nameJp": "ジムバッジ",
        "typeCn": "超能力",
        "cityCn": "焙固镇",
        "locationDetailCn": "焙固镇",
        "giverCn": "莉普",
        "effectCn": "等级100以下",
        "aliases": [
          "超能徽章",
          "超能",
          "道馆徽章(超能力)",
          "焙固镇",
          "焙固",
          "莉普"
        ]
      }
    ]
  }
];

export const ALL_OFFICIAL_BADGES: OfficialBadgeDef[] = BADGE_REGION_GROUPS.flatMap(g => g.badges);
export const TOTAL_OFFICIAL_BADGE_COUNT = ALL_OFFICIAL_BADGES.length;
export const TOTAL_ALL_COLLECTIBLE_BADGES = TOTAL_OFFICIAL_BADGE_COUNT + TOTAL_HONOR_MEDAL_COUNT;

export function getBadgeIconCandidates(dir: string, no: number): string[] {
  return BADGE_CDN_BASES.map(base => base + dir + '/' + no + '.png');
}

export function normalizeRegionShortName(region?: string): string {
  const s = String(region || '').trim();
  if (!s) return '关都';
  for (const g of BADGE_REGION_GROUPS) {
    if (s.includes(g.region)) return g.region;
  }
  return '关都';
}

function normBadgeToken(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/Ｚ/g, 'Z')
    .replace(/徽章$/g, '')
    .replace(/道馆$/g, '')
    .replace(/[\s·・:：\-—_()（）【】]/g, '')
    .toLowerCase();
}

export function canonicalBadgeLabel(badge: OfficialBadgeDef): string {
  const sameNameCount = ALL_OFFICIAL_BADGES.filter(b => b.nameCn === badge.nameCn).length;
  return sameNameCount > 1 ? badge.region + '·' + badge.nameCn : badge.nameCn;
}

export function canonicalHonorMedalLabel(medal: HonorMedalDef): string {
  return medal.nameCn;
}

export function findAnyBadgeOrMedalById(id: string):
  | { kind: 'gym'; def: OfficialBadgeDef; label: string }
  | { kind: 'honor'; def: HonorMedalDef; label: string }
  | null {
  const gym = ALL_OFFICIAL_BADGES.find(b => b.id === id);
  if (gym) return { kind: 'gym', def: gym, label: canonicalBadgeLabel(gym) };
  const honor = ALL_HONOR_MEDALS.find(m => m.id === id);
  if (honor) return { kind: 'honor', def: honor, label: canonicalHonorMedalLabel(honor) };
  return null;
}

export interface ResolvedBadgeCase {
  ownedBadgeIds: Set<string>;
  ownedHonorIds: Set<string>;
  matchedRawByBadgeId: Record<string, string>;
  extraCustomBadges: string[];
  totalGymOwned: number;
  totalHonorOwned: number;
  totalOwned: number;
  byRegionCounts: Record<string, { owned: number; total: number }>;
  byCategoryCounts: Record<BadgeGalleryCategoryId, { owned: number; total: number }>;
  byCareerSubGroupCounts: Record<CareerSubGroupId, { owned: number; total: number }>;
}

const NON_GYM_HONOR_HINT_RE =
  /缎带|华丽|冠军|大会|奖杯|奖章|象征|印花|打印|对战塔|对战树|对战地铁|对战屋|开拓区|学徽|育成|监察官|勋章|徽记|护符|公主钥匙|橘子群岛|南十字星|珊瑚眼|海宝|刺壳|琉璃|纪念|搭档|羁绊|努力|足迹|闪光|名人堂|殿堂|洗翠|八大师|好莱坞|演艺|银幕|霸主|彩虹火箭队|图鉴|证书|表彰状|水都|奥多马雷|心之水滴|波导勇者|欧鲁德朗|风来城|风节|永火之风|欧雷|净化者/;

function matchHonorMedal(rawTok: string): HonorMedalDef | undefined {
  const nFull = normBadgeToken(rawTok);
  if (!nFull) return undefined;
  const exact = ALL_HONOR_MEDALS.find(m => {
    if (m.id.toLowerCase() === nFull) return true;
    if (normBadgeToken(m.nameCn) === nFull) return true;
    if (normBadgeToken(m.nameEn) === nFull) return true;
    return m.aliases.some(a => normBadgeToken(a) === nFull);
  });
  if (exact) return exact;
  // Loose containment match on distinctive names/aliases (>=3 chars)
  const nCompact = nFull.replace(/(荣誉|纪念|优胜|特别|正式|官方|联盟)/g, '');
  return ALL_HONOR_MEDALS.find(m => {
    const nm = normBadgeToken(m.nameCn);
    if (nm.length >= 3 && (nFull.includes(nm) || nCompact.includes(nm))) return true;
    return m.aliases.some(a => {
      const na = normBadgeToken(a);
      return (
        na.length >= 3 &&
        (nFull.includes(na) ||
          nCompact.includes(na) ||
          (nFull.length >= 3 && na.includes(nFull)) ||
          (nCompact.length >= 3 && na.includes(nCompact)))
      );
    });
  });
}

function pickNextUnownedRouteHonor(rawTok: string, ownedHonorIds: Set<string>): HonorMedalDef | undefined {
  const s = String(rawTok || '').trim();
  let pool: HonorMedalDef[] = [];
  if (/护符/.test(s)) {
    pool = ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'wild');
  } else if (/徽记/.test(s)) {
    pool = ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'org');
  } else if (/学徽/.test(s)) {
    pool = ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'academic');
  } else if (/育成章/.test(s)) {
    pool = ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'care');
  } else if (/警务|君莎|搜查|秩序|巡警|专案/.test(s) && /勋章/.test(s)) {
    pool = ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'order');
  } else if (/缎带/.test(s) && !/冠军|努力|足迹|挚友|经典|许愿|纪念/.test(s)) {
    pool = ALL_HONOR_MEDALS.filter(m => m.category === 'contest');
  }
  return pool.find(m => !ownedHonorIds.has(m.id));
}

function assignHonorWithRouteFallback(
  rawTok: string,
  rawStr: string,
  ownedHonorIds: Set<string>,
  matchedRawByBadgeId: Record<string, string>,
): HonorMedalDef | undefined {
  const hit = matchHonorMedal(rawTok);
  if (hit && !ownedHonorIds.has(hit.id)) {
    ownedHonorIds.add(hit.id);
    matchedRawByBadgeId[hit.id] = rawStr;
    return hit;
  }
  if (hit && ownedHonorIds.has(hit.id) && matchedRawByBadgeId[hit.id] === rawStr) {
    return hit;
  }
  // Free-form route award from story LLM (e.g. "森林叶影护符", "火箭队据点徽记", "华蓝华丽缎带")
  // -> automatically fill next unowned slot in that route's gallery while preserving original title!
  const nextSlot = pickNextUnownedRouteHonor(rawTok, ownedHonorIds);
  if (nextSlot) {
    ownedHonorIds.add(nextSlot.id);
    matchedRawByBadgeId[nextSlot.id] = rawStr;
    return nextSlot;
  }
  return hit;
}

/**
 * Resolve free-form trainer.badges strings across ALL 80 official 9-region Gym Badges AND
 * ALL 85 other-route Honor Medals (Contest Ribbons, Regional Champions, Battle Tower/Frontier Symbols,
 * Career/Org/Wild Charms, Memorial Ribbons), plus preserve any custom story awards.
 */
export function resolveBadgeCase(rawBadges: string[] | undefined | null, currentRegion?: string): ResolvedBadgeCase {
  const ownedBadgeIds = new Set<string>();
  const ownedHonorIds = new Set<string>();
  const matchedRawByBadgeId: Record<string, string> = {};
  const extraCustomBadges: string[] = [];
  const preferredRegion = normalizeRegionShortName(currentRegion);

  const items = Array.isArray(rawBadges) ? rawBadges : [];

  for (const entry of items) {
    const rawStr = String(entry || '').trim();
    if (!rawStr) continue;

    const segments = rawStr
      .replace(/｜/g, '|')
      .split('|')
      .map(s => s.trim())
      .filter(Boolean);

    for (const seg of segments) {
      // Support shorthand route count like "缎带3" / "护符:5" / "学徽2" / "徽记3" / "育成章2" / "勋章4"
      const routeCountMatch = seg.match(/^(缎带|学徽|育成章|奖章|勋章|徽记|护符)\s*[:：]?\s*(\d+)$/);
      if (routeCountMatch) {
        const noun = routeCountMatch[1];
        const cnt = Math.max(0, Number(routeCountMatch[2]));
        const pool =
          noun === '缎带'
            ? ALL_HONOR_MEDALS.filter(m => m.category === 'contest')
            : noun === '学徽'
              ? ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'academic')
              : noun === '育成章'
                ? ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'care')
                : noun === '奖章'
                  ? ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'craft')
                  : noun === '勋章'
                    ? ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'order')
                    : noun === '徽记'
                      ? ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'org')
                      : ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === 'wild');
        for (let i = 0; i < Math.min(cnt, pool.length); i++) {
          ownedHonorIds.add(pool[i].id);
          matchedRawByBadgeId[pool[i].id] = rawStr;
        }
        continue;
      }

      // First check if the entire segment directly matches an Honor Medal (prevents e.g. "神奥冠军奖章" from being stripped into "冠军奖章")
      if (NON_GYM_HONOR_HINT_RE.test(seg) && !/[,，、]/.test(seg)) {
        const directHonor = assignHonorWithRouteFallback(seg, rawStr, ownedHonorIds, matchedRawByBadgeId);
        if (directHonor) {
          continue;
        }
      }

      let explicitRegion: string | null = null;
      let body = seg;

      const colonIdx = seg.search(/[:：·・]/);
      if (colonIdx > 0) {
        const left = seg.slice(0, colonIdx).trim();
        const foundReg = BADGE_REGION_GROUPS.find(g => left === g.region || left === g.regionFull || left.includes(g.region));
        if (foundReg && !NON_GYM_HONOR_HINT_RE.test(seg)) {
          explicitRegion = foundReg.region;
          body = seg.slice(colonIdx + 1).trim();
        }
      }

      if (!body) continue;

      const tokens = body
        .split(/[,，、]/)
        .map(s => s.trim())
        .filter(Boolean);

      for (const tok of tokens) {
        if (/^\d+$/.test(tok) && explicitRegion) {
          const grp = BADGE_REGION_GROUPS.find(g => g.region === explicitRegion);
          if (grp) {
            const cnt = Math.min(grp.badges.length, Math.max(0, Number(tok)));
            for (let i = 0; i < cnt; i++) {
              ownedBadgeIds.add(grp.badges[i].id);
              matchedRawByBadgeId[grp.badges[i].id] = rawStr;
            }
            continue;
          }
        }

        // Try Honor Medal first when token looks like a non-gym ribbon/medal/symbol/charm
        if (NON_GYM_HONOR_HINT_RE.test(tok)) {
          const honorHit = assignHonorWithRouteFallback(tok, rawStr, ownedHonorIds, matchedRawByBadgeId);
          if (!honorHit && !extraCustomBadges.includes(rawStr)) {
            // Never fall through to fuzzy Gym Badge matching (e.g. prevent "彩虹火箭队纪念章" from matching 关都·彩虹徽章)
            extraCustomBadges.push(rawStr);
          }
          continue;
        }

        let regHint = explicitRegion;
        let cleanTok = tok;
        if (!regHint) {
          const hitReg = BADGE_REGION_GROUPS.find(g => tok.startsWith(g.regionFull) || tok.startsWith(g.region));
          if (hitReg) {
            regHint = hitReg.region;
            cleanTok = tok
              .replace(hitReg.regionFull, '')
              .replace(hitReg.region, '')
              .replace(/^[·・:：\-\s]+/, '')
              .trim();
          }
        }

        const nTok = normBadgeToken(cleanTok || tok);
        if (!nTok) continue;

        const searchPool = regHint
          ? BADGE_REGION_GROUPS.find(g => g.region === regHint)?.badges || ALL_OFFICIAL_BADGES
          : ALL_OFFICIAL_BADGES;

        const candidates = searchPool.filter(b => {
          if (b.id.toLowerCase() === nTok) return true;
          if (normBadgeToken(b.nameCn) === nTok) return true;
          if (b.altNameCn && normBadgeToken(b.altNameCn) === nTok) return true;
          if (b.nameEn && normBadgeToken(b.nameEn) === nTok) return true;
          return b.aliases.some(a => normBadgeToken(a) === nTok);
        });

        let matched: OfficialBadgeDef | undefined;
        if (candidates.length === 1) {
          matched = candidates[0];
        } else if (candidates.length > 1) {
          matched = candidates.find(c => c.region === preferredRegion) || candidates[0];
        } else {
          const loose = searchPool.filter(b => {
            const nm = normBadgeToken(b.nameCn);
            const city = normBadgeToken(b.cityCn);
            return (nm.length >= 2 && nTok.includes(nm)) || (city.length >= 2 && nTok.includes(city));
          });
          if (loose.length > 0) {
            matched = loose.find(c => c.region === preferredRegion) || loose[0];
          }
        }

        if (matched) {
          ownedBadgeIds.add(matched.id);
          matchedRawByBadgeId[matched.id] = rawStr;
        } else {
          // Final fallback against Honor Medals before putting in extraCustomBadges
          const honorFallback = matchHonorMedal(tok);
          if (honorFallback) {
            ownedHonorIds.add(honorFallback.id);
            matchedRawByBadgeId[honorFallback.id] = rawStr;
          } else if (!extraCustomBadges.includes(rawStr)) {
            extraCustomBadges.push(rawStr);
          }
        }
      }
    }
  }

  const byRegionCounts: Record<string, { owned: number; total: number }> = {};
  for (const g of BADGE_REGION_GROUPS) {
    let owned = 0;
    for (const b of g.badges) {
      if (ownedBadgeIds.has(b.id)) owned++;
    }
    byRegionCounts[g.region] = { owned, total: g.badges.length };
  }

  const countHonors = (cat: Exclude<BadgeGalleryCategoryId, 'gym'>) => {
    const list = ALL_HONOR_MEDALS.filter(m => m.category === cat);
    return { owned: list.filter(m => ownedHonorIds.has(m.id)).length, total: list.length };
  };

  const byCategoryCounts: Record<BadgeGalleryCategoryId, { owned: number; total: number }> = {
    gym: { owned: ownedBadgeIds.size, total: TOTAL_OFFICIAL_BADGE_COUNT },
    contest: countHonors('contest'),
    champion: countHonors('champion'),
    tower: countHonors('tower'),
    career: countHonors('career'),
    memorial: countHonors('memorial'),
  };

  const countCareer = (sg: CareerSubGroupId) => {
    const list = ALL_HONOR_MEDALS.filter(m => m.careerSubGroup === sg);
    return { owned: list.filter(m => ownedHonorIds.has(m.id)).length, total: list.length };
  };

  const byCareerSubGroupCounts: Record<CareerSubGroupId, { owned: number; total: number }> = {
    academic: countCareer('academic'),
    care: countCareer('care'),
    craft: countCareer('craft'),
    order: countCareer('order'),
    org: countCareer('org'),
    wild: countCareer('wild'),
  };

  return {
    ownedBadgeIds,
    ownedHonorIds,
    matchedRawByBadgeId,
    extraCustomBadges,
    totalGymOwned: ownedBadgeIds.size,
    totalHonorOwned: ownedHonorIds.size,
    totalOwned: ownedBadgeIds.size + ownedHonorIds.size,
    byRegionCounts,
    byCategoryCounts,
    byCareerSubGroupCounts,
  };
}
