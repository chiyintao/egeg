import type { MorphologyBreakdown, MorphologyPart } from '@/types';

export interface MorphemeEntry {
  readonly form: string;
  readonly meaning: string;
  /** Optional phonological constraint for assimilated prefixes (e.g. `il-` before `l`). */
  readonly beforeChars?: string;
  /** Whether this prefix is unambiguous enough for Tier-2 free-stem fallback without a known Latin root. */
  readonly safeStandalone?: boolean;
}

/**
 * Curated Kaoyan English I prefix dictionary (130+ entries, including productive Greek/Latin & assimilated forms).
 */
export const PREFIX_DICT: readonly MorphemeEntry[] = [
  // Long & unmistakable academic prefixes (6+ chars)
  { form: 'counter', meaning: '相反、对抗', safeStandalone: true },
  { form: 'electro', meaning: '电、电子', safeStandalone: true },
  { form: 'circum', meaning: '周围、环绕', safeStandalone: true },
  { form: 'contra', meaning: '相反、反对', safeStandalone: true },
  { form: 'contro', meaning: '相反、对抗', safeStandalone: true },
  { form: 'hetero', meaning: '异、不同', safeStandalone: true },
  { form: 'physio', meaning: '自然、生理', safeStandalone: true },
  { form: 'pseudo', meaning: '伪、假', safeStandalone: true },
  { form: 'psycho', meaning: '心理、精神', safeStandalone: true },
  { form: 'techno', meaning: '技术、工艺', safeStandalone: true },
  { form: 'thermo', meaning: '热、温度', safeStandalone: true },
  { form: 'chrono', meaning: '时间', safeStandalone: true },
  { form: 'quadri', meaning: '四、四倍', safeStandalone: true },
  { form: 'after', meaning: '在…之后', safeStandalone: true },
  { form: 'amphi', meaning: '两栖、双面', safeStandalone: true },
  { form: 'astro', meaning: '星体、宇宙', safeStandalone: true },
  { form: 'audio', meaning: '听觉、声音', safeStandalone: true },
  { form: 'centi', meaning: '百、百分之一', safeStandalone: true },
  { form: 'chron', meaning: '时间', safeStandalone: true },
  { form: 'cyber', meaning: '网络、控制', safeStandalone: true },
  { form: 'extra', meaning: '超出、额外', safeStandalone: true },
  { form: 'hydro', meaning: '水、液体', safeStandalone: true },
  { form: 'hyper', meaning: '过度、超级', safeStandalone: true },
  { form: 'infra', meaning: '在…下、基础', safeStandalone: true },
  { form: 'inter', meaning: '相互、在…之间', safeStandalone: true },
  { form: 'intra', meaning: '内部、在内', safeStandalone: true },
  { form: 'intro', meaning: '向内、进入', safeStandalone: true },
  { form: 'macro', meaning: '宏观、巨大', safeStandalone: true },
  { form: 'micro', meaning: '微观、微小', safeStandalone: true },
  { form: 'milli', meaning: '千、千分之一', safeStandalone: true },
  { form: 'multi', meaning: '多、多样', safeStandalone: true },
  { form: 'neuro', meaning: '神经', safeStandalone: true },
  { form: 'ortho', meaning: '正、直', safeStandalone: true },
  { form: 'paleo', meaning: '古、远古', safeStandalone: true },
  { form: 'penta', meaning: '五', safeStandalone: true },
  { form: 'photo', meaning: '光、摄影', safeStandalone: true },
  { form: 'proto', meaning: '原始、第一', safeStandalone: true },
  { form: 'psych', meaning: '心理、精神', safeStandalone: true },
  { form: 'quasi', meaning: '准、类似', safeStandalone: true },
  { form: 'radio', meaning: '辐射、无线电', safeStandalone: true },
  { form: 'retro', meaning: '向后、回溯', safeStandalone: true },
  { form: 'socio', meaning: '社会', safeStandalone: true },
  { form: 'super', meaning: '超级、在上', safeStandalone: true },
  { form: 'supra', meaning: '超越、在上', safeStandalone: true },
  { form: 'tetra', meaning: '四', safeStandalone: true },
  { form: 'trans', meaning: '跨越、转移', safeStandalone: true },
  { form: 'ultra', meaning: '极端、超越', safeStandalone: true },
  { form: 'under', meaning: '在下、不足', safeStandalone: true },

  // 4-char prefixes
  { form: 'aero', meaning: '空气、航空', safeStandalone: true },
  { form: 'agri', meaning: '农业、田野', safeStandalone: true },
  { form: 'allo', meaning: '异、其他', safeStandalone: true },
  { form: 'alti', meaning: '高、高度', safeStandalone: true },
  { form: 'ambi', meaning: '两、双', safeStandalone: true },
  { form: 'ante', meaning: '在前、预先', safeStandalone: true },
  { form: 'anti', meaning: '反对、抗', safeStandalone: true },
  { form: 'arch', meaning: '首要、主导', safeStandalone: true },
  { form: 'auto', meaning: '自我、自动', safeStandalone: true },
  { form: 'back', meaning: '向后、回', safeStandalone: true },
  { form: 'bene', meaning: '善、好', safeStandalone: true },
  { form: 'cata', meaning: '向下、彻底', safeStandalone: true },
  { form: 'cent', meaning: '百', safeStandalone: false },
  { form: 'deca', meaning: '十', safeStandalone: true },
  { form: 'deci', meaning: '十分之一', safeStandalone: true },
  { form: 'demi', meaning: '半', safeStandalone: true },
  { form: 'down', meaning: '向下、降低', safeStandalone: true },
  { form: 'endo', meaning: '内部', safeStandalone: true },
  { form: 'equi', meaning: '相等、平衡', safeStandalone: true },
  { form: 'euro', meaning: '欧洲', safeStandalone: true },
  { form: 'ever', meaning: '永远、持续', safeStandalone: true },
  { form: 'fore', meaning: '在前、预先', safeStandalone: true },
  { form: 'giga', meaning: '十亿、巨大', safeStandalone: true },
  { form: 'half', meaning: '一半', safeStandalone: true },
  { form: 'hemi', meaning: '半', safeStandalone: true },
  { form: 'hemo', meaning: '血液', safeStandalone: true },
  { form: 'hexa', meaning: '六', safeStandalone: true },
  { form: 'homo', meaning: '相同、同质', safeStandalone: true },
  { form: 'hypo', meaning: '在…下、偏低', safeStandalone: true },
  { form: 'idio', meaning: '独特、个人', safeStandalone: true },
  { form: 'kilo', meaning: '千', safeStandalone: true },
  { form: 'male', meaning: '恶、不良', safeStandalone: false },
  { form: 'mega', meaning: '百万、巨大', safeStandalone: true },
  { form: 'meta', meaning: '变化、超越', safeStandalone: true },
  { form: 'mini', meaning: '微、小', safeStandalone: true },
  { form: 'mono', meaning: '单一', safeStandalone: true },
  { form: 'octa', meaning: '八', safeStandalone: true },
  { form: 'octo', meaning: '八', safeStandalone: true },
  { form: 'omni', meaning: '全部、无所不', safeStandalone: true },
  { form: 'over', meaning: '过度、在上', safeStandalone: true },
  { form: 'para', meaning: '旁边、辅助', safeStandalone: true },
  { form: 'pent', meaning: '五', safeStandalone: false },
  { form: 'peri', meaning: '周围、附近', safeStandalone: true },
  { form: 'poly', meaning: '多、复数', safeStandalone: true },
  { form: 'post', meaning: '在…之后', safeStandalone: true },
  { form: 'quad', meaning: '四', safeStandalone: true },
  { form: 'self', meaning: '自我', safeStandalone: true },
  { form: 'semi', meaning: '半、部分', safeStandalone: true },
  { form: 'step', meaning: '继、跨步', safeStandalone: false },
  { form: 'vice', meaning: '副、代理', safeStandalone: true },
  { form: 'well', meaning: '良好、充分', safeStandalone: true },
  { form: 'with', meaning: '向后、抵制', safeStandalone: false },

  // 3-char prefixes
  { form: 'abs', meaning: '脱离、远离', safeStandalone: false },
  { form: 'ana', meaning: '向上、拆解', safeStandalone: false },
  { form: 'apo', meaning: '离开、远离', safeStandalone: false },
  { form: 'bio', meaning: '生命、生物', safeStandalone: true },
  { form: 'col', meaning: '共同、一起', beforeChars: 'l', safeStandalone: false },
  { form: 'com', meaning: '共同、加强', beforeChars: 'bmp', safeStandalone: false },
  { form: 'con', meaning: '共同、加强', safeStandalone: false },
  { form: 'cor', meaning: '共同、相互', beforeChars: 'r', safeStandalone: false },
  { form: 'dia', meaning: '穿过、对立', safeStandalone: true },
  { form: 'dif', meaning: '分开、不同', beforeChars: 'f', safeStandalone: false },
  { form: 'dis', meaning: '否定、分离', safeStandalone: true },
  { form: 'dys', meaning: '不良、失调', safeStandalone: true },
  { form: 'eco', meaning: '生态、环境', safeStandalone: true },
  { form: 'epi', meaning: '在…上、外加', safeStandalone: false },
  { form: 'exo', meaning: '外部、向外', safeStandalone: true },
  { form: 'geo', meaning: '地球、地理', safeStandalone: true },
  { form: 'iso', meaning: '相等、同', safeStandalone: true },
  { form: 'mal', meaning: '坏、不良', safeStandalone: true },
  { form: 'mid', meaning: '中间', safeStandalone: true },
  { form: 'mis', meaning: '错误、不良', safeStandalone: true },
  { form: 'neo', meaning: '新、现代', safeStandalone: true },
  { form: 'non', meaning: '非、无', safeStandalone: true },
  { form: 'out', meaning: '超出、向外', safeStandalone: true },
  { form: 'pan', meaning: '全、泛', safeStandalone: true },
  { form: 'per', meaning: '贯穿、彻底', safeStandalone: false },
  { form: 'pre', meaning: '预先、在前', safeStandalone: true },
  { form: 'pro', meaning: '向前、支持', safeStandalone: false },
  { form: 'sub', meaning: '在下、次级', safeStandalone: true },
  { form: 'suc', meaning: '在下、紧随', beforeChars: 'c', safeStandalone: false },
  { form: 'suf', meaning: '在下、承受', beforeChars: 'f', safeStandalone: false },
  { form: 'sug', meaning: '在下、暗中', beforeChars: 'g', safeStandalone: false },
  { form: 'sup', meaning: '在下、支撑', beforeChars: 'p', safeStandalone: false },
  { form: 'sur', meaning: '在…之上、超过', safeStandalone: true },
  { form: 'sus', meaning: '在下、向上托', safeStandalone: false },
  { form: 'sym', meaning: '共同、相同', beforeChars: 'bmp', safeStandalone: true },
  { form: 'syn', meaning: '共同、同步', safeStandalone: true },
  { form: 'sys', meaning: '共同、系统', safeStandalone: false },
  { form: 'tri', meaning: '三、三重', safeStandalone: true },
  { form: 'uni', meaning: '单一、统一', safeStandalone: true },

  // 2-char & 1-char prefixes (strictly gated in matching to prevent false splits)
  { form: 'ab', meaning: '离开、相反', safeStandalone: false },
  { form: 'ac', meaning: '朝向、加强', beforeChars: 'cq', safeStandalone: false },
  { form: 'ad', meaning: '朝向、加强', safeStandalone: false },
  { form: 'af', meaning: '朝向、加强', beforeChars: 'f', safeStandalone: false },
  { form: 'ag', meaning: '朝向、加强', beforeChars: 'g', safeStandalone: false },
  { form: 'al', meaning: '朝向、加强', beforeChars: 'l', safeStandalone: false },
  { form: 'an', meaning: '无、非', safeStandalone: false },
  { form: 'ap', meaning: '朝向、加强', beforeChars: 'p', safeStandalone: false },
  { form: 'ar', meaning: '朝向、加强', beforeChars: 'r', safeStandalone: false },
  { form: 'as', meaning: '朝向、加强', beforeChars: 's', safeStandalone: false },
  { form: 'at', meaning: '朝向、加强', beforeChars: 't', safeStandalone: false },
  { form: 'be', meaning: '使成为、围绕', safeStandalone: false },
  { form: 'bi', meaning: '二、双', safeStandalone: false },
  { form: 'co', meaning: '共同、合作', safeStandalone: false },
  { form: 'de', meaning: '向下、去除、反转', safeStandalone: false },
  { form: 'di', meaning: '分开、二', safeStandalone: false },
  { form: 'ec', meaning: '向外、出', safeStandalone: false },
  { form: 'ef', meaning: '向外、出', beforeChars: 'f', safeStandalone: false },
  { form: 'em', meaning: '使进入、置于内', beforeChars: 'bmp', safeStandalone: false },
  { form: 'en', meaning: '使成为、置于内', safeStandalone: false },
  { form: 'eu', meaning: '好、优', safeStandalone: false },
  { form: 'ex', meaning: '向外、前任', safeStandalone: false },
  { form: 'il', meaning: '不、向内', beforeChars: 'l', safeStandalone: false },
  { form: 'im', meaning: '不、向内', beforeChars: 'bmp', safeStandalone: false },
  { form: 'in', meaning: '不、向内', safeStandalone: false },
  { form: 'ir', meaning: '不、向内', beforeChars: 'r', safeStandalone: false },
  { form: 'ob', meaning: '对着、反对', safeStandalone: false },
  { form: 'oc', meaning: '对着、朝向', beforeChars: 'c', safeStandalone: false },
  { form: 'of', meaning: '对着、反对', beforeChars: 'f', safeStandalone: false },
  { form: 'op', meaning: '对着、反对', beforeChars: 'p', safeStandalone: false },
  { form: 're', meaning: '再次、向回', safeStandalone: false },
  { form: 'se', meaning: '分开、脱离', safeStandalone: false },
  { form: 'un', meaning: '否定、解开', safeStandalone: false },
  { form: 'up', meaning: '向上、提升', safeStandalone: false },
  { form: 'e', meaning: '向外、出', safeStandalone: false },
];

