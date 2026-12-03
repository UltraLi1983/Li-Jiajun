import { useState } from 'react';
import type { ActiveImportedLayout } from '../app/activeImportedLayout';
import { demoLayoutInputs, emptyLayoutInputs, loadImportedLayoutInputs, saveImportedLayoutInputs } from '../app/importedLayoutInputs';
import type { ImportedLayoutInputs, LayoutMaterialInput, LayoutTransportInput } from '../app/importedLayoutInputs';
import { useScenarioStore } from '../app/scenarioStore';
import type { TransportResourceType } from '../types/demo2';

const transportTypes: { value: TransportResourceType; label: string }[] = [
  { value: 'agv', label: 'AGV' }, { value: 'dolly', label: 'Dolly' },
  { value: 'forklift', label: '叉车' }, { value: 'pallet_jack', label: '地牛' },
  { value: 'manual_cart', label: '手推车' },
];

export function ImportedLayoutParametersPage({ layout }: { layout: ActiveImportedLayout }) {
  const scenario = useScenarioStore((state) => state.scenario);
  const [inputs, setInputs] = useState<ImportedLayoutInputs>(() => loadImportedLayoutInputs(layout.documentId));
  const [message, setMessage] = useState('');
  const current = inputs.documentId === layout.documentId ? inputs : loadImportedLayoutInputs(layout.documentId);
  const commit = (next: ImportedLayoutInputs) => {
    setInputs(next);
    setMessage(saveImportedLayoutInputs(next) ? '已保存到当前 Layout 的独立参数草稿' : '保存失败，请检查浏览器存储空间');
  };
  const updateMaterial = (id: string, patch: Partial<LayoutMaterialInput>) => commit({ ...current,
    materials: current.materials.map((item) => item.id === id ? { ...item, ...patch } : item) });
  const updateResource = (id: string, patch: Partial<LayoutTransportInput>) => commit({ ...current,
    resources: current.resources.map((item) => item.id === id ? { ...item, ...patch } : item) });
  const copyDemo = () => {
    if (current.materials.length || current.resources.length) return;
    commit(demoLayoutInputs(layout.documentId, scenario));
    setMessage('已复制演示样板参数；请逐项确认。尚未关联本页工站和配送点。');
  };
  return <div className="page-stack">
    <section className="section-card"><p className="eyebrow">SELECTED LAYOUT · PHYSICAL INPUTS</p>
      <h2>当前 Layout 的物料 HU 与运输工具</h2>
      <p>{layout.unitName || layout.fileName} · {layout.buildingName || '楼栋待定义'} / {layout.floorLabel || '楼层待定义'} · 第 {layout.pageNumber} 页。以下数据按 Layout 档案独立保存。</p>
      <p>当前仅录入物理条件；物料与工站/配送点、工具与路径尚未完成映射，不显示此 Layout 的补货趟次或运力结果。</p>
      <div className="imported-parameter-actions">
        <button type="button" onClick={copyDemo} disabled={Boolean(current.materials.length || current.resources.length)}>复制演示样板的 4 种物料与工具</button>
        <button type="button" onClick={() => commit({ ...current, materials: [...current.materials,
          { id: crypto.randomUUID(), name: `新物料 ${current.materials.length + 1}` }] })}>添加物料 HU</button>
        <button type="button" onClick={() => commit({ ...current, resources: [...current.resources,
          { id: crypto.randomUUID(), name: `新工具 ${current.resources.length + 1}`, type: 'forklift' }] })}>添加运输工具</button>
      </div>
      {message && <p role="status">{message}</p>}
      {current.source === 'demo_template' && <p>来源：演示样板模板；尺寸与配置须按客户现场数据复核。</p>}
    </section>
    <section className="section-card"><h3>物料与 HU · {current.materials.length}</h3>
      {!current.materials.length && <p>尚无物料。可添加空白物料，或明确复制演示样板作为编辑起点。</p>}
      <div className="recovery-grid">{current.materials.map((item) => <article className="recovery-card" key={item.id}>
        <TextField label="物料名称" value={item.name} onChange={(name)=>updateMaterial(item.id,{name})} />
        <NumericField label="单个总成用量" value={item.qtyPerFinishedGood} min={0} onChange={(value)=>updateMaterial(item.id,{qtyPerFinishedGood:value})} />
        <NumericField label="每 HU 数量" value={item.qtyPerHu} min={1} onChange={(value)=>updateMaterial(item.id,{qtyPerHu:value})} />
        <label className="recovery-field"><span>HU 类型</span><select value={item.huType??''}
          onChange={(event)=>{const huType=event.target.value as LayoutMaterialInput['huType']|'';updateMaterial(item.id,
            huType==='rack_cart'?{huType,stackable:false,maxStackLayers:1}:{huType:huType||undefined});}}>
          <option value="">待确认</option><option value="box">箱 / Bin</option><option value="pallet">Pallet</option>
          <option value="rack_cart">非标料架 / 台车</option><option value="container">容器</option>
        </select></label>
        <details className="recovery-physical-details"><summary>HU 物理条件</summary><div className="recovery-physical-grid">
          <NumericField label="长 m" value={item.lengthM} min={0.01} onChange={(value)=>updateMaterial(item.id,{lengthM:value})} />
          <NumericField label="宽 m" value={item.widthM} min={0.01} onChange={(value)=>updateMaterial(item.id,{widthM:value})} />
          <NumericField label="高 m" value={item.heightM} min={0.01} onChange={(value)=>updateMaterial(item.id,{heightM:value})} />
          <NumericField label="满载质量 kg" value={item.weightKg} min={0} onChange={(value)=>updateMaterial(item.id,{weightKg:value})} />
          <label className="recovery-check-field"><input type="checkbox" checked={item.stackable??false} disabled={item.huType==='rack_cart'}
            onChange={(event)=>updateMaterial(item.id,{stackable:event.target.checked,maxStackLayers:event.target.checked?Math.max(1,item.maxStackLayers??1):1})} /> HU 可堆叠</label>
          <NumericField label="最多堆叠层数" value={item.maxStackLayers} min={1} disabled={!item.stackable}
            onChange={(value)=>updateMaterial(item.id,{maxStackLayers:value===undefined?undefined:Math.round(value)})} />
        </div></details>
        <button type="button" onClick={()=>commit({ ...current, materials:current.materials.filter((other)=>other.id!==item.id) })}>删除此物料</button>
      </article>)}</div>
    </section>
    <section className="section-card"><h3>运输工具 · {current.resources.length}</h3>
      {!current.resources.length && <p>尚无运输工具。尚未输入宽度或载荷的工具，后续适配判断应标为待复核。</p>}
      <div className="recovery-grid">{current.resources.map((item) => <article className="recovery-card" key={item.id}>
        <TextField label="工具名称" value={item.name} onChange={(name)=>updateResource(item.id,{name})} />
        <label className="recovery-field"><span>工具类型</span><select value={item.type}
          onChange={(event)=>updateResource(item.id,{type:event.target.value as TransportResourceType})}>
          {transportTypes.map((type)=><option key={type.value} value={type.value}>{type.label}</option>)}
        </select></label>
        <NumericField label="可用数量" value={item.quantity} min={0} onChange={(value)=>updateResource(item.id,{quantity:value===undefined?undefined:Math.round(value)})} />
        <NumericField label="速度 m/min" value={item.speedMPerMin} min={0.01} onChange={(value)=>updateResource(item.id,{speedMPerMin:value})} />
        <details className="recovery-physical-details"><summary>工具物理条件</summary><div className="recovery-physical-grid">
          <NumericField label="车体宽度 m" value={item.outerWidthM} min={0.01} onChange={(value)=>updateResource(item.id,{outerWidthM:value})} />
          <NumericField label="车体长度 m" value={item.outerLengthM} min={0.01} onChange={(value)=>updateResource(item.id,{outerLengthM:value})} />
          <NumericField label="额定载荷 kg" value={item.ratedPayloadKg} min={0.01} onChange={(value)=>updateResource(item.id,{ratedPayloadKg:value})} />
          <NumericField label="最小转弯半径 m" value={item.minTurningRadiusM} min={0} onChange={(value)=>updateResource(item.id,{minTurningRadiusM:value})} />
        </div></details>
        <button type="button" onClick={()=>commit({ ...current, resources:current.resources.filter((other)=>other.id!==item.id) })}>删除此工具</button>
      </article>)}</div>
    </section>
  </div>;
}

function TextField({label,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}) {
  return <label className="recovery-field"><span>{label}</span><input value={value} onChange={(event)=>onChange(event.target.value)} /></label>;
}
function NumericField({label,value,min,disabled,onChange}:{label:string;value:number|undefined;min:number;disabled?:boolean;onChange:(value:number|undefined)=>void}) {
  const [raw, setRaw] = useState(value===undefined?'':String(value));
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) { setLastValue(value); setRaw(value===undefined?'':String(value)); }
  return <label className="recovery-field"><span>{label}</span><input type="number" value={raw} min={min} step="any" disabled={disabled} placeholder="待确认"
    onChange={(event)=>{const text=event.target.value;setRaw(text);if(!text){onChange(undefined);return;}const parsed=Number(text);if(Number.isFinite(parsed)&&parsed>=min)onChange(parsed);}}
    onBlur={()=>{if(raw && (!Number.isFinite(Number(raw))||Number(raw)<min))setRaw(value===undefined?'':String(value));}} /></label>;
}
