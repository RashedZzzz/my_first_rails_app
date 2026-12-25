import type { CaseType, GateId, Skill } from './types'
// LOCKED WORKFLOW. No action, command or mode can remove or reorder these steps.
export interface Step { id: string; no: number; name: string; kind: 'work' | 'gate' | 'slot'; gate?: GateId; deps: string[]; role: 'dev' | 'sub' | 'release'; share?: number; min?: number; owner: string; entry: string; evidence: string; station: string }
export const STEPS: Step[] = [
  { id: 'register', no: 1, name: 'Register demand and project', kind: 'work', deps: [], role: 'sub', min: 30, owner: 'Project sub-lead', entry: 'A request exists', evidence: 'Registration entry linked to the original request', station: 'prepare' },
  { id: 'req', no: 2, name: 'Business requirements', kind: 'work', deps: ['register'], role: 'dev', share: .04, min: 120, owner: 'Business unit with delivery team', entry: 'Registered', evidence: 'Requirements document', station: 'prepare' },
  { id: 'bizsign', no: 2, name: 'Business requirements sign-off', kind: 'gate', gate: 'business', deps: ['req'], role: 'sub', owner: 'Business sponsor', entry: 'Requirements complete', evidence: 'Signed requirements', station: 'prepare' },
  { id: 'sdd', no: 2, name: 'Solution design document (SDD)', kind: 'work', deps: ['bizsign'], role: 'dev', share: .06, min: 180, owner: 'Delivery team', entry: 'Business sign-off', evidence: 'SDD draft', station: 'prepare' },
  { id: 'sddsign', no: 2, name: 'Technical SDD review and sign-off', kind: 'work', deps: ['sdd'], role: 'sub', share: .015, min: 60, owner: 'Technical lead', entry: 'SDD complete', evidence: 'Signed SDD', station: 'prepare' },
  { id: 'arch', no: 3, name: 'Prepare solution architecture', kind: 'work', deps: ['bizsign'], role: 'dev', share: .04, min: 120, owner: 'Delivery team', entry: 'Business sign-off (preparation only, not approval)', evidence: 'Architecture pack', station: 'prepare' },
  { id: 'isrpdd', no: 3, name: 'ISRP design and development clearances', kind: 'gate', gate: 'isrpdd', deps: ['sddsign', 'arch'], role: 'sub', owner: 'ISRP reviewer', entry: 'Signed SDD and architecture pack', evidence: 'Design clearance and development clearance', station: 'isrpdd' },
  { id: 'ea', no: 4, name: 'Enterprise Architecture approval', kind: 'gate', gate: 'ea', deps: ['isrpdd'], role: 'sub', owner: 'Enterprise Architecture', entry: 'Both ISRP clearances', evidence: 'EA approval record', station: 'access' },
  { id: 'infra', no: 4, name: 'Environment, access and permissions', kind: 'gate', gate: 'infra', deps: ['ea'], role: 'sub', owner: 'Infrastructure team', entry: 'EA approval', evidence: 'Access confirmation', station: 'access' },
  { id: 'dev', no: 5, name: 'Develop', kind: 'work', deps: ['infra'], role: 'dev', share: 1, owner: 'Developer', entry: 'Access confirmed', evidence: 'Working code and design notes', station: 'build' },
  { id: 'review', no: 5, name: 'Technical review', kind: 'work', deps: ['dev'], role: 'sub', share: .05, min: 45, owner: 'Project sub-lead', entry: 'Development complete', evidence: 'Review record', station: 'build' },
  { id: 'unit', no: 6, name: 'Unit testing', kind: 'work', deps: ['review'], role: 'dev', share: .08, min: 60, owner: 'Developer', entry: 'Reviewed change', evidence: 'Test results', station: 'test' },
  { id: 'uatdep', no: 7, name: 'Deploy to UAT and internal testing', kind: 'work', deps: ['unit'], role: 'dev', share: .05, min: 60, owner: 'Developer', entry: 'Unit tests pass', evidence: 'Internal test record', station: 'test' },
  { id: 'uat', no: 8, name: 'Business UAT and sign-off', kind: 'gate', gate: 'business', deps: ['uatdep'], role: 'sub', owner: 'Business sponsor', entry: 'Internal testing complete', evidence: 'Signed UAT', station: 'test' },
  { id: 'isrpprod', no: 9, name: 'ISRP production clearance', kind: 'gate', gate: 'isrpprod', deps: ['uat'], role: 'sub', owner: 'ISRP reviewer', entry: 'Business UAT sign-off', evidence: 'Production clearance', station: 'isrpprod' },
  { id: 'cab', no: 10, name: 'CAB approval', kind: 'gate', gate: 'cab', deps: ['isrpprod'], role: 'sub', owner: 'Change Advisory Board', entry: 'Production clearance', evidence: 'CAB decision', station: 'parallel' },
  { id: 'tcoe', no: 10, name: 'TCOE clearance', kind: 'gate', gate: 'tcoe', deps: ['isrpprod'], role: 'sub', owner: 'Testing Centre of Excellence', entry: 'Production clearance', evidence: 'TCOE clearance', station: 'parallel' },
  { id: 'design', no: 10, name: 'Design clearance', kind: 'gate', gate: 'design', deps: ['isrpprod'], role: 'sub', owner: 'Design team', entry: 'Production clearance', evidence: 'Design clearance', station: 'parallel' },
  { id: 'slot', no: 11, name: 'CR deployment slot', kind: 'slot', deps: ['cab', 'tcoe', 'design'], role: 'sub', owner: 'Change coordinator 1 or 2', entry: 'CAB, TCOE and Design all passed for this version', evidence: 'Confirmed slot', station: 'release' },
  { id: 'deploy', no: 12, name: 'Production deployment', kind: 'work', deps: ['slot'], role: 'release', min: 120, owner: 'Release-ready engineer', entry: 'Slot open', evidence: 'Deployment checklist (symbolic)', station: 'release' },
  { id: 'verify', no: 13, name: 'Post-deployment verification', kind: 'work', deps: ['deploy'], role: 'dev', min: 90, owner: 'Developer', entry: 'Deployed', evidence: 'Verification record', station: 'release' },
  { id: 'handover', no: 14, name: 'Handover to receiving owners', kind: 'work', deps: ['verify'], role: 'dev', min: 120, owner: 'Receiving owner 1 and 2', entry: 'Verified', evidence: 'Handover acceptance', station: 'handover' },
]
export const STEP = Object.fromEntries(STEPS.map(s => [s.id, s])) as Record<string, Step>
export const DOWNSTREAM = ['unit', 'uatdep', 'uat', 'isrpprod', 'cab', 'tcoe', 'design', 'slot', 'deploy', 'verify', 'handover']
/** Steps a work type must follow. Changes to an existing release re-enter at unit testing after preparation. */
export function pathFor(type: CaseType): string[] {
  if (type === 'support') return ['fix']
  if (type === 'small' || type === 'patch') return ['register', 'dev', 'review', ...DOWNSTREAM]
  return STEPS.map(s => s.id)
}
export const STATIONS = [
  { id: 'prepare', name: 'Prepare', sub: 'Steps 1–3' }, { id: 'isrpdd', name: 'ISRP design & dev', sub: 'Step 3' }, { id: 'access', name: 'EA & access', sub: 'Step 4' }, { id: 'build', name: 'Build', sub: 'Step 5' },
  { id: 'test', name: 'Test & UAT', sub: 'Steps 6–8' }, { id: 'isrpprod', name: 'ISRP production', sub: 'Step 9' }, { id: 'parallel', name: 'CAB · TCOE · Design', sub: 'Step 10' }, { id: 'release', name: 'Release desk', sub: 'Steps 11–13' }, { id: 'handover', name: 'Handover', sub: 'Step 14' },
]
export const GATE_NAMES: Record<GateId, string> = { business: 'Business sign-offs', isrpdd: 'ISRP design & development', ea: 'Enterprise Architecture', infra: 'Infrastructure access', isrpprod: 'ISRP production', cab: 'CAB', tcoe: 'TCOE', design: 'Design' }
export const FINDINGS: { c: string; repeat: boolean; text: string }[] = [
  { c: 'Data access justification', repeat: true, text: 'Explain why each data source is needed.' },
  { c: 'Missing evidence', repeat: true, text: 'An attachment named in the packet is absent.' },
  { c: 'Role and access list', repeat: true, text: 'The access list does not match the design.' },
  { c: 'Integration detail', repeat: false, text: 'Clarify how the integration handles failure.' },
  { c: 'New design question', repeat: false, text: 'Reviewer needs a design decision explained.' },
]
export const SKILL_NAMES: Record<Skill, string> = { ai: 'Agentic AI', power: 'Power Apps', sap: 'SAP', gis: 'GIS', web: 'Automation & web', integration: 'Critical integration', release: 'Release coordination' }
