import type { StructuralWorkspaceRequest, StructuralWorkspaceResponse } from '../domain/structuralWorkspace';

type WorkerPort = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;
export class StructuralWorkspaceClient {
  private worker?: WorkerPort; private generation = 0;
  start(request: StructuralWorkspaceRequest, receive: (response: StructuralWorkspaceResponse) => void, fail: (message: string) => void): void {
    this.cancel(); const generation = ++this.generation; const worker = new Worker(new URL('../workers/structural.worker.ts', import.meta.url), { type: 'module' }); this.worker = worker;
    worker.onmessage = (event: MessageEvent<StructuralWorkspaceResponse>) => { if (generation !== this.generation || event.data.id !== request.id) return; receive(event.data); if (event.data.type === 'complete' || event.data.type === 'error') this.cancel(); };
    worker.onerror = (event: ErrorEvent) => { if (generation !== this.generation) return; this.cancel(); fail(event.message || 'Structural worker failed.'); };
    worker.postMessage(request);
  }
  cancel(): void { this.generation++; this.worker?.terminate(); this.worker = undefined; }
}
