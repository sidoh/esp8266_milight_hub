export type StudioLang = 'en' | 'zh-CN';

export function detectStudioLang(): StudioLang {
  try {
    const saved = localStorage.getItem('milight_studio_lang') || localStorage.getItem('i18nextLng') || '';
    if (/^zh/i.test(saved)) return 'zh-CN';
    if (/^en/i.test(saved)) return 'en';
  } catch {}
  if (typeof navigator !== 'undefined' && /^zh/i.test(navigator.language || '')) return 'zh-CN';
  return 'en';
}

export function saveStudioLang(lang: StudioLang): void {
  try {
    localStorage.setItem('milight_studio_lang', lang);
  } catch {}
}

export const STUDIO_UI_TEXT: Record<StudioLang, Record<string, string>> = {
  en: {
    studioTitle: 'Smart Zone Lighting Studio',
    studioSubtitle: 'Live zone status, quick controls, and 1:1 MiBoxer 2.4GHz hardware assignment',
    yourZones: 'Your Lighting Zones',
    zonesHint: 'Click "Change Light" on any zone tile to assign the exact MiBoxer bulb, downlight, controller, or sensor installed in that room.',
    newBridge: '+ Zone Bridge',
    showCatalog: 'Browse 2.4GHz Hardware Catalog',
    hideCatalog: 'Hide Hardware Catalog',
    assignLight: 'Assign Light Type',
    changeLight: 'Change Light',
    unassignedFixture: 'No fixture model assigned yet',
    powerOn: 'ON',
    powerOff: 'OFF',
    brightness: 'Brightness',
    colorTemp: 'Color Temp',
    activeTargetBanner: 'Assigning hardware to zone:',
    chooseCategory: 'Category:',
    all24Ghz: 'All 2.4GHz',
    searchPlaceholder: 'Search model code, wattage, lumen, IP rating (e.g. FUT109, FUTC12, HR5, IP66)...',
    targetZone: 'Assign To Zone:',
    showingCount: 'Showing {shown} of {total} verified 2.4GHz products',
    specBtn: 'Specs',
    assignBtn: 'Assign to Zone',
    assignedBtn: 'Assigned ✓',
    keyFeatures: 'Key Features & 2.4GHz Capabilities',
    defaultFeatureDesc: 'Direct 2.4GHz RF control via ESP32 MiLight Hub with auto-transmitting mesh sync.',
    specTableTitle: 'Technical Specification',
    productCode: 'Product Code',
    openEuSite: 'View on miboxer.eu ↗',
    downloadPdf: 'User Manual (PDF) ↗',
    assignModalCta: 'Assign {sku} to {zone}',
  },
  'zh-CN': {
    studioTitle: '智能分区灯光控制台',
    studioSubtitle: '实时分区状态监控、快捷调光与 MiBoxer 2.4GHz 灯具/控制器一对一绑定',
    yourZones: '当前灯光分区 (Zones)',
    zonesHint: '点击任意分区卡片上的「更换灯具型号」，即可从下方目录为该房间绑定实际安装的灯泡、筒灯、灯带控制器或传感器。',
    newBridge: '+ 新建分区桥接',
    showCatalog: '展开 2.4GHz 灯具与控制器目录',
    hideCatalog: '收起硬件产品目录',
    assignLight: '选择灯具型号',
    changeLight: '更换灯具型号',
    unassignedFixture: '尚未绑定具体灯具型号',
    powerOn: '已开启',
    powerOff: '已关闭',
    brightness: '亮度',
    colorTemp: '色温',
    activeTargetBanner: '当前正在为该分区选择硬件：',
    chooseCategory: '产品分类：',
    all24Ghz: '全部 2.4GHz 设备',
    searchPlaceholder: '搜索型号、功率、光通量、防护等级（如 FUT109、FUTC12、HR5、IP66）...',
    targetZone: '目标绑定分区：',
    showingCount: '当前显示 {shown} / 共 {total} 款已验证 2.4GHz 设备',
    specBtn: '详细参数',
    assignBtn: '绑定至此分区',
    assignedBtn: '当前已绑定 ✓',
    keyFeatures: '核心功能与 2.4GHz 特性',
    defaultFeatureDesc: '支持 ESP32 MiLight Hub 2.4GHz 射频直连控制及灯具间信号自动转发同步。',
    specTableTitle: '技术规格参数',
    productCode: '产品型号',
    openEuSite: '在 miboxer.eu 查看 ↗',
    downloadPdf: '下载说明书 (PDF) ↗',
    assignModalCta: '将 {sku} 绑定至 {zone}',
  },
};