/**
 * Curated Kaoyan English I Latin/Greek root dictionary (120+ canonical root entries with spelling variants).
 */
export const ROOT_DICT: readonly MorphemeEntry[] = [
  // Core high-frequency Latin/Greek roots from Kaoyan English I
  { form: 'spect', meaning: '看、观察' },
  { form: 'spic', meaning: '看、察觉' },
  { form: 'spec', meaning: '看、种类' },
  { form: 'dict', meaning: '说、断言' },
  { form: 'dic', meaning: '说、宣称' },
  { form: 'duct', meaning: '引导、带来' },
  { form: 'duc', meaning: '引导、带领' },
  { form: 'fer', meaning: '带来、承担' },
  { form: 'ject', meaning: '投掷、扔' },
  { form: 'miss', meaning: '送、派遣' },
  { form: 'mit', meaning: '送、发出' },
  { form: 'puls', meaning: '推动、驱使' },
  { form: 'pel', meaning: '推动、驱赶' },
  { form: 'pos', meaning: '放置、摆放' },
  { form: 'pon', meaning: '放置、提出' },
  { form: 'press', meaning: '压、挤' },
  { form: 'script', meaning: '写、文字' },
  { form: 'scrib', meaning: '写、描绘' },
  { form: 'sent', meaning: '感觉、同意' },
  { form: 'sens', meaning: '感觉、理智' },
  { form: 'sist', meaning: '站立、坚持' },
  { form: 'stat', meaning: '站立、状态' },
  { form: 'stit', meaning: '建立、站立' },
  { form: 'tain', meaning: '握住、保持' },
  { form: 'ten', meaning: '握住、保持' },
  { form: 'tin', meaning: '握住、延续' },
  { form: 'tract', meaning: '拉、吸引' },
  { form: 'vert', meaning: '转、转向' },
  { form: 'vers', meaning: '转、翻转' },
  { form: 'vis', meaning: '看、视觉' },
  { form: 'vid', meaning: '看、观察' },
  { form: 'cept', meaning: '拿、抓、接受' },
  { form: 'ceiv', meaning: '拿、接受' },
  { form: 'cap', meaning: '拿、抓、头' },
  { form: 'cip', meaning: '拿、抓取' },
  { form: 'ceed', meaning: '走、前进' },
  { form: 'cess', meaning: '走、让步' },
  { form: 'ced', meaning: '走、退让' },
  { form: 'clud', meaning: '关闭、包含' },
  { form: 'clus', meaning: '关闭、结束' },
  { form: 'clos', meaning: '关闭、合拢' },
  { form: 'cred', meaning: '相信、信任' },
  { form: 'curs', meaning: '跑、流向' },
  { form: 'cour', meaning: '跑、进程' },
  { form: 'cur', meaning: '跑、发生、关心' },
  { form: 'fact', meaning: '做、制造' },
  { form: 'fect', meaning: '做、作用' },
  { form: 'fac', meaning: '做、制造' },
  { form: 'fic', meaning: '做、产生' },
  { form: 'fin', meaning: '边界、结束' },
  { form: 'flect', meaning: '弯曲、转向' },
  { form: 'flex', meaning: '弯曲、灵活' },
  { form: 'flux', meaning: '流动、涌入' },
  { form: 'flu', meaning: '流动' },
  { form: 'form', meaning: '形状、形成' },
  { form: 'fract', meaning: '打破、断裂' },
  { form: 'frag', meaning: '打破、易碎' },
  { form: 'gen', meaning: '出生、产生' },
  { form: 'gress', meaning: '步、行进' },
  { form: 'grad', meaning: '步、等级' },
  { form: 'graph', meaning: '写、画、记录' },
  { form: 'gram', meaning: '写、图表' },
  { form: 'hab', meaning: '拥有、居住' },
  { form: 'hib', meaning: '拿住、展现' },
  { form: 'lect', meaning: '选择、收集、读' },
  { form: 'leg', meaning: '法律、选择、读' },
  { form: 'loqu', meaning: '说话、言辞' },
  { form: 'log', meaning: '言语、学科' },
  { form: 'manu', meaning: '手、手工' },
  { form: 'man', meaning: '手、停留' },
  { form: 'mar', meaning: '海、海洋' },
  { form: 'medi', meaning: '中间、调解' },
  { form: 'mem', meaning: '记忆、铭记' },
  { form: 'migr', meaning: '迁移、移动' },
  { form: 'min', meaning: '小、减少、突出' },
  { form: 'mob', meaning: '移动、活动' },
  { form: 'mot', meaning: '移动、驱动' },
  { form: 'mov', meaning: '移动' },
  { form: 'mut', meaning: '改变、变换' },
  { form: 'nasc', meaning: '出生、萌芽' },
  { form: 'nat', meaning: '出生、本质' },
  { form: 'gnos', meaning: '知道、认知' },
  { form: 'not', meaning: '知道、标记' },
  { form: 'nov', meaning: '新、革新' },
  { form: 'path', meaning: '感受、苦痛' },
  { form: 'ped', meaning: '脚、儿童、教育' },
  { form: 'pod', meaning: '脚、足' },
  { form: 'pend', meaning: '悬挂、称量、花费' },
  { form: 'pens', meaning: '悬挂、称量、支付' },
  { form: 'plic', meaning: '折叠、重叠' },
  { form: 'plex', meaning: '折叠、交织' },
  { form: 'ply', meaning: '折叠、回应' },
  { form: 'port', meaning: '搬运、港口' },
  { form: 'rupt', meaning: '破裂、打断' },
  { form: 'sci', meaning: '知道、科学' },
  { form: 'secut', meaning: '跟随、连续' },
  { form: 'sequ', meaning: '跟随、顺序' },
  { form: 'sec', meaning: '跟随、切割' },
  { form: 'serv', meaning: '服务、保持' },
  { form: 'sign', meaning: '记号、标记' },
  { form: 'simil', meaning: '相似、相同' },
  { form: 'simul', meaning: '同时、模仿' },
  { form: 'solut', meaning: '松开、解决' },
  { form: 'solv', meaning: '松开、溶解' },
  { form: 'spir', meaning: '呼吸、精神' },
  { form: 'struct', meaning: '建造、结构' },
  { form: 'sumpt', meaning: '拿取、消费' },
  { form: 'sum', meaning: '拿取、总计' },
  { form: 'tact', meaning: '接触、触碰' },
  { form: 'tang', meaning: '接触、触及' },
  { form: 'temp', meaning: '时间、调节' },
  { form: 'tend', meaning: '伸展、趋向' },
  { form: 'tens', meaning: '伸展、紧张' },
  { form: 'tent', meaning: '伸展、持有' },
  { form: 'term', meaning: '边界、术语' },
  { form: 'terr', meaning: '土地、恐惧' },
  { form: 'test', meaning: '证明、考验' },
  { form: 'tort', meaning: '扭曲、旋转' },
  { form: 'trib', meaning: '给予、分配' },
  { form: 'turb', meaning: '搅动、混乱' },
  { form: 'vac', meaning: '空、空缺' },
  { form: 'van', meaning: '空、消逝' },
  { form: 'vail', meaning: '价值、强壮' },
  { form: 'val', meaning: '价值、有效' },
  { form: 'vent', meaning: '来、到来' },
  { form: 'ven', meaning: '来、出现' },
  { form: 'ver', meaning: '真实、核实' },
  { form: 'vit', meaning: '生命、活力' },
  { form: 'viv', meaning: '生命、存活' },
  { form: 'voc', meaning: '声音、呼喊' },
  { form: 'vok', meaning: '呼喊、唤起' },
  { form: 'volut', meaning: '滚、转、演变' },
  { form: 'volv', meaning: '滚、转、卷入' },

  // Additional high-yield Kaoyan academic roots
  { form: 'claim', meaning: '呼喊、宣称' },
  { form: 'clam', meaning: '呼喊、叫嚷' },
  { form: 'clin', meaning: '倾斜、倾向' },
  { form: 'cogn', meaning: '知道、认知' },
  { form: 'cord', meaning: '心、一致' },
  { form: 'corp', meaning: '身体、团体' },
  { form: 'crat', meaning: '统治、权力' },
  { form: 'creas', meaning: '增长、产生' },
  { form: 'crit', meaning: '判断、分辨' },
  { form: 'cult', meaning: '耕种、培养' },
  { form: 'dem', meaning: '人民、大众' },
  { form: 'doct', meaning: '教导、学说' },
  { form: 'dom', meaning: '家、统治' },
  { form: 'dur', meaning: '持久、坚硬' },
  { form: 'equ', meaning: '相等、公平' },
  { form: 'fid', meaning: '信任、信念' },
  { form: 'firm', meaning: '坚定、稳固' },
  { form: 'flict', meaning: '打击、冲突' },
  { form: 'fort', meaning: '强壮、力量' },
  { form: 'fund', meaning: '底部、基础' },
  { form: 'fus', meaning: '流、倾倒、融合' },
  { form: 'gest', meaning: '带来、运载' },
  { form: 'grav', meaning: '重、严肃' },
  { form: 'greg', meaning: '群体、聚集' },
  { form: 'her', meaning: '粘附、继承' },
  { form: 'hes', meaning: '粘附、滞留' },
  { form: 'junct', meaning: '连接、结合' },
  { form: 'jur', meaning: '法律、发誓' },
  { form: 'labor', meaning: '劳动、工作' },
  { form: 'laps', meaning: '滑落、失误' },
  { form: 'lat', meaning: '带来、提出' },
  { form: 'lev', meaning: '举起、减轻' },
  { form: 'liber', meaning: '自由、释放' },
  { form: 'lig', meaning: '捆绑、选择' },
  { form: 'liter', meaning: '文字、字母' },
  { form: 'loc', meaning: '地方、位置' },
  { form: 'luc', meaning: '光、清晰' },
  { form: 'lum', meaning: '光、照明' },
  { form: 'magn', meaning: '大、宏大' },
  { form: 'mand', meaning: '命令、委托' },
  { form: 'merg', meaning: '沉没、合并' },
  { form: 'mers', meaning: '沉没、浸入' },
  { form: 'meter', meaning: '测量、尺度' },
  { form: 'metr', meaning: '测量' },
  { form: 'mod', meaning: '方式、尺度' },
  { form: 'morph', meaning: '形态、变形' },
  { form: 'mort', meaning: '死亡' },
  { form: 'norm', meaning: '规范、标准' },
  { form: 'nounc', meaning: '宣告、报告' },
  { form: 'nunc', meaning: '宣告、通告' },
  { form: 'oper', meaning: '工作、运作' },
  { form: 'opt', meaning: '选择、视觉' },
  { form: 'ord', meaning: '顺序、秩序' },
  { form: 'part', meaning: '部分、分开' },
  { form: 'pass', meaning: '通过、感受' },
  { form: 'pet', meaning: '追求、请求' },
  { form: 'phon', meaning: '声音、语音' },
  { form: 'plac', meaning: '取悦、平静' },
  { form: 'plen', meaning: '满、充沛' },
  { form: 'plet', meaning: '填满、完成' },
  { form: 'pop', meaning: '人民、大众' },
  { form: 'pot', meaning: '能力、力量' },
  { form: 'prehend', meaning: '抓住、理解' },
  { form: 'prim', meaning: '第一、首要' },
  { form: 'priv', meaning: '个人、剥夺' },
  { form: 'prob', meaning: '检验、证明' },
  { form: 'prov', meaning: '检验、证实' },
  { form: 'punct', meaning: '点、刺' },
  { form: 'quer', meaning: '询问、寻求' },
  { form: 'quir', meaning: '询问、获得' },
  { form: 'ques', meaning: '询问、探求' },
  { form: 'rect', meaning: '正、直、引导' },
  { form: 'reg', meaning: '统治、规则' },
  { form: 'rog', meaning: '询问、要求' },
  { form: 'sanct', meaning: '神圣、批准' },
  { form: 'scend', meaning: '攀登、上升' },
  { form: 'scop', meaning: '观察、视野' },
  { form: 'sect', meaning: '切割、划分' },
  { form: 'sid', meaning: '坐、驻留' },
  { form: 'sess', meaning: '坐、占据' },
  { form: 'soci', meaning: '同伴、社会' },
  { form: 'son', meaning: '声音' },
  { form: 'soph', meaning: '智慧' },
  { form: 'spers', meaning: '散开、散布' },
  { form: 'spond', meaning: '承诺、回应' },
  { form: 'spons', meaning: '承诺、负责' },
  { form: 'strict', meaning: '拉紧、限制' },
  { form: 'string', meaning: '拉紧、约束' },
  { form: 'strain', meaning: '拉紧、约束' },
  { form: 'suad', meaning: '劝说、说服' },
  { form: 'suas', meaning: '劝说、说服' },
  { form: 'techn', meaning: '技术、工艺' },
  { form: 'tect', meaning: '遮盖、保护' },
  { form: 'text', meaning: '编织、文本' },
  { form: 'trud', meaning: '推、闯入' },
  { form: 'trus', meaning: '推、侵入' },
  { form: 'urb', meaning: '城市' },
  { form: 'vad', meaning: '走、侵入' },
  { form: 'vas', meaning: '走、蔓延' },
  { form: 'var', meaning: '变化、多样' },
  { form: 'vect', meaning: '运载、传递' },
  { form: 'verb', meaning: '词语、动词' },
  { form: 'vict', meaning: '征服、胜利' },
  { form: 'vinc', meaning: '征服、克服' },
  { form: 'vol', meaning: '意愿、意志' },
  { form: 'aud', meaning: '听、听觉' },
  { form: 'act', meaning: '行动、驱动' },
  { form: 'cid', meaning: '落下、切开' },
  { form: 'cis', meaning: '切开、剪断' },
  { form: 'cit', meaning: '唤起、引用' },
  { form: 'civ', meaning: '公民、文明' },
  { form: 'err', meaning: '漫游、犯错' },
  { form: 'fess', meaning: '说、承认' },
];

