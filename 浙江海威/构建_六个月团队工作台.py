from pathlib import Path
import json
import re


ROOT = Path(__file__).resolve().parent
JD = (ROOT / "岗位职能划分_工作颗粒度初稿.md").read_text(encoding="utf-8")
OLD = (ROOT / "价值流岗位工作台_当前版本.html").read_text(encoding="utf-8")
OUT = ROOT / "海威_0-6个月团队与四项工作台.html"

source_match = re.search(r'<script type="application/json" id="seed">(.*?)</script>', OLD, re.S)
assert source_match, "原岗位矩阵数据未找到"
source = json.loads(source_match.group(1))
source_roles = {r["id"]: r for r in source["roles"]}
nodes = {n["id"]: n["title"] for n in source["nodes"]}
node_lanes = {n["id"]: n["lane"] for n in source["nodes"]}
support_groups = {g["id"]: g["title"] for g in source["supportGroups"]}

info_ids = ["it_mgr", "netsec", "developer", "erp", "plm", "oa", "desktop"]
plan_ids = ["logistics_mgr", "prod_supervisor", "planner", "warehouse_mgr", "valuable_mgr", "warehouse_lead", "warehouse_clerk", "keeper", "forklift", "tool_keeper", "packer", "driver"]
ids = info_ids + plan_ids

profile = {
    "it_mgr": ("关键牵头", "信息架构、系统项目与跨部门接口", "主数据来源与变更治理；两套工具的技术边界", ["master", "capa", "physical", "people"], "系统动作如何对应业务责任和验收"),
    "netsec": ("按需协作", "网络、终端连接与信息安全", "部署、接口安全与权限边界", ["master", "physical"], "设备与系统身份、最小权限"),
    "developer": ("关键实施", "U9C 开发、接口、报表与发布", "主数据映射及两套工具的接口样例", ["master", "capa", "physical"], "来源版本、失败回退与数据一致性"),
    "erp": ("关键实施", "ERP 业务应用与跨系统差异处理", "产品、物料、库存、计划的权威来源核对", ["master", "capa", "physical"], "计划与库存字段的业务含义"),
    "plm": ("专业接口", "PLM 生命周期、BOM／物料与接口", "产品、物料、工艺变更的来源与生效", ["master", "capa"], "工程变更如何影响已发布数据"),
    "oa": ("职责待核", "原 JD 缺少工作动作", "先确认 OA 是否参与审批流", ["people"], "待岗位职责核实后确定"),
    "desktop": ("职责待核", "原 JD 岗位字段与工作动作空白", "先确认终端支持及现场设备边界", ["people"], "待岗位职责核实后确定"),
    "logistics_mgr": ("业务牵头", "供需平衡、计划、交付与库存总体责任", "确认试点目标、业务约束和阶段验收", ["capa", "physical", "master", "people"], "需求—产能—库存—交付的因果链"),
    "prod_supervisor": ("关键牵头", "月／周／日排程审核与异常协调", "Capa 参数适用性、计划改版与偏差复核", ["capa", "master", "people"], "SA、CT、瓶颈和计划变更"),
    "planner": ("关键使用", "计划编制、工单下达与进度反馈", "真实计划样本、日常输入与异常回执", ["capa", "master", "people"], "为什么不能用平均产能代替现场约束"),
    "warehouse_mgr": ("业务牵头", "仓储运营、账实准确与安全", "物理场景、库位／HU 及执行反馈确认", ["physical", "master", "people"], "库存水位、物理容量与账实差异"),
    "valuable_mgr": ("场景协作", "刀具、夹具、备件专库", "专库位置、保管与追溯边界", ["physical", "people"], "专库物品身份与实物状态"),
    "warehouse_lead": ("关键使用", "班组任务调度与作业复核", "配送与交接动作的现场验证", ["physical", "people"], "任务、位置、数量、时间与异常回执"),
    "warehouse_clerk": ("关键使用", "单据和库存数据", "库位、库存与实物差异的来源核对", ["physical", "master", "people"], "单据、实物、系统库存的三方对应"),
    "keeper": ("现场验证", "收发存盘及扫码", "点位、路径、扫码和交接样本", ["physical", "people"], "一次收发动作如何形成可信数据"),
    "forklift": ("现场验证", "装卸搬运和叉车安全", "路线、车辆约束与实际通行核实", ["physical", "people"], "路径候选与真实可通行的区别"),
    "tool_keeper": ("场景协作", "刀具台账、领用与报废", "专库物料和位置事件", ["physical", "people"], "领用和报废的版本、状态与回执"),
    "packer": ("场景协作", "包装与发货准备", "HU、包装尺寸、标签和待发货区", ["physical", "people"], "包装单元如何影响库容与运输"),
    "driver": ("场景协作", "运输、签收与异常取证", "运输路线和交付回单的事实核对", ["physical", "people"], "交付状态、时间与异常证据"),
}

