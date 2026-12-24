# -*- coding: utf-8 -*-
"""Curated 考研英语一 Part A/B 写作高分替换词 (writing_upgrades) — 112 items across 7 categories.

Categories:
  观点论证 (16)
  因果分析 (16)
  现象趋势 (16)
  问题对策 (16)
  利弊评价 (16)
  重要程度 (16)
  衔接过渡 (16)
Tuple format: (category, basic, upgraded, cn, exampleEn, exampleCn)
"""

WRITING_UPGRADES = [
    # ===== 观点论证 (16) =====
    ("观点论证", "think / believe", "contend / maintain", "主张，坚称", "Many sociologists contend that digital isolation reshapes civic trust.", "许多社会学家主张，数字孤立正在重塑公民信任。"),
    ("观点论证", "show / prove", "demonstrate / substantiate", "证明，证实", "Longitudinal data substantiate the lasting value of early literacy programs.", "纵向数据证实了早期阅读项目的持久价值。"),
    ("观点论证", "say / mention", "assert / articulate", "断言；清晰阐明", "The essayist articulates a compelling case for slower intellectual inquiry.", "这位散文家清晰阐明了对更慢节奏智识探究的有力论据。"),
    ("观点论证", "agree with", "subscribe to / endorse", "赞同，认可", "Not all economists subscribe to the thesis of effortless technological transition.", "并非所有经济学家都赞同技术转型毫无阵痛的论点。"),
    ("观点论证", "disagree / be against", "refute / challenge", "反驳，质疑", "Fresh empirical findings challenge the prevailing consensus on remote work.", "新的实证发现质疑了关于远程办公的主流共识。"),
    ("观点论证", "support (an idea)", "advocate / champion", "倡导，大力捍卫", "Educators increasingly advocate curricula centered on analytical judgment.", "教育者日益倡导以分析判断为核心的课程体系。"),
    ("观点论证", "point out", "underscore / highlight", "凸显，强调指出", "The cartoon starkly underscores the gap between ambition and execution.", "这幅漫画鲜明地凸显了雄心与执行之间的差距。"),
    ("观点论证", "explain", "elucidate / illustrate", "阐释，举例说明", "The example vividly illustrates how small incentives alter daily choices.", "这一例子生动地说明了微小激励如何改变日常选择。"),
    ("观点论证", "admit", "acknowledge / concede", "承认（事实/让步）", "Even skeptics concede that transparent governance bolsters market confidence.", "即便怀疑论者也承认，透明治理能增强市场信心。"),
    ("观点论证", "mean / suggest", "imply / signify", "暗示，意味着", "Blind conformity signifies a gradual erosion of independent thinking.", "盲目从众意味着独立思考的逐渐消蚀。"),
    ("观点论证", "view / see as", "perceive / regard as", "看待，视作", "Forward-looking firms perceive adaptability as a durable competitive asset.", "有远见的企业将适应力视作持久的竞争资产。"),
    ("观点论证", "focus on", "center on / zero in on", "聚焦于，着重于", "Public debate should center on equitable opportunity rather than hollow slogans.", "公共辩论应聚焦于公平机会，而非空洞口号。"),
    ("观点论证", "make clear", "clarify / shed light on", "阐明，揭示", "Historical comparisons shed light on the roots of current anxieties.", "历史对比揭示了当下焦虑的根源。"),
    ("观点论证", "doubt", "question / cast doubt on", "质疑，使产生怀疑", "Rising dropout rates cast doubt on purely exam-driven reforms.", "上升的辍学率使纯粹应试导向的改革受到质疑。"),
    ("观点论证", "conclude", "deduce / infer", "推断，得出结论", "From these trends, one can reasonably infer that lifelong learning is indispensable.", "从这些趋势可以合理推断，终身学习不可或缺。"),
    ("观点论证", "accept (a view)", "embrace / uphold", "欣然接纳；坚守", "Modern universities must uphold academic rigor while welcoming fresh voices.", "现代大学必须在接纳新声音的同时坚守学术严谨。"),

    # ===== 因果分析 (16) =====
    ("因果分析", "cause / lead to", "trigger / give rise to", "引发，导致", "Unchecked misinformation can trigger widespread public distrust.", "不受约束的虚假信息可能引发广泛的公众不信任。"),
    ("因果分析", "because of", "owing to / by virtue of", "由于，归功于", "The region thrived by virtue of sustained investment in vocational training.", "该地区凭借对职业培训的持续投入而繁荣起来。"),
    ("因果分析", "result from", "stem from / originate in", "源自，起因于", "Much urban stress stems from chronic imbalances between work and rest.", "许多城市压力源于工作与休息之间的长期失衡。"),
    ("因果分析", "help to cause", "contribute to / foster", "促成，助长", "Open dialogue fosters mutual respect across generational divides.", "开放对话促成了跨代际的相互尊重。"),
    ("因果分析", "make worse", "aggravate / exacerbate", "加剧，使恶化", "Short-sighted policies often exacerbate the very disparities they seek to ease.", "目光短浅的政策往往加剧了其试图缓解的差距。"),
    ("因果分析", "bring about", "engender / precipitate", "催生；加速引发", "Abrupt policy reversals may precipitate unnecessary market turbulence.", "突兀的政策逆转可能加速引发不必要的市场动荡。"),
    ("因果分析", "depend on", "hinge on / rest upon", "取决于，基于", "Durable success hinges on disciplined execution rather than fleeting inspiration.", "持久的成功取决于严谨执行，而非转瞬即逝的灵感。"),
    ("因果分析", "be linked to", "correlate with / tie to", "与……相关联", "Consistent reading habits correlate strongly with sharper critical reasoning.", "持续的阅读习惯与更敏锐的批判推理高度相关。"),
    ("因果分析", "explain the reason", "account for", "解释……的原因；占比例", "Structural shifts account for the widening gap in regional vitality.", "结构性转变解释了区域活力差距扩大的原因。"),
    ("因果分析", "be responsible for", "attribute A to B", "把A归因于B", "Analysts attribute the rebound primarily to restored household confidence.", "分析师将此次反弹主要归因于家庭信心的恢复。"),
    ("因果分析", "so / therefore", "consequently / accordingly", "因此，相应地", "Demands are evolving rapidly; accordingly, higher education must stay agile.", "需求正在快速演变；相应地，高等教育必须保持敏捷。"),
    ("因果分析", "push / encourage", "prompt / propel", "促使，推动", "Ecological urgency has propelled bold innovation in renewable storage.", "生态紧迫性推动了可再生能源储能领域的大胆创新。"),
    ("因果分析", "stop / prevent", "impede / preclude", "阻碍；使不可能", "Rigid bureaucracy often impedes timely responses to emerging crises.", "僵化的官僚体制常常阻碍对新发危机的及时应对。"),
    ("因果分析", "result / effect", "repercussion / implication", "深远影响，后果", "Digital fatigue carries far-reaching implications for workplace creativity.", "数字疲劳对职场创造力具有深远影响。"),
    ("因果分析", "main reason", "primary driver / root cause", "主要驱动力，根源", "Misaligned incentives remain the root cause of recurring short-termism.", "激励错位仍是反复出现短期主义的根源。"),
    ("因果分析", "affect deeply", "exert a profound impact on", "对……产生深远影响", "Family norms exert a profound impact on adolescents' emotional resilience.", "家庭规范对青少年的情绪韧性产生深远影响。"),

    # ===== 现象趋势 (16) =====
    ("现象趋势", "increase quickly", "surge / skyrocket", "激增，飙升", "Demand for interdisciplinary talent has surged over the past decade.", "过去十年中，对交叉学科人才的需求激增。"),
    ("现象趋势", "decrease", "decline / diminish", "下降，削弱", "Print circulation continues to decline as audiences migrate online.", "随着受众向线上迁移，纸媒发行量持续下滑。"),
    ("现象趋势", "grow steadily", "mount / escalate", "日益增长，不断升级", "Concerns over algorithmic opacity continue to escalate worldwide.", "全球对算法不透明性的担忧持续升级。"),
    ("现象趋势", "become popular", "gain currency / prevail", "流行起来，盛行", "Collaborative consumption has steadily gained currency among young urbanites.", "协作消费在年轻都市群体中逐渐流行起来。"),
    ("现象趋势", "appear", "emerge / materialize", "浮现，显现", "New ethical dilemmas materialize alongside every wave of automation.", "伴随每一波自动化浪潮，新的伦理困境都会浮现。"),
    ("现象趋势", "change", "transform / undergo a shift", "转型，经历转变", "Traditional libraries are undergoing a profound shift toward civic hubs.", "传统图书馆正在经历向公共文化枢纽的深刻转型。"),
    ("现象趋势", "more and more", "an increasing number of / mounting", "越来越多的，日益加剧的", "Mounting evidence highlights the restorative value of offline solitude.", "越来越多的证据凸显了线下独处的恢复价值。"),
    ("现象趋势", "common", "ubiquitous / prevalent", "无处不在的，普遍的", "Instant messaging has become ubiquitous in both academic and corporate life.", "即时通讯在学术界与职场中都已变得无处不在。"),
    ("现象趋势", "stay the same", "remain stagnant / persist", "停滞不前；持续存在", "Regional disparities persist unless targeted investments intervene.", "除非有针对性的投资介入，否则区域差距将持续存在。"),
    ("现象趋势", "go up and down", "fluctuate", "波动，起伏", "Public optimism fluctuates sharply amid uncertain economic headlines.", "在充满不确定性的经济新闻中，公众乐观情绪剧烈波动。"),
    ("现象趋势", "disappear", "vanish / fade away", "消逝，逐渐褪去", "Craft traditions risk fading away without vibrant modern storytelling.", "缺乏充满活力的现代表达，传统手艺可能逐渐消逝。"),
    ("现象趋势", "spread", "proliferate / permeate", "激增扩散；渗透", "Short-video habits now permeate nearly every corner of leisure time.", "短视频习惯如今已渗透到休闲时间的几乎每个角落。"),
    ("现象趋势", "trend", "trajectory / tendency", "轨迹，发展趋势", "The upward trajectory of green investment signals a structural transition.", "绿色投资的上行轨迹标志着一场结构性转型。"),
    ("现象趋势", "at the same time", "simultaneously / concurrently", "同时地，同步地", "Cities must expand transit while concurrently reducing carbon footprints.", "城市必须在拓展交通的同时同步降低碳足迹。"),
    ("现象趋势", "big difference", "stark contrast / widening chasm", "鲜明对比，扩大的鸿沟", "The drawing reveals a stark contrast between online polish and offline strain.", "这幅漫画揭示了线上光鲜与线下疲惫之间的鲜明对比。"),
    ("现象趋势", "nowadays", "in the contemporary era", "在当代社会", "In the contemporary era, discernment matters more than raw information access.", "在当代社会，辨别力比单纯获取信息更为重要。"),

    # ===== 问题对策 (16) =====
    ("问题对策", "solve (a problem)", "address / tackle / remedy", "解决，应对，补救", "Coordinated policy is vital to tackle structural youth unemployment.", "协调一致的政策对于应对青年结构性失业至关重要。"),
    ("问题对策", "reduce (harm)", "alleviate / mitigate", "缓解，减轻", "Targeted grants help mitigate financial stress among first-generation students.", "定向资助有助于缓解第一代大学生的经济压力。"),
    ("问题对策", "stop (bad trend)", "curb / arrest", "遏制，抑制", "Stricter disclosure rules are needed to curb deceptive marketing practices.", "需要更严格的披露规则来遏制误导性营销行为。"),
    ("问题对策", "make better", "refine / enhance / bolster", "完善，提升，增强", "Peer feedback loops reliably bolster the rigor of undergraduate research.", "同行反馈机制能够可靠地增强本科研究的严谨性。"),
    ("问题对策", "should do", "be imperative to / be obligated to", "亟需，有责任做", "It is imperative to cultivate digital literacy from an early age.", "从年少时期培养数字素养势在必行。"),
    ("问题对策", "take measures", "enact policies / adopt initiatives", "制定政策，采取举措", "Local councils should adopt initiatives that protect green public spaces.", "地方议会应采取措施保护公共绿地。"),
    ("问题对策", "build / create", "forge / cultivate / foster", "缔结，培养，营造", "Schools must cultivate curiosity alongside foundational quantitative mastery.", "学校必须在夯实数理基础的同时培养好奇心。"),
    ("问题对策", "remove (barrier)", "eliminate / dismantle", "消除，拆除（障碍）", "Open-access platforms dismantle cost barriers to global scientific knowledge.", "开放获取平台消除了获取全球科学知识的成本壁垒。"),
    ("问题对策", "fix / correct", "rectify / redress", "纠正，补救", "Prompt transparency helps rectify flawed public perceptions.", "及时的透明度有助于纠正错误的公众认知。"),
    ("问题对策", "protect", "safeguard / preserve", "捍卫，妥善保护", "Robust legislation must safeguard personal privacy without stifling progress.", "健全的立法必须在捍卫个人隐私的同时不扼杀进步。"),
    ("问题对策", "control / manage", "regulate / steer", "监管，引导", "Prudent frameworks steer innovation toward broadly shared social benefits.", "审慎的框架引导创新朝向广泛共享的社会收益。"),
    ("问题对策", "combine", "integrate / reconcile", "融合，调和", "Thoughtful urban planning reconciles economic dynamism with livability.", "周密的城市规划调和了经济活力与宜居性。"),
    ("问题对策", "use", "harness / leverage / utilize", "驾驭，善用，利用", "Educators should harness adaptive tools to personalize remedial support.", "教育者应善用自适应工具提供个性化的补习支持。"),
    ("问题对策", "balance", "strike a balance between", "在……之间取得平衡", "Healthy ambition strikes a balance between striving and quiet contentment.", "健康的抱负在进取与从容满足之间取得平衡。"),
    ("问题对策", "deal with", "grapple with / navigate", "努力应对，驾驭", "Graduates must learn to navigate ambiguity with poise and rigor.", "毕业生必须学会以从容与严谨驾驭不确定性。"),
    ("问题对策", "pay attention to", "prioritize / attach great importance to", "优先考虑，高度重视", "Responsible governance prioritizes long-term resilience over quick applause.", "负责任的治理将长期韧性置于即时掌声之上。"),

    # ===== 利弊评价 (16) =====
    ("利弊评价", "good / positive", "beneficial / constructive", "有益的，建设性的", "Constructive critique sharpens ideas far more effectively than flattery.", "建设性批评远比奉承更能打磨观点。"),
    ("利弊评价", "bad / harmful", "detrimental / adverse", "有害的，不利的", "Chronic sleep loss exerts a detrimental effect on sound judgment.", "长期睡眠不足会对明智判断产生有害影响。"),
    ("利弊评价", "advantage", "merit / virtue / upside", "优点，优势，积极面", "Every efficiency gain carries both an obvious upside and subtle trade-offs.", "每一项效率提升都兼具显性优势与微妙的权衡取舍。"),
    ("利弊评价", "disadvantage", "drawback / pitfall / downside", "弊端，隐患，缺陷", "Over-reliance on metrics creates the pitfall of chasing numbers over quality.", "过度依赖指标容易陷入追逐数字而忽视质量的陷阱。"),
    ("利弊评价", "useful / helpful", "conducive to / instrumental in", "有助于，起关键作用", "Quiet reading rooms are highly conducive to sustained deep concentration.", "安静的阅览室非常有助于保持深度专注。"),
    ("利弊评价", "dangerous", "hazardous / perilous", "危险的，充满风险的", "Ignoring early structural warnings is a perilous shortcut for any institution.", "忽视早期结构性警告对任何机构都是危险的捷径。"),
    ("利弊评价", "successful / effective", "viable / efficacious", "可行的，富有成效的", "Community-led conservation proved both financially viable and durable.", "社区主导的保护模式被证明既财务可行又持久。"),
    ("利弊评价", "practical", "pragmatic / feasible", "务实的，切实可行的", "A pragmatic compromise often outperforms an unattainable ideal blueprint.", "务实的折中方案往往胜过遥不可及的理想蓝图。"),
    ("利弊评价", "fair", "equitable / impartial", "公平公正的", "Impartial peer review protects the credibility of published scholarship.", "公正的同行评审保护已发表学术成果的公信力。"),
    ("利弊评价", "short-sighted", "myopic / short-termist", "目光短浅的", "Myopic budget cuts undermine long-range scientific competitiveness.", "目光短浅的预算削减削弱了长期科学竞争力。"),
    ("利弊评价", "double-edged", "a double-edged sword", "一把双刃剑", "Algorithmic convenience remains a double-edged sword for independent inquiry.", "算法便利对独立探究而言依然是一把双刃剑。"),
    ("利弊评价", "attractive / convincing", "compelling / persuasive", "令人信服的", "The author advances a compelling case for balancing speed with reflection.", "作者就平衡速度与反思提出了令人信服的论点。"),
    ("利弊评价", "unreasonable", "untenable / groundless", "站不住脚的，无根据的", "Purely anecdotal assumptions are untenable in rigorous policy design.", "纯粹轶事性的假设在严谨政策设计中站不住脚。"),
    ("利弊评价", "promising", "auspicious / encouraging", "充满希望的，令人鼓舞的", "Pilot outcomes offer encouraging evidence for scaling rural mentorship.", "试点结果为扩大农村导师计划提供了令人鼓舞的证据。"),
    ("利弊评价", "sustainable", "enduring / resilient", "持久的，富有韧性的", "Enduring cultural vitality grows from openness rather than rigid isolation.", "持久的文化活力源自开放而非僵化的封闭。"),
    ("利弊评价", "worth doing", "merit attention / warrant investment", "值得关注/值得投入", "Mental wellness initiatives fully warrant sustained institutional investment.", "心理健康举措完全值得持续的机构投入。"),

    # ===== 重要程度 (16) =====
    ("重要程度", "very important", "pivotal / indispensable", "至关重要的，不可或缺的", "Critical thinking is indispensable for navigating an age of synthetic media.", "在合成媒体时代，批判性思维不可或缺。"),
    ("重要程度", "key / main", "paramount / overarching", "首要的，压倒一切的", "Public safety remains of paramount concern in infrastructure engineering.", "在基础设施工程中，公共安全始终是首要关切。"),
    ("重要程度", "important role", "vital / decisive role", "关键/决定性作用", "Mentorship plays a decisive role in shaping early research integrity.", "导师制在塑造早期研究诚信方面起决定性作用。"),
    ("重要程度", "big / great", "substantial / formidable", "重大的，相当大的；严峻的", "Adapting aging grids poses a formidable engineering challenge.", "改造老化电网构成了一项严峻的工程挑战。"),
    ("重要程度", "obvious / clear", "pronounced / unmistakable", "显著的，毋庸置疑的", "The shift toward mindful consumption has become unmistakable.", "向理性消费的转变已变得毋庸置疑。"),
    ("重要程度", "very small", "negligible / marginal", "微不足道的，边缘的", "Short-term publicity yields only marginal improvements in real literacy.", "短期宣传对真实素养的提升微乎其微。"),
    ("重要程度", "serious", "acute / profound / grave", "严峻的，深远的", "Water scarcity presents an acute test for regional cooperation.", "水资源短缺对区域合作构成了严峻考验。"),
    ("重要程度", "deep", "profound / far-reaching", "深刻的，影响深远的", "Early habits exert a far-reaching influence on lifelong learning curves.", "早期习惯对终身学习曲线产生深远影响。"),
    ("重要程度", "necessary", "essential / imperative", "必要的，紧迫的", "Clear communication is essential when policies entail short-term sacrifice.", "当政策意味着短期牺牲时，清晰沟通至关重要。"),
    ("重要程度", "famous / notable", "prominent / celebrated", "突出的，著名的", "Prominent thinkers have long cautioned against mistaking noise for wisdom.", "杰出思想家早就告诫不要将喧嚣误作智慧。"),
    ("重要程度", "unique / special", "distinctive / singular", "独特的，非凡的", "Independent bookstores offer a distinctive civic atmosphere.", "独立书店提供了一种独特的公共文化氛围。"),
    ("重要程度", "fundamental", "foundational / underlying", "基础性的，根本的", "Reading endurance is a foundational pillar of scholarly depth.", "阅读耐力是学术深度的基础支柱。"),
    ("重要程度", "especially", "notably / particularly", "尤其，显著地", "Rural communities, notably older residents, face steeper transit gaps.", "农村社区，尤其是年长居民，面临更严重的交通短缺。"),
    ("重要程度", "very much", "markedly / profoundly", "显著地，深刻地", "Consistent feedback markedly accelerates writing fluency.", "持续的反馈显著加速写作流畅度的提升。"),
    ("重要程度", "almost impossible", "unrealistic / unattainable", "不切实际的，难以企及的", "Instant perfection is an unattainable goal; iterative progress is wiser.", "一蹴而就的完美难以企及；迭代进步才是明智之选。"),
    ("重要程度", "basic / core", "integral / inherent", "不可或缺的；固有的", "Intellectual honesty is integral to trustworthy scientific inquiry.", "智识诚实是可信赖科学探究不可或缺的组成部分。"),

    # ===== 衔接过渡 (16) =====
    ("衔接过渡", "however / but", "nonetheless / nevertheless", "尽管如此，然而", "Progress appears slow; nonetheless, foundational habits compound powerfully.", "进步看似缓慢；尽管如此，基础习惯会产生强大的复利效应。"),
    ("衔接过渡", "on the other hand", "conversely / by contrast", "相反地，相比之下", "Shallow skimming speeds coverage; conversely, deep reading builds synthesis.", "浅层略读加快浏览速度；相反，深度阅读建立综合能力。"),
    ("衔接过渡", "besides / also", "moreover / furthermore", "此外，更为重要的是", "Moreover, collaborative projects cultivate empathy across diverse backgrounds.", "此外，协作项目能培养跨多元背景的同理心。"),
    ("衔接过渡", "for example", "for instance / to illustrate", "例如，举例而言", "To illustrate, open libraries routinely double as neighborhood learning hubs.", "举例而言，开放图书馆往往同时充当社区学习中心。"),
    ("衔接过渡", "in conclusion", "ultimately / taken together", "归根结底，综合而言", "Taken together, these arguments favor steady reform over hasty disruption.", "综合而言，这些论点支持稳健改革而非草率颠覆。"),
    ("衔接过渡", "in fact", "as a matter of fact / indeed", "事实上，诚然", "Indeed, modest daily discipline frequently outlasts sporadic intensity.", "事实上，适度的日常自律往往胜过偶发的高强度冲刺。"),
    ("衔接过渡", "although", "albeit / granted that", "尽管，诚然", "The solution is effective, albeit costly during its initial rollout.", "该方案行之有效，尽管在初期推行阶段成本高昂。"),
    ("衔接过渡", "firstly / secondly", "primarily / subsequently", "首先；随后", "Primarily, institutions must ensure fairness; subsequently, they can optimize speed.", "首先，机构必须确保公平；随后，方可优化速度。"),
    ("衔接过渡", "because of this", "hence / thereby", "由此，从而", "Clear rubric criteria reduce ambiguity, thereby fostering trust in grading.", "清晰的评分标准减少歧义，从而增强对评分的信任。"),
    ("衔接过渡", "in other words", "put differently / that is to say", "换言之", "Put differently, convenience should serve human judgment rather than replace it.", "换言之，便利应当服务于人类判断而非取而代之。"),
    ("衔接过渡", "as for / about", "with respect to / regarding", "就……而言，关于", "With respect to lifelong growth, curiosity outweighs innate pedigree.", "就终身成长而言，好奇心胜过天生背景。"),
    ("衔接过渡", "instead", "rather / conversely", "相反，而是", "Rather than chasing fleeting trends, scholars prioritize enduring questions.", "学者们不是追逐短暂潮流，而是优先关注持久命题。"),
    ("衔接过渡", "clearly / obviously", "evidently / undeniably", "显然，毋庸置疑", "Undeniably, thoughtful restraint strengthens every persuasive argument.", "毋庸置疑，审慎的克制会让每一个论证更有说服力。"),
    ("衔接过渡", "even though", "notwithstanding / despite", "尽管，虽然", "Notwithstanding short-term friction, transparent rules pay lasting dividends.", "尽管存在短期摩擦，透明规则终将带来持久回报。"),
    ("衔接过渡", "meanwhile", "in tandem / simultaneously", "同步地，与此同时", "Cultural pride thrives in tandem with humble openness to outside ideas.", "文化自信与对外来思想的谦逊开放相辅相成。"),
    ("衔接过渡", "above all", "first and foremost / above all else", "首要的是，最为重要的是", "First and foremost, education should teach young minds how to think independently.", "首要的是，教育应当教会年轻头脑如何独立思考。"),
]
