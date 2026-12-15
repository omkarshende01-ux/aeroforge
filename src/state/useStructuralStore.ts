import { create } from 'zustand';
import type { AircraftDesign } from '../domain/types';
import { defaultDesign } from '../domain/types';
import type { IsotropicStructuralMaterial, StructuralGeometryModel } from '../domain/structures';
import { DEFAULT_STRUCTURAL_MATERIAL, createDefaultStructuralModels } from '../engineering/structuralDefaults';

type StructuralState = {
  models: { port: StructuralGeometryModel; starboard: StructuralGeometryModel };
  materials: IsotropicStructuralMaterial[];
  structuralRevision: number;
  materialRevision: number;
  setModels: (models: { port: StructuralGeometryModel; starboard: StructuralGeometryModel }) => void;
  setMaterials: (materials: IsotropicStructuralMaterial[]) => void;
  reset: (design: AircraftDesign) => void;
  synchronizeParentRevision: (design: AircraftDesign) => void;
};

export const useStructuralStore = create<StructuralState>((set) => ({
  models: createDefaultStructuralModels(defaultDesign),
  materials: [DEFAULT_STRUCTURAL_MATERIAL], structuralRevision: 1, materialRevision: 1,
  setModels: (models) => set((state) => ({ models, structuralRevision: state.structuralRevision + 1 })),
  setMaterials: (materials) => set((state) => ({ materials, materialRevision: state.materialRevision + 1, structuralRevision: state.structuralRevision + 1 })),
  reset: (design) => set({ models: createDefaultStructuralModels(design), materials: [DEFAULT_STRUCTURAL_MATERIAL], structuralRevision: 1, materialRevision: 1 }),
  synchronizeParentRevision: (design) => set((state) => ({ models: { port: { ...state.models.port, parentGeometryRevision: design.revision }, starboard: { ...state.models.starboard, parentGeometryRevision: design.revision } }, structuralRevision: state.structuralRevision + 1 })),
}));
