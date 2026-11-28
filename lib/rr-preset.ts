import type {BudgetModel} from './budget-model';
export function preset(model:BudgetModel):BudgetModel{return {...model,estimate:null,notes:'',sessions:[],sections:model.sections.map(s=>({...s,rows:s.rows.map(r=>({...r,quantity:null}))}))}}
// Compare the reusable rate sheet, independent of project quantities and generated row IDs.
export function templateSignature(m:BudgetModel){return JSON.stringify(m.sections.map(s=>[s.name,s.rows.map(r=>[r.name,r.details,r.rate,r.unit,!!r.dropdown,r.parentId?s.rows.findIndex(x=>x.id===r.parentId):-1])]))}