def section_for(role_id):
    return "二、信息部" if role_id in info_ids else "五、计划物流部与仓库"

def extract_actions(role_name, section):
    begin = JD.index("## " + section)
    end = JD.find("\n## ", begin + 4)
    chunk = JD[begin:end if end >= 0 else None]
    name = role_name.replace("（C#／U9C）", "（C#／U9C）")
    pattern = r"^### " + re.escape(name) + r"｜.*$"
    match = re.search(pattern, chunk, re.M)
    if not match:
        return []
    after = chunk[match.end():]
    next_heading = re.search(r"^### |^## ", after, re.M)
    block = after[:next_heading.start()] if next_heading else after
    return [m.group(1).strip() for m in re.finditer(r"^\d+\.\s+(.+)$", block, re.M)]

roles = []
for rid in ids:
    src = source_roles[rid]
    phase, capability, task, streams, training = profile[rid]
    actions = extract_actions(src["name"], section_for(rid))
    roles.append({
        "id": rid, "name": src["name"], "dept": "信息部" if rid in info_ids else "计划物流部／仓储",
        "phase": phase, "capability": capability, "task": task, "streams": streams,
        "training": training, "jdActions": actions, "jdNote": src.get("note", ""),
        "flowNodes": [nodes[n] for n in src.get("nodes", []) if n in nodes],
        "valueFlow": {
            "type": src["bucket"],
            "lane": sorted({node_lanes[n] for n in src.get("nodes", []) if n in node_lanes}),
            "nodes": [nodes[n] for n in src.get("nodes", []) if n in nodes],
            "support": support_groups.get(src.get("group"), ""),
        },
    })

assert len(roles) == 19
assert all(r["jdActions"] or r["id"] in ("oa", "desktop") for r in roles)
data = json.dumps(roles, ensure_ascii=False).replace("<", "\\u003c")
flow_data = json.dumps([{"id": n["id"], "lane": n["lane"], "title": n["title"], "tasks": n.get("tasks", []), "external": n.get("external", False)} for n in source["nodes"]], ensure_ascii=False).replace("<", "\\u003c")