export const CATEGORY_ZH: Record<string, string> = {
  'LED Controllers': 'LED 灯带控制器',
  '230V Solutions': '230V 强电调光/开关',
  'Interior Lighting': '室内照明灯具',
  'Outdoor Lighting': '户外庭院/投光灯',
  'Stair Lighting': '智能楼梯照明',
  'Sensors & RF Bridges': '2.4GHz 传感器',
};

export const SUBCATEGORY_ZH: Record<string, string> = {
  'Bulbs': '智能球泡灯',
  'Candle Bulbs': '蜡烛灯泡',
  'Downlights': '嵌入式筒灯',
  'Spotlights': '射灯系列',
  'Garden Lights': '庭院插地灯',
  'Floodlights': '户外投光灯',
  'Wall Washer': '户外洗墙灯',
  'SPI / Pixel (DDP)': 'SPI 幻彩像素 (DDP)',
  'Sensors & Gateways': '无线传感器',
  'Interior Lighting': '室内照明',
  'Outdoor Lighting': '户外照明',
  'LED Controllers': 'LED 控制器',
  '230V Solutions': '230V 强电控制',
  'Stair Lighting': '楼梯控制器',
};

export const CAPABILITY_LABELS: Record<StudioLang, Record<string, string>> = {
  en: {
    rgb_cct: 'RGB+CCT',
    rgbw: 'RGBW',
    cct: 'CCT / Dual White',
    rgb: 'RGB',
    dimmer: 'Dimmer / Switch',
    spi_ddp: 'SPI / Pixel (DDP)',
    sensor: 'Sensor (PIR / Radar)',
  },
  'zh-CN': {
    rgb_cct: 'RGB+CCT 全彩双色温',
    rgbw: 'RGBW 四合一',
    cct: 'CCT 双色温',
    rgb: 'RGB 彩色',
    dimmer: '单色调光 / 强电开关',
    spi_ddp: 'SPI 幻彩像素 (DDP)',
    sensor: '人体/雷达传感器',
  },
};

export const SPEC_KEY_ZH: Record<string, string> = {
  'Model No': '产品型号',
  'Model No.': '产品型号',
  'Product Name': '产品名称',
  'Input Voltage': '输入电压',
  'Working Voltage': '工作电压',
  'Output Voltage': '输出电压',
  'Output Current': '输出电流',
  'Output': '输出参数',
  'Total Output': '最大总输出',
  'Total Output Max': '最大总电流',
  'Power': '额定功率',
  'Standby Power': '待机功耗',
  'Base Type': '灯头规格',
  'Color Temperature': '色温范围',
  'Color temperature': '色温范围',
  'Luminous Flux': '光通量',
  'Luminous Efficiency': '光效',
  'CRI': '显色指数 (CRI)',
  'PF': '功率因数 (PF)',
  'Beam Angle': '光束角',
  'IP Rating': '防护等级',
  'IP Rate': '防护等级',
  'IP rate': '防护等级',
  'Protocol': '无线协议',
  'Communication': '通信方式',
  'RF': '射频频段',
  'Control Signal': '控制信号',
  'Control Distance': '遥控距离',
  '2.4G Control Distance': '2.4G 遥控距离',
  'Working Temperature': '工作温度',
  'Dimming Grayscale': '调光灰阶',
  'Dimming Range': '调光范围',
  'Dimming Curve': '调光曲线',
  'Size': '产品尺寸',
  'Dimensions': '外形尺寸',
  'Cutout Size': '开孔尺寸',
  'Detection Angle': '感应角度',
  'Detection Distance': '感应距离',
  'Microwave Frequency': '微波雷达频率',
};

export function translateSpecKey(key: string, lang: StudioLang): string {
  if (lang !== 'zh-CN') return key;
  return SPEC_KEY_ZH[key] || key;
}