/**
 * Curated Kaoyan English I productive suffix dictionary (60+ entries).
 */
export const SUFFIX_DICT: readonly MorphemeEntry[] = [
  { form: 'ability', meaning: '名词后缀：可…性、能力' },
  { form: 'ibility', meaning: '名词后缀：可…性、能力' },
  { form: 'ation', meaning: '名词后缀：行为、过程' },
  { form: 'ition', meaning: '名词后缀：行为、状态' },
  { form: 'ution', meaning: '名词后缀：结果、过程' },
  { form: 'ative', meaning: '形容词后缀：具有…性质' },
  { form: 'itive', meaning: '形容词后缀：倾向于…' },
  { form: 'ology', meaning: '名词后缀：…学、研究' },
  { form: 'cracy', meaning: '名词后缀：…体制、统治' },
  { form: 'graph', meaning: '名词后缀：记录、图像' },
  { form: 'metry', meaning: '名词后缀：测量法' },
  { form: 'phobia', meaning: '名词后缀：恐惧症' },
  { form: 'wards', meaning: '副词后缀：朝向…' },
  { form: 'esque', meaning: '形容词后缀：具有…风格' },
  { form: 'tion', meaning: '名词后缀：动作、状态' },
  { form: 'sion', meaning: '名词后缀：动作、结果' },
  { form: 'ment', meaning: '名词后缀：行为、结果' },
  { form: 'ness', meaning: '名词后缀：性质、状态' },
  { form: 'ance', meaning: '名词后缀：性质、行为' },
  { form: 'ence', meaning: '名词后缀：性质、状态' },
  { form: 'ancy', meaning: '名词后缀：状态、倾向' },
  { form: 'ency', meaning: '名词后缀：状态、性质' },
  { form: 'able', meaning: '形容词后缀：能够…的' },
  { form: 'ible', meaning: '形容词后缀：可以…的' },
  { form: 'ious', meaning: '形容词后缀：充满…的' },
  { form: 'eous', meaning: '形容词后缀：具有…特征的' },
  { form: 'uous', meaning: '形容词后缀：多…的' },
  { form: 'ical', meaning: '形容词后缀：与…相关的' },
  { form: 'less', meaning: '形容词后缀：无…的' },
  { form: 'logy', meaning: '名词后缀：…学说' },
  { form: 'ward', meaning: '方向后缀：朝向…' },
  { form: 'wise', meaning: '副词后缀：在…方面' },
  { form: 'ship', meaning: '名词后缀：关系、身份' },
  { form: 'hood', meaning: '名词后缀：时期、身份' },
  { form: 'ture', meaning: '名词后缀：结果、状态' },
  { form: 'sure', meaning: '名词后缀：行为、状态' },
  { form: 'some', meaning: '形容词后缀：引起…的' },
  { form: 'like', meaning: '形容词后缀：像…的' },
  { form: 'fold', meaning: '倍数后缀：…倍的' },
  { form: 'ling', meaning: '名词后缀：小、相关人' },
  { form: 'itis', meaning: '名词后缀：炎症、倾向' },
  { form: 'osis', meaning: '名词后缀：过程、病症' },
  { form: 'ette', meaning: '名词后缀：小型、女性' },
  { form: 'ion', meaning: '名词后缀：行为、状态' },
  { form: 'ive', meaning: '形容词后缀：有…倾向的' },
  { form: 'ous', meaning: '形容词后缀：具有…的' },
  { form: 'ial', meaning: '形容词后缀：属于…的' },
  { form: 'ual', meaning: '形容词后缀：具有…性质的' },
  { form: 'ful', meaning: '形容词后缀：充满…的' },
  { form: 'ize', meaning: '动词后缀：使…化' },
  { form: 'ise', meaning: '动词后缀：使…化' },
  { form: 'ify', meaning: '动词后缀：使成为…' },
  { form: 'ate', meaning: '动/形后缀：使…、具…' },
  { form: 'ity', meaning: '名词后缀：性质、程度' },
  { form: 'ety', meaning: '名词后缀：性质、状态' },
  { form: 'ism', meaning: '名词后缀：主义、学说' },
  { form: 'ist', meaning: '名词后缀：…者、专家' },
  { form: 'ary', meaning: '形/名后缀：与…相关的' },
  { form: 'ory', meaning: '形/名后缀：具有…功能的' },
  { form: 'ery', meaning: '名词后缀：场所、行为' },
  { form: 'ant', meaning: '形/名后缀：…的/者' },
  { form: 'ent', meaning: '形/名后缀：…的/者' },
  { form: 'age', meaning: '名词后缀：状态、集合' },
  { form: 'ure', meaning: '名词后缀：动作、结果' },
  { form: 'dom', meaning: '名词后缀：领域、状态' },
  { form: 'eer', meaning: '名词后缀：从事…的人' },
  { form: 'ish', meaning: '形容词后缀：略带…的' },
  { form: 'oid', meaning: '形容词后缀：类似…的' },
  { form: 'ade', meaning: '名词后缀：行为、集合' },
  { form: 'al', meaning: '形/名后缀：…的/行为' },
  { form: 'ic', meaning: '形容词后缀：…的' },
  { form: 'ty', meaning: '名词后缀：性质、状态' },
  { form: 'cy', meaning: '名词后缀：性质、职位' },
  { form: 'fy', meaning: '动词后缀：使…化' },
  { form: 'er', meaning: '名词后缀：…者、工具' },
  { form: 'or', meaning: '名词后缀：…者、器具' },
  { form: 'ee', meaning: '名词后缀：受动者' },
  { form: 'ed', meaning: '形/分后缀：已…的、具…特征' },
  { form: 'en', meaning: '动/形后缀：使变得…' },
  { form: 'ly', meaning: '副词后缀：…地' },
  { form: 'y', meaning: '形/名后缀：多…的/状态' },
];

