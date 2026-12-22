type WorkspaceChangeListener = (flowId: string) => void;

const listeners = new Set<WorkspaceChangeListener>();

export function subscribeWorkspaceChanged(listener: WorkspaceChangeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitWorkspaceChanged(flowId: string): void {
  for (const listener of listeners) {
    listener(flowId);
  }
}
