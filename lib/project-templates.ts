import {z} from 'zod';
import {ProjectSchema, currentProjectDate, type Project} from './projects.ts';

const text = (max: number) => z.string().trim().max(max);
const shape = ProjectSchema.innerType().shape;
export const projectTemplateSchema = z.object({
  client: text(120), clientId: shape.clientId, name: text(160), type: shape.type,
  deadline: shape.deadline, priority: shape.priority, priorityEnabled: z.boolean().optional(),
  instrumentType: shape.instrumentType, guitarType: shape.guitarType,
  stages: z.array(z.object({
    id: z.string().min(1).max(80), name: text(80), weight: z.number().min(0).max(100),
    deadline: z.string().datetime().optional(),
    substages: z.array(z.object({id: z.string().min(1).max(80), name: text(80), deadline: z.string().datetime().optional()})).max(30).optional(),
  })).min(1).max(30),
  songs: z.array(z.object({name: text(160)})).min(1).max(100),
}).superRefine((model, context) => {
  if (Math.abs(model.stages.reduce((sum, stage) => sum + stage.weight, 0) - 100) > .001)
    context.addIssue({code: 'custom', message: 'Stage weights must total 100%.'});
  if ((model.type === 'Single' || model.type === 'Overdub') && model.songs.length !== 1)
    context.addIssue({code: 'custom', message: 'Singles and overdubs need one song.'});
});
export type ProjectTemplate = z.infer<typeof projectTemplateSchema>;
export type SavedProjectTemplate = {name: string; model: ProjectTemplate};
export function templateFromProject(project: Project): ProjectTemplate {
  return projectTemplateSchema.parse(project);
}
export function applyProjectTemplate(model: ProjectTemplate, id = () => crypto.randomUUID()): Project & {revision: number} {
  return {
    ...model, id: id(), revision: 0, startDate: currentProjectDate(),
    stages: model.stages.map(stage => ({...stage, id: id(), substages: stage.substages?.map(child => ({...child, id: id()}))})),
    songs: model.songs.map(song => ({...song, id: id(), completed: []})),
  };
}