const SORTED_PREFIXES = [...PREFIX_DICT].sort((a, b) => b.form.length - a.form.length);
const SORTED_ROOTS = [...ROOT_DICT].sort((a, b) => b.form.length - a.form.length);
const SORTED_SUFFIXES = [...SUFFIX_DICT].sort((a, b) => b.form.length - a.form.length);

const VOWEL_RE = /[aeiouy]/;
const ALPHA_RE = /^[a-z]+$/;

/** Common short or monomorphemic words that should never be falsely split. */
const DO_NOT_SPLIT = new Set<string>([
  'about', 'above', 'after', 'again', 'apple', 'below', 'bring', 'clean', 'clear', 'close',
  'cover', 'early', 'earth', 'enter', 'every', 'extra', 'first', 'found', 'front', 'great',
  'green', 'house', 'human', 'large', 'later', 'light', 'metal', 'might', 'money', 'month',
  'never', 'night', 'novel', 'offer', 'often', 'order', 'other', 'outer', 'paper', 'place',
  'plant', 'point', 'power', 'press', 'price', 'prime', 'right', 'river', 'round', 'seven',
  'short', 'sight', 'small', 'sound', 'south', 'space', 'speak', 'speed', 'spend', 'stand',
  'start', 'state', 'still', 'stone', 'store', 'story', 'study', 'style', 'super', 'sweet',
  'table', 'thank', 'their', 'there', 'these', 'thing', 'think', 'those', 'three', 'today',
  'total', 'touch', 'trade', 'train', 'treat', 'trend', 'trial', 'trust', 'truth', 'under',
  'union', 'unite', 'until', 'upper', 'urban', 'usual', 'value', 'video', 'visit', 'vital',
  'voice', 'water', 'where', 'which', 'while', 'white', 'whole', 'whose', 'woman', 'world',
  'worth', 'would', 'write', 'wrong', 'young',
]);

