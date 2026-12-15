import type { VlmWorkspaceRequest } from '../domain/vlmWorkspace';
import { executeVlmRequest } from '../engineering/vlmWorkspace';

self.onmessage = (event: MessageEvent<VlmWorkspaceRequest>) => executeVlmRequest(event.data, (response) => self.postMessage(response));
