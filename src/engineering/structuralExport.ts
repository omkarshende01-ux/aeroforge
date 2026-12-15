import type { StructuralWorkspaceResult } from '../domain/structuralWorkspace';

export function structuralWorkspaceJson(result: StructuralWorkspaceResult): string { return JSON.stringify(result, null, 2); }
export function structuralWorkspaceCsv(result: StructuralWorkspaceResult): string {
  const rows = ['branch,span_m,member_id,member_role,material_id,normal_stress_pa,torsional_shear_pa,utilization,factor_of_safety,margin_of_safety,status'];
  for (const branch of [result.stress.branches.port, result.stress.branches.starboard]) for (const sample of branch.samples) {
    const governing = sample.failureChecks.find((check) => check.utilization !== undefined);
    rows.push([sample.branchId, sample.spanPositionM, sample.memberId, sample.memberRole, sample.materialId, sample.stressPa.normalPa, sample.torsionalShear.valuePa ?? '', governing?.utilization ?? '', governing?.factorOfSafety ?? '', governing?.marginOfSafety ?? '', result.stress.status].join(','));
  }
  return rows.join('\n');
}
export function downloadStructuralText(filename: string, content: string, mime: string): void { const url = URL.createObjectURL(new Blob([content], { type: mime })); const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
