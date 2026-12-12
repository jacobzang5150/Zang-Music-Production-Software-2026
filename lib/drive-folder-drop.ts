import type {DriveApi, DriveFile} from './drive-files.ts';
import type {UploadJob} from './drive-upload-queue.ts';

export async function folderDropJobs(
 client: DriveApi, destination: DriveFile, entries: FileSystemEntry[], files: File[],
): Promise<UploadJob[]> {
 const jobs: UploadJob[] = [];
 function addFile(file: File, parent: () => DriveFile) {
  const job: UploadJob = {file, destination, run(progress, signal) {
   const folder = parent();
   job.destination = folder;
   return client.upload(file, folder.id, progress, signal);
  }};
  jobs.push(job);
 }
 async function addEntry(entry: FileSystemEntry, parent: () => DriveFile) {
  if (entry.isFile) {
   if (entry.name.startsWith('._')) return;
   addFile(await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject)), parent);
   return;
  }
  if (!entry.isDirectory) throw Error('A dropped item could not be read.');
  let created: DriveFile | undefined;
  const job: UploadJob = {folderName: entry.name, destination, async run(_, signal) {
   const target = parent();
   job.destination = target;
   const id = await client.reserveFolderId(signal);
   created = await client.createFolder(target, entry.name, id, {signal, preserveName: true});
  }};
  jobs.push(job);
  const childParent = () => {
   if (!created) throw Error('Could not upload to “'+entry.name+'” because its folder could not be created.');
   return created;
  };
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  // A single read can return only part of a directory.
  for (;;) {
   const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
   if (!batch.length) break;
   for (const child of batch) await addEntry(child, childParent);
  }
 }
 for (const entry of entries) await addEntry(entry, () => destination);
 for (const file of files) {
  if (!file.name.startsWith('._')) addFile(file, () => destination);
 }
 return jobs;
}
