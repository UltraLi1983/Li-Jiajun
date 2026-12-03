import type { Demo2Scenario, TransportResourceType } from '../types/demo2';

export type LayoutMaterialInput = {
  id: string; name: string; qtyPerFinishedGood?: number; qtyPerHu?: number;
  huType?: 'box' | 'pallet' | 'rack_cart' | 'container';
  lengthM?: number; widthM?: number; heightM?: number; weightKg?: number;
  stackable?: boolean; maxStackLayers?: number;
};
export type LayoutTransportInput = {
  id: string; name: string; type: TransportResourceType;
  outerWidthM?: number; outerLengthM?: number; ratedPayloadKg?: number; minTurningRadiusM?: number;
  quantity?: number; speedMPerMin?: number;
};
export type ImportedLayoutInputs = {
  schemaVersion: 'demo2-layout-inputs-v1'; documentId: string; source: 'manual' | 'demo_template';
  materials: LayoutMaterialInput[]; resources: LayoutTransportInput[]; updatedAt: string;
};
const key = (documentId: string) => `demo2.layoutInputs.v1:${documentId}`;
export function emptyLayoutInputs(documentId: string): ImportedLayoutInputs {
  return { schemaVersion: 'demo2-layout-inputs-v1', documentId, source: 'manual',
    materials: [], resources: [], updatedAt: new Date().toISOString() };
}
export function demoLayoutInputs(documentId: string, scenario: Demo2Scenario): ImportedLayoutInputs {
  return { ...emptyLayoutInputs(documentId), source: 'demo_template',
    materials: scenario.materials.map((material) => {
      const hu = scenario.handlingUnits.find((item) => item.materialId === material.id);
      return { id: crypto.randomUUID(), name: material.name, qtyPerFinishedGood: material.qtyPerFinishedGood,
        qtyPerHu: hu?.qtyPerHu, huType: hu?.huType, lengthM: hu?.lengthM, widthM: hu?.widthM,
        heightM: hu?.heightM, weightKg: hu?.weightKg, stackable: hu?.stackable, maxStackLayers: hu?.maxStackLayers };
    }),
    resources: scenario.transportResources.map((resource) => ({ id: crypto.randomUUID(), name: resource.name,
      type: resource.type, quantity: resource.quantity, speedMPerMin: resource.speedMPerMin,
      outerWidthM: resource.outerWidthM, outerLengthM: resource.outerLengthM,
      ratedPayloadKg: resource.ratedPayloadKg, minTurningRadiusM: resource.minTurningRadiusM })),
  };
}
export function loadImportedLayoutInputs(documentId: string): ImportedLayoutInputs {
  try {
    const raw = window.localStorage.getItem(key(documentId));
    if (raw) {
      const value: unknown = JSON.parse(raw);
      if (value && typeof value === 'object') {
        const inputs = value as Partial<ImportedLayoutInputs>;
        if (inputs.schemaVersion === 'demo2-layout-inputs-v1' && inputs.documentId === documentId &&
          Array.isArray(inputs.materials) && Array.isArray(inputs.resources)) return inputs as ImportedLayoutInputs;
      }
    }
  } catch { /* A damaged local record must not block the Layout page. */ }
  return emptyLayoutInputs(documentId);
}
export function saveImportedLayoutInputs(inputs: ImportedLayoutInputs): boolean {
  try {
    window.localStorage.setItem(key(inputs.documentId), JSON.stringify({ ...inputs, updatedAt: new Date().toISOString() }));
    return true;
  } catch { return false; }
}
export function copyImportedLayoutInputs(sourceDocumentId: string, targetDocumentId: string): boolean {
  const source = loadImportedLayoutInputs(sourceDocumentId);
  return saveImportedLayoutInputs({ ...source, documentId: targetDocumentId });
}
