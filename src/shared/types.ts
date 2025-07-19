export type SubmitJobRequest = {
  type: 'type1' | 'type2';
  duration?: number;
  priority?: number;
  delay?: number;
  attempts?: number;
  backoff?: {
    type: 'fixed' | 'exponential';
    delay: number;
  };
};

export type SubmitJobResponse = {
  id: string;
  status: string;
  message: string;
};

export type JobIdRequest = {
  id: string;
};

export type JobStatusResponse = {
  id: string;
  state: string;
  progress: number;
  result: string;
  failedReason?: string;
};

export type StatsResponse = {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
};

export type CancelJobResponse = {
  id: string;
  status: string;
};
