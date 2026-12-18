import {z} from 'zod';
import {shareTokenSchema,shareProjectIdSchema} from './project-share.ts';
export const artistNotesMaxLength=10000;
export const artistNotesSchema=z.object({
 notes:z.string().max(artistNotesMaxLength),
 revision:z.number().int().min(0).max(2147483647),
 updatedAt:z.string().nullable(),
 conflict:z.boolean()
});
export type ArtistNotesRecord=z.infer<typeof artistNotesSchema>;
export const artistNotesRequestSchema=z.discriminatedUnion('action',[
 z.object({action:z.literal('read'),token:shareTokenSchema,project:shareProjectIdSchema}).strict(),
 z.object({action:z.literal('save'),token:shareTokenSchema,project:shareProjectIdSchema,notes:z.string().max(artistNotesMaxLength),revision:z.number().int().min(0).max(2147483647)}).strict()
]);