function matchesPrefixConstraint(entry: MorphemeEntry, remainder: string): boolean {
  if (remainder.length < 3) return false;
  if (entry.beforeChars && !entry.beforeChars.includes(remainder[0])) {
    return false;
  }
  return true;
}

function stripPrefixes(
  word: string,
  maxPrefixes: number,
  standaloneOnly: boolean,
): Array<{ prefixes: MorphemeEntry[]; rest: string }> {
  const results: Array<{ prefixes: MorphemeEntry[]; rest: string }> = [{ prefixes: [], rest: word }];

  const queue: Array<{ prefixes: MorphemeEntry[]; rest: string }> = [{ prefixes: [], rest: word }];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.prefixes.length >= maxPrefixes) continue;

    for (let i = 0; i < SORTED_PREFIXES.length; i++) {
      const p = SORTED_PREFIXES[i];
      if (standaloneOnly && !p.safeStandalone) continue;
      if (current.rest.length <= p.form.length + 2) continue;
      if (!current.rest.startsWith(p.form)) continue;

      const nextRest = current.rest.slice(p.form.length);
      if (!matchesPrefixConstraint(p, nextRest)) continue;
      // Avoid stacking identical prefixes (e.g. re-re-...)
      if (current.prefixes.some((prev) => prev.form === p.form)) continue;

      const candidate = { prefixes: [...current.prefixes, p], rest: nextRest };
      results.push(candidate);
      if (candidate.prefixes.length < maxPrefixes) {
        queue.push(candidate);
      }
    }
  }

  return results;
}

