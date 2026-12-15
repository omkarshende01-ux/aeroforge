import type { StructuralWorkspaceRequest } from '../domain/structuralWorkspace';
import { executeStructuralWorkspace } from '../engineering/structuralWorkspace';

self.onmessage = (event: MessageEvent<StructuralWorkspaceRequest>) => executeStructuralWorkspace(event.data, (response) => self.postMessage(response));
