import type { VlmWorkspaceRequest, VlmWorkspaceResponse } from '../domain/vlmWorkspace';

type WorkerPort = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;
export class VlmWorkerClient {
  private worker?: WorkerPort;
  private generation = 0;
  constructor(private readonly createWorker: () => WorkerPort) {}
  start(request: VlmWorkspaceRequest, receive: (response: VlmWorkspaceResponse) => void, fail: (message: string) => void): void {
    this.cancel();
    const generation = this.generation; const worker = this.createWorker(); this.worker = worker;
    worker.onmessage = (event: MessageEvent<VlmWorkspaceResponse>) => {
      if (generation !== this.generation || event.data.id !== request.id) return;
      receive(event.data);
      if (event.data.type === 'complete' || event.data.type === 'error') this.cancel();
    };
    worker.onerror = (event: ErrorEvent) => { if (generation !== this.generation) return; this.cancel(); fail(event.message); };
    worker.postMessage(request);
  }
  cancel(): void { this.generation++; this.worker?.terminate(); this.worker = undefined; }
}
