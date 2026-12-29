import {z} from 'zod';
import {ProjectSchema,progress,songProgress} from './projects.ts';
import {BudgetSchema} from './budget.ts';
import {readBudgetModel,lineTotal,budgetTotal} from './budget-model.ts';
import {parseDriveLink} from './drive-files.ts';

export const shareTokenSchema=z.string().regex(/^[a-f0-9]{64}$/);
export const shareProjectIdSchema=z.string().min(1).max(80);
export const shareOptionsSchema=z.object({id:shareProjectIdSchema,showBudget:z.boolean()});
export type ShareOptions=z.infer<typeof shareOptionsSchema>;
export type ShareSettings={token:string;showBudget:boolean};
export type OwnerShare={canIncludeOthers?:boolean;share:ShareSettings|null};

const rawShareSchema=z.object({
 primaryId:shareProjectIdSchema,includeOther:z.boolean(),canBrowseClient:z.boolean().optional(),project:z.unknown(),
 projects:z.array(z.object({id:shareProjectIdSchema,name:z.string(),type:z.string(),delivered:z.boolean().default(false)})),
 budget:z.unknown().nullable(),budgetRequested:z.boolean(),linkedBudget:z.boolean(),
 budgetProjectIds:z.array(shareProjectIdSchema).default([])
});

// Explicit projections keep notes, contact info, timers, invoices, payment and raw workbook
// metadata on the server. A public response never includes an owner ID or another share token.
export function projectShareView(raw:unknown){
 const grant=rawShareSchema.parse(raw);
 const p=ProjectSchema.parse(grant.project);
 const drive=parseDriveLink(p.deliverablesUrl||'');
 const driveUrl=drive?p.deliverablesUrl!:null;
 const showBudget=grant.budgetRequested&&p.id===grant.primaryId;
 let budget:null|{estimate:number|null;total:number;sections:{name:string;rows:{name:string;details:string;rate:number|null;quantity:number|null;unit:string;total:number}[]}[]}=null;
 if(showBudget&&grant.budget){
  try{
   const model=readBudgetModel(BudgetSchema.parse(grant.budget));
   budget={estimate:model.estimate,total:budgetTotal(model),sections:model.sections.map(section=>({
    name:section.name,
    rows:section.rows.filter(row=>row.rate!==null||row.quantity!==null).map(row=>({
     name:row.name,details:row.details,rate:row.rate,quantity:row.quantity,unit:row.unit,total:lineTotal(row)
    }))
   })).filter(section=>section.rows.length)};
  }catch{/* Imported workbooks that cannot be read must never be returned verbatim. */}
 }
 return {
  primaryId:grant.primaryId,includeOther:grant.includeOther,canBrowseClient:grant.canBrowseClient??grant.includeOther,
  projects:grant.projects,
  project:{id:p.id,client:p.client,name:p.name,type:p.type,progress:progress(p),delivered:!!p.deliveredAt,driveUrl,
   songs:p.songs.map(song=>({id:song.id,name:song.name,progress:songProgress(p,song),
    stages:p.stages.map(stage=>({id:stage.id,name:stage.name,weight:stage.weight,checked:song.completed.includes(stage.id),
     substages:(stage.substages||[]).map(child=>({id:child.id,name:child.name,checked:song.completed.includes(child.id)}))
    }))
   }))
  },
  budget,showBudget,linkedBudget:showBudget&&grant.linkedBudget,
  // Membership comes from the authorized budget query, never the entire client directory.
  budgetProjectNames:budget&&showBudget&&grant.linkedBudget
   ?grant.projects.filter(project=>grant.budgetProjectIds.includes(project.id)).map(project=>project.name):[]
 };
}
export type ProjectShareView=ReturnType<typeof projectShareView>;

// Single-track projects use the actual song title; albums/EPs use the shared project title.
export function projectShareTitle(project:ProjectShareView['project']){
 return 'Progress for '+(project.songs.length===1?project.songs[0].name:project.name)+' by '+project.client;
}
export function groupSharedProjects(projects:ProjectShareView['projects']){
 return {ongoing:projects.filter(p=>!p.delivered),past:projects.filter(p=>p.delivered)};
}
