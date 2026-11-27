import { Channel, invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow, type DragDropEvent } from '@tauri-apps/api/window';
import { open, save } from '@tauri-apps/plugin-dialog';
import { readFile, readTextFile, remove, rename, writeFile, writeTextFile } from '@tauri-apps/plugin-fs';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { DEFAULT_ENDPOINT, endpointUrl, prepareChat, readChat, validateModels } from './ollamaProtocol.js';

export const nativeDesktop = isTauri();
export const applePlatform = /Mac/.test(navigator.platform);

export interface WorkspaceFile {
  name: string;
  text: () => Promise<string>;
}

const basename = (path: string) => path.split(/[/\\]/).at(-1) || path;

const sourceMime: Record<string, string> = {
  csv:'text/csv', tsv:'text/tab-separated-values', txt:'text/plain', md:'text/markdown',
  pdf:'application/pdf', xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const extensionOf = (path: string) => basename(path).match(/\.([^.]+)$/)?.[1]?.toLowerCase() || '';
export const isWorkspaceName = (path: string) => extensionOf(path) === 'folio';
export const isSourceName = (path: string) => Object.hasOwn(sourceMime, extensionOf(path));

export async function readSourcePaths(paths: string[]): Promise<File[]> {
  return Promise.all(paths.map(async path => {
    const contents = new Uint8Array(await readFile(path));
    return new File([contents], basename(path), { type:sourceMime[extensionOf(path)] || '' });
  }));
}

export async function chooseSources(): Promise<File[]> {
  const selected = await open({ multiple:true, title:'Import source files', filters:[{ name:'Folio source files', extensions:Object.keys(sourceMime) }] });
  return readSourcePaths(selected || []);
}

export function workspaceAt(path: string): WorkspaceFile {
  return { name:basename(path), text:() => readTextFile(path) };
}

export function watchFileDrops(handler: (event: DragDropEvent) => void) {
  return getCurrentWindow().onDragDropEvent(event => handler(event.payload));
}

export async function chooseWorkspace(): Promise<WorkspaceFile | null> {
  const selected = await open({ multiple:false, directory:false, title:'Open Folio Workspace', filters:[{name:'Folio workspace',extensions:['folio']}] });
  return selected ? workspaceAt(selected) : null;
}

export async function watchWorkspaceFiles(onOpen: (file: WorkspaceFile) => void) {
  if (!nativeDesktop) return () => {};
  let active = true;
  let pending = Promise.resolve();
  const drain = () => {
    pending = pending.catch(() => {}).then(async () => {
      if (!active) return;
      const paths = await invoke<string[]>('take_workspace_paths');
      if (active && paths.length) onOpen(workspaceAt(paths[paths.length - 1]));
    });
    return pending;
  };
  // Subscribe before draining startup paths, so second-instance events cannot race registration.
  const unlisten = await listen('folio-workspaces-ready', () => { void drain().catch(console.error); });
  try { await drain(); }
  catch (error) { unlisten(); throw error; }
  return () => { active = false; unlisten(); };
}

export async function saveFile(name: string, contents: Blob | string): Promise<string | null> {
  if (!nativeDesktop) {
    const blob = typeof contents === 'string' ? new Blob([contents], { type:'application/json' }) : contents;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return name;
  }
  const filename = basename(name);
  const extension = filename.match(/\.([^.]+)$/)?.[1];
  const destination = await save({
    defaultPath:filename,
    ...(extension && { filters:[{ name:extension.toUpperCase() + ' file', extensions:[extension] }] }),
  });
  if (!destination) return null;
  const temporary = await invoke<string>('stage_export', { destination });
  try {
    if (typeof contents === 'string') await writeTextFile(temporary, contents);
    else await writeFile(temporary, new Uint8Array(await contents.arrayBuffer()));
    await rename(temporary, destination);
  } catch (error) {
    await remove(temporary).catch(() => {});
    throw error;
  }
  return basename(destination);
}

export async function copyOllamaCommand(): Promise<void> {
  const command = 'ollama run llama3.2';
  if (nativeDesktop) await writeText(command);
  else await navigator.clipboard.writeText(command);
}

interface OllamaRequest {
  model: string;
  system: string;
  prompt: string;
  endpoint?: string;
  task?: 'analysis' | 'formula' | 'transform';
}

export async function discoverOllama(url: string = DEFAULT_ENDPOINT) {
  const endpoint = endpointUrl(url);
  const response = await invoke('discover_ollama',{ endpointUrl:endpoint });
  return { endpoint, models:validateModels(response) as string[] };
}

export async function requestOllama(request: OllamaRequest, progress?: (bytes: number) => void) {
  const prepared = prepareChat(request);
  let controller: ReadableStreamDefaultController<Uint8Array<ArrayBufferLike>> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start(target) { controller = target; },
    cancel() { controller = undefined; },
  });
  const channel = new Channel<number[]>((bytes) => {
    if (bytes.length) controller?.enqueue(Uint8Array.from(bytes));
    else { controller?.close(); controller = undefined; }
  });
  const transfer = invoke('stream_ollama', { request:prepared, onChunk:channel }).catch(error => {
    controller?.error(error);
    controller = undefined;
    throw error;
  });
  const [value] = await Promise.all([readChat(stream, prepared.format, progress), transfer]);
  return value;
}