function matchSuffixChain(tail: string): MorphemeEntry[] | null {
  if (tail.length === 0) return [];

  // Allow common silent trailing 'e' on roots like subscribe (sub + scrib + e) or produce (pro + duc + e)
  if (tail === 'e') return [];

  // Try single suffix (with optional connecting vowel a/e/i/o/u stripped before suffix)
  for (let i = 0; i < SORTED_SUFFIXES.length; i++) {
    const s = SORTED_SUFFIXES[i];
    if (tail === s.form) {
      return [s];
    }
    if (
      tail.length === s.form.length + 1 &&
      'aeiou'.includes(tail[0]) &&
      tail.slice(1) === s.form
    ) {
      return [s];
    }
  }

  // Try 2-suffix chain (e.g. -al + -ly, -ive + -ly, -at + -ion, -ize + -ation, -able + -ness, -ic + -al)
  for (let i = 0; i < SORTED_SUFFIXES.length; i++) {
    const s2 = SORTED_SUFFIXES[i];
    if (s2.form.length < 2 || tail.length <= s2.form.length + 1) continue;
    if (!tail.endsWith(s2.form)) continue;

    const head = tail.slice(0, tail.length - s2.form.length);
    for (let j = 0; j < SORTED_SUFFIXES.length; j++) {
      const s1 = SORTED_SUFFIXES[j];
      if (s1.form.length < 2) continue;
      if (head === s1.form) {
        return [s1, s2];
      }
      // Handle dropped 'e' in -able/-ive/-ize/-ate before -ly/-ity/-ation (e.g. -ab + -ly, -iz + -ation)
      if (s1.form.endsWith('e') && head === s1.form.slice(0, -1)) {
        return [s1, s2];
      }
      if (head.length === s1.form.length + 1 && 'aeiou'.includes(head[0]) && head.slice(1) === s1.form) {
        return [s1, s2];
      }
    }
  }

  return null;
}

function formatSummary(parts: MorphologyPart[]): string {
  const formula = parts.map((p) => `${p.piece}(${p.meaning})`).join(' + ');
  return `${formula} → 词源构造提示`;
}

/**
 * Pure, deterministic Kaoyan English I morphology analyzer.
 * Splits English words into `[prefix] + [root] + [suffix]` parts while avoiding false splits
 * on short or monomorphemic words.
 */