html = r'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>海威 0–6 个月团队工作台</title>
<style>
:root{--ink:#162c3b;--muted:#597181;--line:#d6e2e7;--bg:#f3f7f8;--paper:#fff;--blue:#1c6d9e;--teal:#087c6d;--amber:#a56a18}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.55 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}button,input,select,textarea{font:inherit}button{cursor:pointer;border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:7px;padding:7px 10px}button:hover{background:#edf6f8}button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid #39a992;outline-offset:2px}
header{background:#fff;border-bottom:1px solid var(--line);padding:20px max(22px,calc((100vw - 1400px)/2)) 16px}h1{font-size:27px;line-height:1.2;margin:2px 0 5px}.eyebrow{font-size:11px;font-weight:800;letter-spacing:.13em;color:var(--blue)}header p{margin:0;color:var(--muted)}.shell{max-width:1440px;margin:auto;padding:18px}.notice{border-left:4px solid var(--teal);background:#e7f5f0;padding:10px 13px;margin-bottom:15px}.metrics{display:flex;gap:9px;flex-wrap:wrap;margin-bottom:15px}.metric{background:#fff;border:1px solid var(--line);border-radius:8px;padding:8px 13px}.metric strong{font-size:22px;margin-right:5px}.metric span{font-size:12px;color:var(--muted)}
.toolbar{display:flex;gap:7px;align-items:center;flex-wrap:wrap;background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px;margin-bottom:15px}.toolbar input{min-width:220px;flex:1;padding:8px;border:1px solid var(--line);border-radius:6px}.toolbar button[aria-pressed="true"]{background:var(--ink);color:#fff;border-color:var(--ink)}.toolbar .spacer{flex:1}
.layout{display:grid;grid-template-columns:295px minmax(0,1fr) 355px;gap:13px;align-items:start}.panel{background:#fff;border:1px solid var(--line);border-radius:10px;min-width:0}.panel h2{font-size:17px;margin:0 0 8px}.side,.detail{padding:15px;position:sticky;top:10px;max-height:calc(100vh - 20px);overflow:auto}.role-list{display:grid;gap:4px}.role-row{width:100%;text-align:left;display:flex;justify-content:space-between;align-items:center;gap:6px;min-height:38px}.role-row.active{border-color:#56a997;background:#e9f7f3}.role-row small{color:var(--muted);font-size:10px;white-space:nowrap}.group-title{font-size:11px;font-weight:800;letter-spacing:.08em;color:var(--muted);margin:13px 0 5px}.group-title:first-child{margin-top:0}.main{padding:16px}.section-intro{display:flex;justify-content:space-between;gap:8px;align-items:start;flex-wrap:wrap}.section-intro p{font-size:12px;color:var(--muted);margin:2px 0 12px}
.work-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:5px 0 16px}.work-card{border:1px solid var(--line);background:#f9fbfc;border-radius:8px;padding:10px;min-height:125px;text-align:left}.work-card b{display:block;font-size:13px}.work-card span{display:block;font-size:11px;color:var(--muted);margin-top:5px}.work-card.active{background:#e8f4f8;border-color:#62a8cf}.work-card .count{font-size:20px;color:var(--blue);font-weight:800}.matrix-wrap{overflow:auto}.matrix{border-collapse:collapse;width:100%;font-size:12px}.matrix th,.matrix td{padding:8px;border-top:1px solid var(--line);text-align:left;vertical-align:top}.matrix thead th{background:#f2f7f9;position:sticky;top:0}.matrix th:first-child{min-width:125px}.matrix tbody tr{cursor:pointer}.matrix tbody tr:hover,.matrix tbody tr.selected{background:#eaf7f3}.matrix .dot{text-align:center;font-weight:800;color:var(--teal)}.matrix .muted-dot{text-align:center;color:#b8c6cc}.pill{font-size:10px;padding:2px 6px;border-radius:4px;white-space:nowrap}.pill.key{background:#d9f2e9;color:#126c57}.pill.use{background:#e5f1fa;color:#245b81}.pill.wait{background:#fff2d7;color:#80580e}.pill.other{background:#eef1f3;color:#536875}.sub{font-size:11px;color:var(--muted)}
.detail h3{font-size:17px;margin:0 0 4px}.detail p{margin:5px 0}.detail .line{border-top:1px solid var(--line);margin:11px 0}.detail ul{padding-left:18px;margin:6px 0}.detail li{margin:5px 0;font-size:12px}.detail label{display:block;font-size:12px;font-weight:700;margin-top:12px}.detail textarea,.detail select{display:block;width:100%;margin-top:5px;border:1px solid var(--line);border-radius:6px;padding:8px}.detail textarea{min-height:78px}.detail .source{font-size:11px;color:var(--muted)}
.lower{display:grid;grid-template-columns:1fr 1fr;gap:13px;margin-top:13px}.lower .panel{padding:15px}.lower p{color:var(--muted);font-size:12px}.week{border-top:1px solid var(--line);padding:8px 0;display:grid;grid-template-columns:75px 1fr;gap:8px}.week b{color:var(--blue)}.week span{font-size:12px}.docs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.doc{border:1px solid var(--line);border-radius:7px;padding:9px;font-size:12px}.doc b{display:block}.doc span{color:var(--muted)}.footer{font-size:11px;color:var(--muted);padding:16px 0}.empty{padding:15px;color:var(--muted)}
@media(max-width:1180px){.layout{grid-template-columns:250px minmax(0,1fr)}.detail{grid-column:1/-1;position:static;max-height:none}.work-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:700px){.layout,.lower{display:block}.side,.detail{position:static;max-height:none;margin-bottom:12px}.main{margin-bottom:12px}.shell{padding:9px}.docs{grid-template-columns:1fr}.toolbar input{min-width:100%}}
.flow-place{min-width:165px;max-width:250px}.flow-tag{display:inline-block;padding:2px 5px;margin:2px 2px 0 0;border-radius:4px;background:#e8f3f6;color:#215b74;font-size:10px}.flow-tag.physical{background:#e8f5ec;color:#23624e}.flow-tag.support{background:#eef0f5;color:#526178}.flow-tag.pending{background:#fff3de;color:#8b621a}
.view-tabs{display:flex;gap:7px;margin-bottom:14px}.view-tabs button[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:#fff}.flow-lane{border:1px solid var(--line);border-top:4px solid var(--blue);border-radius:9px;margin:10px 0;padding:10px;overflow:auto}.flow-lane.physical{border-top-color:var(--teal)}.flow-lane h3{margin:0 0 3px;font-size:15px}.flow-lane p{margin:0 0 9px;font-size:11px;color:var(--muted)}.flow-line{display:flex;gap:18px;width:max-content;padding:3px 2px 10px}.flow-line.reverse{flex-direction:row-reverse}.flow-node{width:170px;min-height:175px;text-align:left;border:1px solid #aac8d7;background:#f7fbfd;position:relative;padding:9px}.physical .flow-node{border-color:#a8d0bd;background:#f7fcf9}.flow-node.active{box-shadow:0 0 0 3px #6bb7aa}.flow-node h4{margin:0 0 5px;font-size:13px}.flow-node p{font-size:10px;line-height:1.4}.flow-node .flow-people{display:flex;flex-wrap:wrap;gap:3px;margin-top:8px}.flow-node .flow-people span{background:#e7f1f3;color:#1e596b;border-radius:3px;padding:2px 4px;font-size:10px}.flow-node.external{background:#f4f5f6}.flow-detail{border:1px solid var(--line);border-radius:8px;padding:12px;margin-top:10px}.flow-detail h3{margin:0 0 6px}.flow-detail ul{padding-left:18px;margin:6px 0}.flow-detail li{font-size:12px;margin:4px 0}.flow-detail button{font-size:11px;margin:3px}.flow-support{border:1px solid var(--line);background:#f6f8fa;border-radius:8px;padding:10px;margin:10px 0}.flow-support button{font-size:11px;margin:3px}
.flow-node.gap{background:#fff6df;border:2px solid #d49a2e}.physical .flow-node.gap{background:#fff6df;border-color:#d49a2e}.flow-node.gap h4{color:#79520d}.flow-node .gap-label{display:block;background:#f5d891;color:#704a0b;border-radius:4px;padding:2px 5px;margin:0 0 6px;font-size:10px;font-weight:800}.flow-gap-summary{padding:8px 10px;border:1px solid #e1bd6e;border-radius:6px;background:#fff9eb;color:#765313;font-size:12px;margin:3px 0 10px}
.assign-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;max-height:200px;overflow:auto;margin:7px 0}.assign-list label{font-size:11px;display:flex;gap:5px;align-items:flex-start;padding:4px;background:#f6f9fa;border-radius:4px}.assign-list input{margin-top:3px}.person-add{display:flex;gap:5px;flex-wrap:wrap;margin:8px 0}.person-add input,.person-add select{min-width:120px;max-width:100%;padding:6px;border:1px solid var(--line);border-radius:5px}.flow-detail .line{border-top:1px solid var(--line);margin:12px 0}
</style></head><body>
<header><div class="eyebrow">海威入职准备 · 独立团队界面</div><h1>0–6 个月团队与四项工作</h1><p>仅展示信息部与计划物流部／仓储的现有 JD 岗位；按岗位职责讨论参与方式，不代表实际人员名单或编制。</p></header>
<div class="shell"><div class="notice"><strong>工作顺序：</strong>先核对人员与业务动作，确定培训对象；主数据模块只管共享身份、映射、版本与生效期。Capa 与物理投影并行推进、各自验收，无需互为前置。</div>
<div class="metrics"><div class="metric"><strong>19</strong><span>JD 岗位条目，非人数</span></div><div class="metric"><strong>7</strong><span>信息部岗位 JD</span></div><div class="metric"><strong>12</strong><span>计划物流／仓储岗位 JD</span></div><div class="metric"><strong>4</strong><span>工作线</span></div></div>
<div class="toolbar"><button data-dept="all" aria-pressed="true">全部岗位</button><button data-dept="信息部" aria-pressed="false">信息部</button><button data-dept="计划物流部／仓储" aria-pressed="false">计划物流／仓储</button><input id="search" type="search" placeholder="搜索岗位、职责、培训主题" aria-label="搜索岗位"><span class="spacer"></span><button id="export">导出讨论记录</button></div>
<div class="layout"><aside class="panel side"><h2>团队岗位</h2><div id="roleList" class="role-list"></div><p class="sub">点岗位查看 JD 动作、四项工作位置与培训内容。OA、桌面运维的原 JD 仍待补齐。</p></aside>
<main class="panel main"><div class="view-tabs" role="group" aria-label="工作台视角"><button data-view="roles" aria-pressed="true">岗位视角</button><button data-view="flow" aria-pressed="false">价值流视角</button></div><div id="rolesPage"><div class="section-intro"><div><h2>四项工作与岗位矩阵</h2><p>“价值流人物分布”沿用原价值流界面的岗位落位；点击矩阵行查看 JD 动作。</p></div><button id="clearStream">清除工作筛选</button></div><div class="work-grid" id="workGrid"></div><div class="matrix-wrap"><table class="matrix"><thead><tr><th>岗位</th><th>价值流人物分布</th><th>准备阶段位置</th><th>Capa</th><th>物理投影</th><th>主数据</th><th>人员／业务</th></tr></thead><tbody id="matrixBody"></tbody></table></div></div><div id="flowPage" hidden><div class="section-intro"><div><h2>价值流上的团队分布</h2><p>上层信息流向右；下层实物流向左。琥珀色表示这 19 个岗位在内部节点无直接落位；灰色外部交接点不计入缺口。</p></div></div><div id="flowGapSummary" class="flow-gap-summary"></div><div id="flowCanvas"></div><div id="flowNodeDetail" class="flow-detail"></div></div></main>
<aside class="panel detail" id="detail"></aside></div>
<div class="lower"><section class="panel"><h2>12 月准备 → 进场后六个月</h2><p>十二月完成人员映射、培训底稿和三项技术材料；入职后按现场证据修正，六个月末评估。</p><div class="week"><b>W49</b><span>先核对本页岗位和业务动作，确定培训对象；四项完成边界。</span></div><div class="week"><b>W50</b><span>收紧主数据身份／变更契约；两套软件各自演示。</span></div><div class="week"><b>W51</b><span>Capa 和物理投影并行收敛；岗位映射与培训样章。</span></div><div class="week"><b>W52</b><span>四项串讲、中英文自我介绍、入职第一周访谈包。</span></div><div class="week"><b>W53</b><span>封版、备份；宁波找房和元旦前行程缓冲。</span></div><div class="week"><b>0–6 月</b><span>进场核实真实岗位／数据／优先级；试点、复盘和下一阶段建议。</span></div></section>
<section class="panel"><h2>按岗位准备的材料</h2><p>培训先讲业务因果，再讲系统操作。真实海威流程与数据进场核实后定稿。</p><div class="docs"><div class="doc"><b>计划岗位</b><span>订单 → 产能约束 → 周／日计划 → 偏差 → 调整。</span></div><div class="doc"><b>仓储与实物流岗位</b><span>物料、HU、位置、搬运任务、交接与异常回执。</span></div><div class="doc"><b>信息部</b><span>权威来源、对象身份、版本、生效期、接口失败与回退。</span></div><div class="doc"><b>沟通材料</b><span>中文 30 秒／3 分钟，英文 1 分钟自我介绍；四项工作导览。</span></div></div><p>主数据不重复录入 CT／SA、BOM、Layout 几何或 HU；每项业务事实只保留一个权威维护方。</p></section></div>
<div class="footer">依据：原“价值流岗位工作台_当前版本.html”的岗位与价值流落位、《岗位职能划分_工作颗粒度初稿.md》。本页面为入职前讨论稿；未纳入采购、IE、生产等其他部门岗位。物流规划是拟设职责，作为跨部门待确认接口，不计入 19 个现有 JD 岗位。</div></div>
<script type="application/json" id="rolesData">__DATA__</script>
<script type="application/json" id="flowData">__FLOW_DATA__</script>
<script>
const roles=JSON.parse(document.getElementById('rolesData').textContent),$=id=>document.getElementById(id);
const flowNodes=JSON.parse(document.getElementById('flowData').textContent);
const streams=[['people','人员与业务矫正','先确定业务动作、岗位接口与培训对象'],['master','最小主数据','共享身份／映射／版本／生效期'],['capa','Capa & Planning','SA、R&R、参数校准与周能力'],['physical','物理数字投影','图纸、点位、路径与物流约束']];
const key='haiwei-0-6-team-notes-v1';let saved={};try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{};saved.assignments=saved.assignments||{};saved.people=saved.people||[];saved.peopleAssignments=saved.peopleAssignments||{};let dept='all',stream='',query='',selected='logistics_mgr',view='roles',selectedNode='sop';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const persist=()=>{try{localStorage.setItem(key,JSON.stringify(saved))}catch{}};
function roleIdsForNode(n){return Object.hasOwn(saved.assignments,n.id)?saved.assignments[n.id]:roles.filter(r=>r.valueFlow.nodes.includes(n.title)).map(r=>r.id)}
function peopleForNode(n){return saved.people.filter(p=>(saved.peopleAssignments[n.id]||[]).includes(p.id))}
function applyAssignments(){for(const n of flowNodes){if(!Object.hasOwn(saved.assignments,n.id))continue;for(const r of roles){r.valueFlow.nodes=r.valueFlow.nodes.filter(x=>x!==n.title);if(saved.assignments[n.id].includes(r.id))r.valueFlow.nodes.push(n.title)}}}
applyAssignments();
function visible(r){return(dept==='all'||r.dept===dept)&&(!stream||r.streams.includes(stream))&&(!query||[r.name,r.capability,r.task,r.training,...r.jdActions].join(' ').toLowerCase().includes(query))}
function pill(r){const c=r.phase.includes('待核')?'wait':r.phase.includes('牵头')||r.phase.includes('实施')?'key':r.phase.includes('使用')?'use':'other';return `<span class="pill ${c}">${esc(r.phase)}</span>`}
function renderList(){const groups=['信息部','计划物流部／仓储'];$('roleList').innerHTML=groups.map(g=>{const rs=roles.filter(r=>r.dept===g&&visible(r));return rs.length?`<div class="group-title">${g} · ${rs.length}</div>${rs.map(r=>`<button class="role-row ${selected===r.id?'active':''}" data-role="${r.id}"><span>${esc(r.name)}</span><small>${esc(r.phase)}</small></button>`).join('')}`:''}).join('')||'<div class="empty">没有匹配岗位</div>'}
function renderGrid(){const counts=Object.fromEntries(streams.map(([id])=>[id,roles.filter(r=>r.streams.includes(id)).length]));$('workGrid').innerHTML=streams.map(([id,name,desc])=>`<button class="work-card ${stream===id?'active':''}" data-stream="${id}" aria-pressed="${stream===id}"><b>${name}</b><span>${desc}</span><span class="count">${counts[id]} <small>岗位接口</small></span></button>`).join('')}
function flowPlace(r){const v=r.valueFlow;if(v.nodes.length)return `<div class="sub">价值流节点</div>${v.nodes.map(n=>`<span class="flow-tag">${esc(n)}</span>`).join('')}`;if(v.type==='support')return `<span class="flow-tag support">支持层 · ${esc(v.support)}</span>`;return '<span class="flow-tag pending">原矩阵待配置</span>'}
function renderMatrix(){const columns=['capa','physical','master','people'];$('matrixBody').innerHTML=roles.filter(visible).map(r=>`<tr data-role="${r.id}" class="${selected===r.id?'selected':''}"><th>${esc(r.name)}<div class="sub">${esc(r.dept)}</div></th><td class="flow-place">${flowPlace(r)}</td><td>${pill(r)}</td>${columns.map(id=>`<td class="${r.streams.includes(id)?'dot':'muted-dot'}">${r.streams.includes(id)?'●':'·'}</td>`).join('')}</tr>`).join('')||'<tr><td colspan="7" class="empty">没有匹配岗位</td></tr>'}
function renderDetail(){const r=roles.find(x=>x.id===selected);if(!r){$('detail').innerHTML='<h2>岗位详情</h2><p>点击岗位查看。</p>';return}const note=saved[r.id]||{};$('detail').innerHTML=`<div class="eyebrow">${esc(r.dept)} · ${esc(r.phase)}</div><h3>${esc(r.name)}</h3><p>${esc(r.capability)}</p><div class="line"></div><b>前六个月拟参与</b><p>${esc(r.task)}</p><b>培训底层逻辑</b><p>${esc(r.training)}</p><b>原矩阵价值流落位</b><p>${r.flowNodes.length?r.flowNodes.map(esc).join('、'):'支持层／待确认；不直接落在流转节点'}</p><div class="line"></div><b>JD 工作动作</b>${r.jdActions.length?`<ul>${r.jdActions.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'<p class="sub">原 JD 未给出可核验的工作动作，须进场确认。</p>'}<div class="line"></div><label>现场核实状态<select id="status"><option value="待核实" ${note.status==='待核实'||!note.status?'selected':''}>待核实</option><option value="已访谈" ${note.status==='已访谈'?'selected':''}>已访谈</option><option value="已确认" ${note.status==='已确认'?'selected':''}>已确认</option><option value="需调整" ${note.status==='需调整'?'selected':''}>需调整</option></select></label><label>访谈／培训备注<textarea id="note" placeholder="记录实际人员、工作量、数据责任或培训需要">${esc(note.text||'')}</textarea></label><p class="source">备注保存在当前浏览器，可从顶部导出。岗位是 JD 条目，不是实际人员名单。</p>`}
function renderFlow(){const available=roles.filter(visible),unplaced=flowNodes.filter(n=>!n.external&&!roleIdsForNode(n).length&&!peopleForNode(n).length);$('flowGapSummary').textContent=`内部无直接落位：${unplaced.length} 个节点${unplaced.length?' · '+unplaced.map(n=>n.title).join('、'):''}。此处可手动配置岗位 JD 与实际人员，二者分开保存。`;const makeLane=(lane,title,subtitle)=>`<section class="flow-lane ${lane}"><h3>${title}</h3><p>${subtitle}</p><div class="flow-line ${lane==='physical'?'reverse':''}">${flowNodes.filter(n=>n.lane===lane).map(n=>{const assigned=roleIdsForNode(n),placed=available.filter(r=>assigned.includes(r.id)),persons=peopleForNode(n),gap=!n.external&&!assigned.length&&!persons.length;return `<button class="flow-node ${n.external?'external':''} ${gap?'gap':''} ${selectedNode===n.id?'active':''}" data-flow-node="${n.id}">${gap?'<span class="gap-label">本团队无直接落位</span>':''}<h4>${esc(n.title)}</h4><p>${n.external?'外部交接节点':esc((n.tasks||[]).slice(0,1).join(''))}</p><div class="flow-people">${placed.map(r=>`<span>${esc(r.name)}</span>`).join('')}${persons.map(p=>`<span>人 · ${esc(p.name)}</span>`).join('')||''}${!placed.length&&!persons.length?`<span>${gap?'需核实跨部门接口':n.external?'外部岗位':'当前筛选下无岗位'}</span>`:''}</div></button>`}).join('')}</div></section>`;
const support=available.filter(r=>r.valueFlow.type==='support'),pending=available.filter(r=>r.valueFlow.type==='pending');$('flowCanvas').innerHTML=makeLane('info','信息流','客户需求 → 供应商承诺')+makeLane('physical','实物流','供应商 → 客户；按右向左阅读')+`<section class="flow-support"><b>支持层 · ${support.length} 个本团队岗位</b><div>${support.map(r=>`<button data-role="${r.id}">${esc(r.name)}</button>`).join('')||'<p>当前筛选无支持岗位</p>'}</div></section>`+`<section class="flow-support"><b>原矩阵待配置 · ${pending.length} 个岗位</b><div>${pending.map(r=>`<button data-role="${r.id}">${esc(r.name)}</button>`).join('')||'<p>当前筛选无待配置岗位</p>'}</div></section>`;
const n=flowNodes.find(x=>x.id===selectedNode);if(!n)return;const assigned=roleIdsForNode(n);$('flowNodeDetail').innerHTML=`<h3>${esc(n.title)}</h3><p class="sub">${n.lane==='info'?'信息流':'实物流'} · ${n.external?'外部交接':'内部业务'}</p><ul>${(n.tasks||[]).map(t=>`<li>${esc(t)}</li>`).join('')||'<li>原价值流矩阵未定义内部动作</li>'}</ul><div class="line"></div><b>岗位 JD 落位</b><p class="sub">勾选承担此动作的岗位；这不等于确认具体人数。</p><div class="assign-list">${roles.map(r=>`<label><input type="checkbox" data-assign-role="${r.id}" ${assigned.includes(r.id)?'checked':''}>${esc(r.name)}</label>`).join('')}</div><div class="line"></div><b>具体人员</b><p class="sub">可先登记姓名和对应岗位，再勾选是否参与当前节点。</p><div class="person-add"><input id="personName" placeholder="姓名" aria-label="人员姓名"><select id="personRole" aria-label="人员岗位">${roles.map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select><button id="addPerson">新增人员</button></div><div class="assign-list">${saved.people.map(p=>`<div><label><input type="checkbox" data-assign-person="${p.id}" ${(saved.peopleAssignments[n.id]||[]).includes(p.id)?'checked':''}>${esc(p.name)} · ${esc(roles.find(r=>r.id===p.roleId)?.name||'岗位待核')}</label><button data-delete-person="${p.id}" title="从人员登记中删除">删除</button></div>`).join('')||'<p class="sub">尚未登记人员</p>'}</div>`}
function render(){renderList();renderGrid();renderMatrix();renderFlow();renderDetail();$('rolesPage').hidden=view!=='roles';$('flowPage').hidden=view!=='flow';document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));document.querySelectorAll('[data-dept]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.dept===dept)))}
document.addEventListener('click',e=>{const v=e.target.closest('[data-view]');if(v){view=v.dataset.view;render();return}const d=e.target.closest('[data-dept]');if(d){dept=d.dataset.dept;render();return}const w=e.target.closest('[data-stream]');if(w){stream=stream===w.dataset.stream?'':w.dataset.stream;render();return}const n=e.target.closest('[data-flow-node]');if(n){selectedNode=n.dataset.flowNode;renderFlow();return}const r=e.target.closest('[data-role]');if(r){selected=r.dataset.role;render();if(innerWidth<1180)$('detail').scrollIntoView({behavior:'smooth'});return}if(e.target.id==='addPerson'){const name=$('personName').value.trim(),roleId=$('personRole').value;if(!name)return alert('请先填写姓名');const p={id:'person_'+Date.now()+'_'+Math.random().toString(36).slice(2,7),name,roleId};saved.people.push(p);saved.peopleAssignments[selectedNode]=[...(saved.peopleAssignments[selectedNode]||[]),p.id];persist();renderFlow();return}const del=e.target.closest('[data-delete-person]');if(del){if(!confirm('从人员登记及所有动作点删除此人？'))return;const id=del.dataset.deletePerson;saved.people=saved.people.filter(p=>p.id!==id);for(const nodeId of Object.keys(saved.peopleAssignments))saved.peopleAssignments[nodeId]=saved.peopleAssignments[nodeId].filter(x=>x!==id);persist();renderFlow();return}if(e.target.id==='clearStream'){stream='';render()}});
document.getElementById('flowNodeDetail').addEventListener('change',e=>{const n=flowNodes.find(x=>x.id===selectedNode);if(!n)return;const roleId=e.target.dataset.assignRole,personId=e.target.dataset.assignPerson;if(roleId){const ids=new Set(roleIdsForNode(n));e.target.checked?ids.add(roleId):ids.delete(roleId);saved.assignments[n.id]=[...ids];applyAssignments();persist();render();return}if(personId){const ids=new Set(saved.peopleAssignments[n.id]||[]);e.target.checked?ids.add(personId):ids.delete(personId);saved.peopleAssignments[n.id]=[...ids];persist();renderFlow()}});
$('search').addEventListener('input',e=>{query=e.target.value.trim().toLowerCase();render()});
$('detail').addEventListener('input',e=>{if(e.target.id==='note'){saved[selected]={...(saved[selected]||{}),text:e.target.value};localStorage.setItem(key,JSON.stringify(saved))}});
$('detail').addEventListener('change',e=>{if(e.target.id==='status'){saved[selected]={...(saved[selected]||{}),status:e.target.value};localStorage.setItem(key,JSON.stringify(saved))}});
$('export').onclick=()=>{const blob=new Blob([JSON.stringify({date:new Date().toISOString(),workspace:saved},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='海威_0-6个月团队讨论记录.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)};
render();
</script></body></html>'''

OUT.write_text(html.replace("__DATA__", data).replace("__FLOW_DATA__", flow_data), encoding="utf-8")
print(f"{OUT}\n岗位 {len(roles)}，JD 动作 {sum(len(r['jdActions']) for r in roles)}")
