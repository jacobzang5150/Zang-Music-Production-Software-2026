export const usageFeatures=['workspace','home','queue','clients','graphs','budget','invoice','timer','sharing','drive'] as const;
export type UsageFeature=typeof usageFeatures[number];
export type UsageAccount={id:string;email:string;name:string;createdAt:string;verified:boolean;protected:boolean};
export type UsageSummary={
 lastSignIn:string|null;lastRecordedActivity:string|null;lastWorkspaceVisit:string|null;
 activeDays30:number;checkoffs30:number;totalProjects:number;activeProjects:number;deliveredProjects:number;onHoldProjects:number;songs:number;
 clients:number;savedTimers:number;budgets:number;invoices:number;artistLinks:number;templates:number;driveConnected:boolean;
 daily:{day:string;active:boolean;checkoffs:number}[];featureDays:Record<Exclude<UsageFeature,'workspace'>,number>;
};
export const featureLabels:Record<Exclude<UsageFeature,'workspace'>,string>={home:'Home',queue:'Queue',clients:'Clients',graphs:'Graphs',budget:'Budgets',invoice:'Invoices',timer:'Timers',sharing:'Artist View sharing',drive:'Google Drive'};
export function usageAccountMatches(account:UsageAccount,query:string){const q=query.trim().toLowerCase();return !q||account.name.toLowerCase().includes(q)||account.email.toLowerCase().includes(q);}

// The usage dashboard is restricted to the verified proprietor account, even if other admin roles are added later.
export function isUsageOwnerEmail(email:unknown):boolean{return typeof email==='string'&&email.toLowerCase()==='jacob@jacobzang.com';}
export function canViewAccountUsage(email:unknown,isAdmin:unknown):boolean{return isUsageOwnerEmail(email)&&isAdmin===true;}