export function analyzeMorphology(word: string): MorphologyBreakdown | null {
  const clean = word.trim().toLowerCase();
  if (clean.length < 5 || !ALPHA_RE.test(clean) || DO_NOT_SPLIT.has(clean)) {
    return null;
  }

  // Tier 1: Exact Prefix(es) + Curated Latin/Greek Root + Suffix(es) full coverage
  const prefixCandidates = stripPrefixes(clean, 2, false);
  let bestTier1: { parts: MorphologyPart[]; score: number } | null = null;

  for (let pIdx = 0; pIdx < prefixCandidates.length; pIdx++) {
    const { prefixes, rest } = prefixCandidates[pIdx];

    for (let rIdx = 0; rIdx < SORTED_ROOTS.length; rIdx++) {
      const root = SORTED_ROOTS[rIdx];
      if (!rest.startsWith(root.form)) continue;

      const tail = rest.slice(root.form.length);
      const suffixes = matchSuffixChain(tail);
      if (suffixes === null) continue;

      const totalParts = prefixes.length + 1 + suffixes.length;
      if (totalParts < 2) continue;

      // Reject overly weak 1-char prefix + short 2-3 char root with no suffix unless classic e-duc/e-mit/e-rupt/e-ject
      if (
        prefixes.length === 1 &&
        prefixes[0].form.length === 1 &&
        root.form.length < 4 &&
        suffixes.length === 0
      ) {
        continue;
      }

      // Score: prioritize longer roots, longer unambiguous prefixes, and fewer tiny fragments
      let score = root.form.length * 10;
      for (const p of prefixes) {
        score += p.form.length * 4 + (p.safeStandalone ? 5 : 0);
      }
      for (const s of suffixes) {
        score += s.form.length * 3;
      }
      if (prefixes.length > 0 && suffixes.length > 0) {
        score += 8;
      }

      if (!bestTier1 || score > bestTier1.score) {
        const parts: MorphologyPart[] = [
          ...prefixes.map<MorphologyPart>((p) => ({
            type: 'prefix',
            piece: `${p.form}-`,
            meaning: p.meaning,
          })),
          {
            type: 'root',
            piece: root.form,
            meaning: root.meaning,
          },
          ...suffixes.map<MorphologyPart>((s) => ({
            type: 'suffix',
            piece: `-${s.form}`,
            meaning: s.meaning,
          })),
        ];
        bestTier1 = { parts, score };
      }
    }
  }

  if (bestTier1) {
    return {
      word: clean,
      parts: bestTier1.parts,
      summary: formatSummary(bestTier1.parts),
    };
  }

  // Tier 2: High-confidence unambiguous Prefix + Free Stem (+ optional productive Suffix) for longer words
  if (clean.length >= 6) {
    const safeCandidates = stripPrefixes(clean, 1, true).filter((c) => c.prefixes.length === 1);
    for (const candidate of safeCandidates) {
      const prefix = candidate.prefixes[0];
      const stem = candidate.rest;

      // Try stripping a productive >=3-char suffix from the stem
      for (let i = 0; i < SORTED_SUFFIXES.length; i++) {
        const suffix = SORTED_SUFFIXES[i];
        if (suffix.form.length < 3) continue;
        if (stem.length >= suffix.form.length + 3 && stem.endsWith(suffix.form)) {
          const core = stem.slice(0, stem.length - suffix.form.length);
          if (core.length >= 3 && VOWEL_RE.test(core)) {
            const parts: MorphologyPart[] = [
              { type: 'prefix', piece: `${prefix.form}-`, meaning: prefix.meaning },
              { type: 'root', piece: core, meaning: '核心词干' },
              { type: 'suffix', piece: `-${suffix.form}`, meaning: suffix.meaning },
            ];
            return {
              word: clean,
              parts,
              summary: formatSummary(parts),
            };
          }
        }
      }

      // Prefix + meaningful stem (>= 4 chars with vowel)
      if (stem.length >= 4 && VOWEL_RE.test(stem)) {
        const parts: MorphologyPart[] = [
          { type: 'prefix', piece: `${prefix.form}-`, meaning: prefix.meaning },
          { type: 'root', piece: stem, meaning: '核心词干' },
        ];
        return {
          word: clean,
          parts,
          summary: formatSummary(parts),
        };
      }
    }

    // Tier 2b: Common 'un-' / 're-' / 'in-' + stem + productive >=3-char suffix (e.g. unbelievable, reasonable)
    for (const prefixForm of ['un', 're', 'in', 'im', 'de']) {
      if (!clean.startsWith(prefixForm)) continue;
      const prefixEntry = SORTED_PREFIXES.find((p) => p.form === prefixForm);
      if (!prefixEntry) continue;
      const rest = clean.slice(prefixForm.length);
      if (!matchesPrefixConstraint(prefixEntry, rest)) continue;

      for (let i = 0; i < SORTED_SUFFIXES.length; i++) {
        const suffix = SORTED_SUFFIXES[i];
        if (suffix.form.length < 3) continue;
        if (rest.length >= suffix.form.length + 4 && rest.endsWith(suffix.form)) {
          const core = rest.slice(0, rest.length - suffix.form.length);
          if (core.length >= 4 && VOWEL_RE.test(core)) {
            const parts: MorphologyPart[] = [
              { type: 'prefix', piece: `${prefixEntry.form}-`, meaning: prefixEntry.meaning },
              { type: 'root', piece: core, meaning: '核心词干' },
              { type: 'suffix', piece: `-${suffix.form}`, meaning: suffix.meaning },
            ];
            return {
              word: clean,
              parts,
              summary: formatSummary(parts),
            };
          }
        }
      }
    }
  }

  return null;
}

const SYLLABLE_PREFIXES = [
  'counter', 'circum', 'contra', 'contro', 'extra', 'hetero', 'hydro', 'hyper', 'infra',
  'inter', 'intra', 'intro', 'macro', 'micro', 'multi', 'neuro', 'over', 'photo', 'poly',
  'post', 'proto', 'pseudo', 'psycho', 'retro', 'semi', 'socio', 'super', 'supra', 'tele',
  'thermo', 'trans', 'ultra', 'under', 'anti', 'auto', 'bene', 'fore', 'hemi', 'homo',
  'hypo', 'meta', 'mini', 'mono', 'omni', 'para', 'peri', 'quad', 'self', 'bio', 'col',
  'com', 'con', 'cor', 'dis', 'eco', 'geo', 'mal', 'mid', 'mis', 'neo', 'non', 'out',
  'per', 'pre', 'pro', 'sub', 'suc', 'suf', 'sup', 'sur', 'sus', 'sym', 'syn', 'tri',
  'uni', 'un', 're', 'de', 'in', 'im', 'il', 'ir', 'ex', 'en', 'em', 'ob', 'op', 'ad',
  'ab', 'co',
];

const SYLLABLE_SUFFIX_SPLITS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['ability', ['a', 'bil', 'i', 'ty']],
  ['ibility', ['i', 'bil', 'i', 'ty']],
  ['ology', ['ol', 'o', 'gy']],
  ['ation', ['a', 'tion']],
  ['ition', ['i', 'tion']],
  ['ution', ['u', 'tion']],
  ['tious', ['tious']],
  ['cious', ['cious']],
  ['scious', ['scious']],
  ['tional', ['tion', 'al']],
  ['sional', ['sion', 'al']],
  ['ative', ['a', 'tive']],
  ['itive', ['i', 'tive']],
  ['ment', ['ment']],
  ['ness', ['ness']],
  ['less', ['less']],
  ['tion', ['tion']],
  ['sion', ['sion']],
  ['ture', ['ture']],
  ['sure', ['sure']],
  ['cial', ['cial']],
  ['tial', ['tial']],
  ['able', ['a', 'ble']],
  ['ible', ['i', 'ble']],
  ['ful', ['ful']],
  ['ity', ['i', 'ty']],
  ['ous', ['ous']],
  ['ive', ['ive']],
  ['ing', ['ing']],
  ['ly', ['ly']],
];

const VOWEL_TEAMS = new Set([
  'ai', 'au', 'aw', 'ay', 'ea', 'ee', 'ei', 'eu', 'ew', 'ey',
  'oa', 'oe', 'oi', 'oo', 'ou', 'ow', 'oy', 'ue', 'ui',
]);

const ONSETS_3 = new Set(['str', 'spr', 'spl', 'scr', 'shr', 'thr', 'squ', 'sch']);
const ONSETS_2 = new Set([
  'ch', 'sh', 'th', 'ph', 'wh', 'qu', 'bl', 'br', 'cl', 'cr', 'dr',
  'fl', 'fr', 'gl', 'gr', 'pl', 'pr', 'tr', 'tw', 'wr', 'kn', 'gn',
]);

function isVowelChar(ch: string, index: number, word: string): boolean {
  if ('aeiou'.includes(ch)) return true;
  if (ch === 'y' && index > 0 && !'aeiou'.includes(word[index - 1])) return true;
  return false;
}

