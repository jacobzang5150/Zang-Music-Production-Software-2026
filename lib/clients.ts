import {z} from 'zod';
export const ClientSchema=z.object({id:z.string().min(1).max(80),name:z.string().trim().min(1,'Enter a client name.').max(120),
phone:z.string().trim().max(80).optional(),
email:z.union([z.literal(''),z.string().trim().email('Enter a valid email address.').max(254)]).optional(),
company:z.string().trim().max(160).optional(),
address:z.string().trim().max(2000).optional(),
website:z.string().trim().max(2048).refine(value=>{if(!value)return true;try{return ['http:','https:'].includes(new URL(value).protocol)}catch{return false}},'Enter a website starting with https://.').optional(),
notes:z.string().max(10000).optional()});
export type Client=z.infer<typeof ClientSchema>&{revision:number};
