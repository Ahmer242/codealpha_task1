export interface ReadyResponse {
  status: string;
  gitSha: string;
}

export interface WaitForReadyOptions {
  apiUrl: string;
  expectedSha?: string;
  timeoutMs?: number;
  intervalMs?: number;
  fetchImpl?: typeof fetch;
}

export interface RunDeploySmokeOptions extends WaitForReadyOptions {
  webUrl?: string;
  waitOnly?: boolean;
}

export function waitForReadySha(options: WaitForReadyOptions): Promise<ReadyResponse>;
export function runDeploySmoke(
  options: RunDeploySmokeOptions,
): Promise<{ ready: ReadyResponse; smokePassed?: boolean }>;