interface VowelRun {
  start: number;
  end: number; // exclusive
}

function findSyllableNuclei(chunk: string): VowelRun[] {
  const runs: VowelRun[] = [];
  let i = 0;
  while (i < chunk.length) {
    if (!isVowelChar(chunk[i], i, chunk)) {
      i += 1;
      continue;
    }

    // Handle silent trailing 'e' when preceded by a consonant (except syllabic -le like table/able)
    if (
      i === chunk.length - 1 &&
      chunk[i] === 'e' &&
      runs.length >= 1 &&
      i >= 2 &&
      !isVowelChar(chunk[i - 1], i - 1, chunk) &&
      !(chunk[i - 1] === 'l' && !isVowelChar(chunk[i - 2], i - 2, chunk))
    ) {
      i += 1;
      continue;
    }

    // Handle non-syllabic final '-ed' unless preceded by 't' or 'd'
    if (
      i === chunk.length - 2 &&
      chunk.slice(i) === 'ed' &&
      runs.length >= 1 &&
      i >= 1 &&
      chunk[i - 1] !== 't' &&
      chunk[i - 1] !== 'd'
    ) {
      i += 2;
      continue;
    }

    // Check 2-letter vowel team (treat 'ie' as hiatus before 'n'/'t' e.g. sci-en-tious, otherwise team)
    if (i + 1 < chunk.length && isVowelChar(chunk[i + 1], i + 1, chunk)) {
      const pair = chunk.slice(i, i + 2);
      const isIeTeam =
        pair === 'ie' &&
        (i + 2 >= chunk.length || !'ntc'.includes(chunk[i + 2]));
      if (VOWEL_TEAMS.has(pair) || isIeTeam) {
        runs.push({ start: i, end: i + 2 });
        i += 2;
        continue;
      }
    }

    runs.push({ start: i, end: i + 1 });
    i += 1;
  }
  return runs;
}

function splitCoreChunk(chunk: string): string[] {
  if (chunk.length <= 3) return [chunk];
  const runs = findSyllableNuclei(chunk);
  if (runs.length <= 1) return [chunk];

  const cuts: number[] = [];
  for (let r = 0; r < runs.length - 1; r++) {
    const v1 = runs[r];
    const v2 = runs[r + 1];
    const cStart = v1.end;
    const cEnd = v2.start;
    const cluster = chunk.slice(cStart, cEnd);

    if (cluster.length === 0) {
      cuts.push(cStart);
    } else if (cluster.length === 1) {
      // VCV -> V | CV (keep consonant with following syllable)
      cuts.push(cStart);
    } else if (cluster.length === 2) {
      if (ONSETS_2.has(cluster) && cluster[0] !== cluster[1]) {
        cuts.push(cStart);
      } else {
        cuts.push(cStart + 1);
      }
    } else {
      // 3+ consonants: preserve longest valid English onset at end of cluster, keeping >=1 coda consonant
      const last3 = cluster.slice(-3);
      const last2 = cluster.slice(-2);
      if (cluster.length > 3 && ONSETS_3.has(last3)) {
        cuts.push(cEnd - 3);
      } else if (ONSETS_2.has(last2) && last2[0] !== last2[1]) {
        cuts.push(cEnd - 2);
      } else {
        cuts.push(cStart + 1);
      }
    }
  }

  const parts: string[] = [];
  let prev = 0;
  for (const cut of cuts) {
    if (cut > prev && cut < chunk.length) {
      parts.push(chunk.slice(prev, cut));
      prev = cut;
    }
  }
  parts.push(chunk.slice(prev));
  return parts;
}

/**
 * Divide an English word into readable orthographic syllables using prefix/suffix boundaries
 * and English vowel-consonant cluster rules.
 * Strictly lossless: `splitSyllables(w).join('').toLowerCase() === w.trim().toLowerCase()`.
 */
export function splitSyllables(word: string): string[] {
  const trimmed = word.trim();
  if (!trimmed) return [];
  const lower = trimmed.toLowerCase();
  if (trimmed.length <= 4 || !ALPHA_RE.test(lower)) {
    return [trimmed];
  }

  const headPieces: string[] = [];
  const tailPieces: string[] = [];
  let core = lower;

  // 1. Peel up to 2 unambiguous prefix boundaries when remainder still holds a vowel nucleus
  for (let pass = 0; pass < 2; pass++) {
    let matched = false;
    for (let i = 0; i < SYLLABLE_PREFIXES.length; i++) {
      const p = SYLLABLE_PREFIXES[i];
      if (core.length <= p.length + 2 || !core.startsWith(p)) continue;
      const rest = core.slice(p.length);
      if (!VOWEL_RE.test(rest)) continue;
      // Avoid cutting off a prefix when it would leave an impossible consonant-only start or split a vowel team
      if ('aeiou'.includes(p[p.length - 1]) && 'aeiou'.includes(rest[0]) && p.length <= 2) {
        continue;
      }
      // Split multi-syllable prefixes cleanly (e.g. infra -> in·fra, counter -> coun·ter)
      headPieces.push(...splitCoreChunk(p));
      core = rest;
      matched = true;
      break;
    }
    if (!matched) break;
  }

  // 2. Peel 1 syllabic suffix boundary from the right when preceding stem holds a vowel
  for (let i = 0; i < SYLLABLE_SUFFIX_SPLITS.length; i++) {
    const [suffix, parts] = SYLLABLE_SUFFIX_SPLITS[i];
    if (core.length < suffix.length + 2 || !core.endsWith(suffix)) continue;
    const stem = core.slice(0, core.length - suffix.length);
    if (!VOWEL_RE.test(stem)) continue;
    core = stem;
    tailPieces.push(...parts);
    break;
  }

  // 3. Split remaining core stem via vowel-consonant cluster rules
  const lowerSyllables = [...headPieces, ...splitCoreChunk(core), ...tailPieces].filter(
    (s) => s.length > 0,
  );

  // Merge any accidental consonant-only fragment into its neighbor so every syllable is readable
  const merged: string[] = [];
  for (let i = 0; i < lowerSyllables.length; i++) {
    const seg = lowerSyllables[i];
    if (!VOWEL_RE.test(seg) && merged.length > 0) {
      merged[merged.length - 1] += seg;
    } else if (!VOWEL_RE.test(seg) && i + 1 < lowerSyllables.length) {
      lowerSyllables[i + 1] = seg + lowerSyllables[i + 1];
    } else {
      merged.push(seg);
    }
  }

  // Re-slice original string to guarantee 100% lossless character & casing preservation
  const result: string[] = [];
  let offset = 0;
  for (const seg of merged) {
    result.push(trimmed.slice(offset, offset + seg.length));
    offset += seg.length;
  }
  if (offset < trimmed.length) {
    if (result.length > 0) {
      result[result.length - 1] += trimmed.slice(offset);
    } else {
      result.push(trimmed.slice(offset));
    }
  }

  return result;
}
